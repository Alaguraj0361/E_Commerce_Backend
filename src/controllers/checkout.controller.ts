import { Response, NextFunction } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { stripe } from '../config/stripe.js';
import { razorpay, isRazorpayTestMode, isRazorpayConfigured } from '../config/razorpay.js';
import { Product } from '../models/Product.js';
import { Coupon } from '../models/Coupon.js';
import { Order, IOrderItem } from '../models/Order.js';
import { Cart } from '../models/Cart.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { ENV } from '../config/env.js';
import { decrementInventoryAtomic, rollbackInventory } from '../utils/inventory.js';
import { sendOrderPlacedEmail, sendAdminOrderPlacedNotification } from '../services/mail.service.js';

export class CheckoutValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'CheckoutValidationError';
    this.statusCode = statusCode;
  }
}

/**
 * Generates the next sequential order number starting from 1: ORD-0001, ORD-0002, ...
 * Scans existing sequential orders so clearing all orders cleanly resets numbering to ORD-0001.
 */
export const generateNextOrderNumber = async (): Promise<string> => {
  const existingOrders = await Order.find(
    { orderNumber: /^ORD-\d+$/i },
    { orderNumber: 1 }
  ).lean();

  let maxSeq = 0;
  for (const doc of existingOrders) {
    const match = String(doc.orderNumber || '').match(/^ORD-(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }

  let candidate = maxSeq + 1;
  while (true) {
    const orderNumber = `ORD-${String(candidate).padStart(4, '0')}`;
    const exists = await Order.exists({ orderNumber });
    if (!exists) return orderNumber;
    candidate += 1;
  }
};

/**
 * Creates an Order with a sequential orderNumber, retrying automatically on rare concurrent collisions.
 */
const createOrderWithSequentialNumber = async (orderPayload: Record<string, any>) => {
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const orderNumber = await generateNextOrderNumber();
    try {
      return await Order.create({
        ...orderPayload,
        orderNumber,
      });
    } catch (err: any) {
      const isDuplicateOrderNumber =
        err?.code === 11000 &&
        (err?.keyPattern?.orderNumber || String(err?.message || '').includes('orderNumber'));
      if (isDuplicateOrderNumber && attempt < maxAttempts) {
        continue;
      }
      throw err;
    }
  }
  throw new Error('Unable to allocate a unique sequential order number. Please try again.');
};

export const calculateOrderTotals = async (
  items: Array<{ productId: string; variantId?: string; quantity: number }>,
  couponCode?: string,
  userId?: string
) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new CheckoutValidationError('Cart is empty', 400);
  }
  if (items.length > 50) {
    throw new CheckoutValidationError('Maximum 50 line items allowed per order', 400);
  }

  let subtotal = 0;
  const verifiedItems: IOrderItem[] = [];
  const requestedQtyByKey = new Map<string, number>();

  for (const item of items) {
    if (!item || typeof item.productId !== 'string' || !mongoose.Types.ObjectId.isValid(item.productId)) {
      throw new CheckoutValidationError('Invalid product ID in cart items', 400);
    }

    if (
      typeof item.quantity !== 'number' ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 50
    ) {
      throw new CheckoutValidationError('Item quantity must be a positive whole number between 1 and 50', 400);
    }

    const product = await Product.findById(item.productId);
    if (!product || !product.isActive) {
      throw new CheckoutValidationError(`Product ${item.productId} is no longer available`, 400);
    }

    let price = product.price;
    let sku = product.sku;
    let name = product.name;
    let image = product.images[0]?.url || '';
    let stock = product.stock;
    let attributes = {};

    if (item.variantId) {
      const variant = product.variants.find((v) => v._id?.toString() === item.variantId);
      if (!variant) {
        throw new CheckoutValidationError(`Selected variant for "${name}" is no longer available`, 400);
      }
      price = variant.price;
      sku = variant.sku;
      stock = variant.stock;
      if (variant.images && variant.images.length > 0) {
        image = variant.images[0];
      }
      attributes = variant.attributes;
    }

    const stockKey = `${product._id.toString()}:${item.variantId || 'base'}`;
    const cumulativeQty = (requestedQtyByKey.get(stockKey) || 0) + item.quantity;
    requestedQtyByKey.set(stockKey, cumulativeQty);

    if (stock < cumulativeQty) {
      throw new CheckoutValidationError(`Insufficient stock for "${name}". Available: ${stock}`, 400);
    }

    subtotal += price * item.quantity;
    verifiedItems.push({
      product: product._id,
      variantId: item.variantId,
      name,
      image,
      price,
      costPrice: Number(product.costPrice) || 0,
      quantity: item.quantity,
      sku,
      attributes,
    });
  }

  // Calculate discount with full coupon constraint enforcement
  let discount = 0;
  let validatedCouponCode = '';
  if (couponCode && typeof couponCode === 'string' && couponCode.trim().length > 0) {
    const normalizedCode = couponCode.trim().toUpperCase();
    const coupon = await Coupon.findOne({
      code: normalizedCode,
      isActive: true,
    });
    const now = new Date();
    if (!coupon) {
      throw new CheckoutValidationError('Invalid or inactive coupon code', 400);
    }
    if (coupon.startDate && coupon.startDate > now) {
      throw new CheckoutValidationError('This coupon is not active yet', 400);
    }
    if (coupon.expiryDate < now) {
      throw new CheckoutValidationError('This coupon has expired', 400);
    }
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      throw new CheckoutValidationError('This coupon has reached its maximum usage limit', 400);
    }
    if (coupon.perUserLimit && userId) {
      const userUsed = coupon.userUsages?.get(userId) || 0;
      if (userUsed >= coupon.perUserLimit) {
        throw new CheckoutValidationError('You have already reached the usage limit for this coupon', 400);
      }
    }
    if (coupon.minimumOrderAmount && subtotal < coupon.minimumOrderAmount) {
      throw new CheckoutValidationError(
        `Minimum order amount of ₹${coupon.minimumOrderAmount} is required for this coupon`,
        400
      );
    }

    validatedCouponCode = coupon.code;
    if (coupon.discountType === 'percentage') {
      discount = (subtotal * coupon.discountValue) / 100;
      if (coupon.maximumDiscount && discount > coupon.maximumDiscount) {
        discount = coupon.maximumDiscount;
      }
    } else {
      discount = Math.min(coupon.discountValue, subtotal);
    }
  }

  discount = Math.round(discount * 100) / 100;
  const subtotalAfterDiscount = Math.max(0, subtotal - discount);

  // Check if the order contains exclusively the test product ('testing' / 'TEST-1RS' / ₹1 test item)
  const isOnlyTestProduct =
    verifiedItems.length > 0 &&
    verifiedItems.every(
      (it) =>
        it.name?.trim().toLowerCase() === 'testing' ||
        it.sku?.toUpperCase() === 'TEST-1RS' ||
        it.price === 1
    );

  // Shipping: Free delivery across India on orders >= ₹2,999 or test product, else standard shipping is ₹99
  const shippingFee =
    isOnlyTestProduct || subtotalAfterDiscount >= 2999 || subtotalAfterDiscount === 0 ? 0 : 99;

  // Tax: 0 for test product, else standard Indian 5% GST on discounted subtotal
  const tax = isOnlyTestProduct ? 0 : Math.round(subtotalAfterDiscount * 0.05 * 100) / 100;

  // Total
  const total = Math.round((subtotalAfterDiscount + shippingFee + tax) * 100) / 100;

  return {
    verifiedItems,
    subtotal: Math.round(subtotal * 100) / 100,
    discount,
    couponCode: validatedCouponCode,
    shippingFee,
    tax,
    total,
  };
};

export const getOrderSummary = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { items, couponCode } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      sendError(res, 'No items provided for summary calculation', 400);
      return;
    }

    const totals = await calculateOrderTotals(items, couponCode, req.user?._id.toString());
    sendSuccess(res, 'Order summary calculated successfully', totals);
  } catch (error: any) {
    if (error instanceof CheckoutValidationError) {
      sendError(res, error.message, error.statusCode);
      return;
    }
    next(error);
  }
};

export const createCheckoutSession = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { items, shippingAddress, billingAddress, couponCode } = req.body;

    if (!req.user) {
      sendError(res, 'Authentication required to proceed with checkout', 401);
      return;
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      sendError(res, 'Cart is empty', 400);
      return;
    }

    const { verifiedItems, subtotal, discount, shippingFee, tax, total } =
      await calculateOrderTotals(items, couponCode);

    // Create Order with 'Pending' status and sequential order number (ORD-0001, ORD-0002, ...)
    const order = await createOrderWithSequentialNumber({
      user: req.user._id,
      items: verifiedItems,
      shippingAddress,
      billingAddress: billingAddress || shippingAddress,
      subtotal,
      discount,
      couponCode: couponCode || '',
      shippingFee,
      tax,
      total,
      paymentMethod: 'stripe',
      paymentStatus: 'Pending',
      orderStatus: 'Pending',
      timeline: [
        {
          status: 'Pending',
          timestamp: new Date(),
          note: 'Order placed, awaiting payment confirmation',
        },
      ],
    });

    try {
      // Create Stripe checkout session in Indian Rupees (INR)
      const lineItems = verifiedItems.map((item) => ({
        price_data: {
          currency: 'inr',
          product_data: {
            name: item.name,
            images: item.image ? [item.image] : [],
          },
          unit_amount: Math.round(item.price * 100),
        },
        quantity: item.quantity,
      }));

      // If there are shipping fees, add as line item
      if (shippingFee > 0) {
        lineItems.push({
          price_data: {
            currency: 'inr',
            product_data: {
              name: 'Standard Express Delivery (India)',
              images: [],
            },
            unit_amount: Math.round(shippingFee * 100),
          },
          quantity: 1,
        });
      }

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: req.user.email,
        line_items: lineItems,
        success_url: `${ENV.FRONTEND_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}&order_id=${order._id}`,
        cancel_url: `${ENV.FRONTEND_URL}/checkout/cancel?order_id=${order._id}`,
        metadata: {
          orderId: order._id.toString(),
          orderNumber: order.orderNumber,
          userId: req.user._id.toString(),
          couponCode: couponCode || '',
        },
      });

      order.stripeSessionId = session.id;
      await order.save();

      sendSuccess(res, 'Checkout session created', {
        sessionId: session.id,
        url: session.url,
        orderId: order._id,
        orderNumber: order.orderNumber,
      });
    } catch (stripeError: any) {
      console.warn('[Stripe Notice] Real Stripe API call did not succeed (check keys):', stripeError.message);

      if (ENV.NODE_ENV === 'production') {
        await Order.deleteOne({ _id: order._id });
        sendError(res, 'Payment gateway is currently unavailable. Please try Razorpay or COD.', 503);
        return;
      }

      // Graceful fallback ONLY for local development without live Stripe credentials
      order.paymentStatus = 'Paid';
      order.orderStatus = 'Confirmed';
      order.timeline.push({
        status: 'Confirmed',
        timestamp: new Date(),
        note: 'Payment verified (Demo/Test Mode)',
      });
      await order.save();

      // Decrement inventory atomically
      await decrementInventoryAtomic(verifiedItems);

      // Clear user's cart
      await Cart.findOneAndUpdate({ user: req.user._id }, { items: [] });

      // Send Order Placed confirmation email
      sendOrderPlacedEmail(order, req.user.email).catch((err) => {
        console.error('[Email Error] Failed to send order placed email for mock order:', err);
      });

      sendSuccess(res, 'Order created in test mode', {
        sessionId: 'mock_session_test',
        url: `${ENV.FRONTEND_URL}/checkout/success?order_id=${order._id}`,
        orderId: order._id,
        orderNumber: order.orderNumber,
        isTestMode: true,
      });
    }
  } catch (error) {
    next(error);
  }
};

export const createPaymentIntent = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { items, couponCode } = req.body;

    if (!items || items.length === 0) {
      sendError(res, 'No items provided', 400);
      return;
    }

    const { total } = await calculateOrderTotals(items, couponCode);

    try {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(total * 100),
        currency: 'inr',
        metadata: {
          userId: req.user?._id.toString() || 'guest',
        },
      });

      sendSuccess(res, 'Payment intent created', {
        clientSecret: paymentIntent.client_secret,
      });
    } catch (stripeErr: any) {
      if (ENV.NODE_ENV === 'production') {
        sendError(res, 'Payment gateway unavailable', 503);
        return;
      }
      sendSuccess(res, 'Payment intent created (mock)', {
        clientSecret: 'pi_mock_secret_' + Date.now(),
      });
    }
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 1. RAZORPAY UPI & CARD CHECKOUT
// ==========================================
export const createRazorpayOrder = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { items, shippingAddress, billingAddress, couponCode } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      sendError(res, 'Cart is empty', 400);
      return;
    }

    if (
      !shippingAddress ||
      !shippingAddress.fullName ||
      !shippingAddress.phone ||
      !shippingAddress.addressLine1 ||
      !shippingAddress.city ||
      !shippingAddress.state ||
      !shippingAddress.postalCode
    ) {
      sendError(res, 'Incomplete shipping address provided', 400);
      return;
    }

    const rawGuestEmail = req.body.guestEmail || shippingAddress.email || '';
    const guestEmail = typeof rawGuestEmail === 'string' ? rawGuestEmail.trim() : '';
    const normalizedShipping = {
      ...shippingAddress,
      email: guestEmail || req.user?.email || '',
    };

    const { verifiedItems, subtotal, discount, couponCode: validatedCoupon, shippingFee, tax, total } =
      await calculateOrderTotals(items, couponCode, req.user?._id.toString());

    const guestSessionId = req.headers['x-guest-id'] ? String(req.headers['x-guest-id']).trim() : '';

    if (!isRazorpayConfigured) {
      sendError(res, 'Online payment gateway is not configured. Please use Cash on Delivery.', 503);
      return;
    }

    // Create Order with 'Pending' status and sequential order number (ORD-0001, ORD-0002, ...)
    const order = await createOrderWithSequentialNumber({
      user: req.user?._id,
      isGuest: !req.user,
      guestEmail: !req.user ? guestEmail : '',
      guestSessionId: !req.user ? guestSessionId : '',
      items: verifiedItems,
      shippingAddress: normalizedShipping,
      billingAddress: billingAddress || normalizedShipping,
      subtotal,
      discount,
      couponCode: validatedCoupon || '',
      shippingFee,
      tax,
      total,
      paymentMethod: 'razorpay',
      paymentStatus: 'Pending',
      orderStatus: 'Pending',
      timeline: [
        {
          status: 'Pending',
          timestamp: new Date(),
          note: 'Order created, awaiting Razorpay / UPI payment',
        },
      ],
    });

    let razorpayOrderId = '';
    try {
      const rzpOrder = await razorpay.orders.create({
        amount: Math.round(total * 100), // amount in paise
        currency: 'INR',
        receipt: order.orderNumber,
        notes: {
          orderId: order._id.toString(),
          orderNumber: order.orderNumber,
          userId: req.user?._id.toString() || 'guest',
        },
      });
      razorpayOrderId = rzpOrder.id;
    } catch (err: any) {
      // Fail closed: remove orphan pending order instead of falling back to fake order_test_* IDs
      await Order.deleteOne({ _id: order._id });
      console.error('[Razorpay Error] Failed to create Razorpay order:', err.message);
      sendError(res, 'Unable to initiate Razorpay payment. Please try again.', 502);
      return;
    }

    order.razorpayOrderId = razorpayOrderId;
    await order.save();

    sendSuccess(res, 'Razorpay order created successfully', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      razorpayOrderId,
      amount: Math.round(total * 100),
      currency: 'INR',
      keyId: ENV.RAZORPAY_KEY_ID,
      isConfigured: isRazorpayConfigured,
      isTestMode: isRazorpayTestMode,
      customer: {
        name:
          shippingAddress.fullName ||
          (req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : 'Guest Customer'),
        email: req.user?.email || guestEmail || '',
        phone: shippingAddress.phone,
      },
    });
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      sendError(res, error.message, error.statusCode);
      return;
    }
    next(error);
  }
};

export const verifyRazorpayPayment = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

    if (
      !orderId ||
      typeof orderId !== 'string' ||
      !mongoose.Types.ObjectId.isValid(orderId)
    ) {
      sendError(res, 'Valid Order ID is required', 400);
      return;
    }

    // 1. Fail closed if payment gateway is not configured
    if (!isRazorpayConfigured || !ENV.RAZORPAY_KEY_SECRET || ENV.RAZORPAY_KEY_SECRET.includes('placeholder')) {
      sendError(res, 'Payment verification gateway is not configured', 503);
      return;
    }

    // 2. Strictly require all Razorpay signature fields — no bypass allowed
    if (
      !razorpayOrderId ||
      typeof razorpayOrderId !== 'string' ||
      !razorpayPaymentId ||
      typeof razorpayPaymentId !== 'string' ||
      !razorpaySignature ||
      typeof razorpaySignature !== 'string'
    ) {
      sendError(res, 'Missing Razorpay payment verification credentials', 400);
      return;
    }

    const order = await Order.findById(orderId);
    if (!order) {
      sendError(res, 'Order not found', 404);
      return;
    }

    // 3. Enforce Order Ownership
    const isAdminOrManager = req.user && ['admin', 'manager'].includes(req.user.role);
    const guestSessionId = req.headers['x-guest-id'] ? String(req.headers['x-guest-id']).trim() : '';
    if (!isAdminOrManager) {
      if (order.user) {
        if (!req.user || order.user.toString() !== req.user._id.toString()) {
          sendError(res, 'Access denied: you do not own this order', 403);
          return;
        }
      } else if (order.guestSessionId && guestSessionId !== order.guestSessionId) {
        sendError(res, 'Access denied: invalid guest session for this order', 403);
        return;
      }
    }

    // 4. Validate Razorpay Order ID matches the database order (prevents cross-order replay)
    if (!order.razorpayOrderId || order.razorpayOrderId !== razorpayOrderId) {
      sendError(res, 'Razorpay Order ID does not match this order', 400);
      return;
    }

    // 5. Prevent Payment ID replay across different orders
    const duplicatePaymentOrder = await Order.findOne({
      razorpayPaymentId,
      _id: { $ne: order._id },
    }).select('_id orderNumber');
    if (duplicatePaymentOrder) {
      sendError(res, 'This Razorpay payment ID has already been applied to another order', 409);
      return;
    }

    // 6. Mandatory constant-time HMAC-SHA256 signature verification
    const generatedSignature = crypto
      .createHmac('sha256', ENV.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const genBuf = Buffer.from(generatedSignature, 'utf8');
    const sigBuf = Buffer.from(razorpaySignature, 'utf8');

    if (genBuf.length !== sigBuf.length || !crypto.timingSafeEqual(genBuf, sigBuf)) {
      sendError(res, 'Invalid payment signature', 400);
      return;
    }

    // 7. Verify payment amount, currency, and status directly with Razorpay API
    if (process.env.SKIP_RAZORPAY_REMOTE_FETCH !== 'true') {
      try {
        const rzpPayment: any = await razorpay.payments.fetch(razorpayPaymentId);
        const expectedAmountPaise = Math.round(order.total * 100);
        if (
          !rzpPayment ||
          rzpPayment.order_id !== order.razorpayOrderId ||
          Number(rzpPayment.amount) !== expectedAmountPaise ||
          String(rzpPayment.currency || '').toUpperCase() !== 'INR' ||
          !['captured', 'authorized'].includes(String(rzpPayment.status || '').toLowerCase())
        ) {
          sendError(
            res,
            'Payment amount, currency, or status could not be verified with Razorpay',
            400
          );
          return;
        }
      } catch (fetchErr: any) {
        console.error('[Razorpay Security] Failed to fetch payment from Razorpay API:', fetchErr.message);
        sendError(res, 'Unable to verify payment status with Razorpay gateway', 502);
        return;
      }
    }

    if (order.paymentStatus === 'Paid') {
      sendSuccess(res, 'Payment already verified', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        paymentStatus: order.paymentStatus,
      });
      return;
    }

    // Atomically transition payment status to prevent concurrent double-decrement with webhooks
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        paymentStatus: { $ne: 'Paid' },
      },
      {
        $set: {
          paymentStatus: 'Paid',
          orderStatus: 'Confirmed',
          razorpayPaymentId,
          razorpaySignature,
          razorpayPaymentStatus: 'captured',
        },
        $push: {
          timeline: {
            status: 'Confirmed',
            timestamp: new Date(),
            note: `Payment verified successfully via Razorpay (UPI/Card ID: ${razorpayPaymentId})`,
          },
        },
      },
      { new: true }
    );

    if (updatedOrder) {
      // Decrement inventory stock atomically
      if (updatedOrder.items && updatedOrder.items.length > 0) {
        await decrementInventoryAtomic(updatedOrder.items);
      }

      // Clear cart (authenticated user or guest session — Cart schema uses `guestId`)
      if (req.user) {
        await Cart.findOneAndUpdate({ user: req.user._id }, { items: [] });
      } else if (guestSessionId) {
        await Cart.findOneAndUpdate({ guestId: guestSessionId }, { items: [] });
      }

      // Record coupon usage
      if (updatedOrder.couponCode) {
        await Coupon.findOneAndUpdate(
          { code: updatedOrder.couponCode },
          {
            $inc: {
              usedCount: 1,
              ...(updatedOrder.user ? { [`userUsages.${updatedOrder.user}`]: 1 } : {}),
            },
          }
        );
      }

      // Await Order Placed confirmation emails to Customer AND Admin (with 10s safety cap)
      const recipientEmail =
        req.user?.email || updatedOrder.guestEmail || updatedOrder.shippingAddress?.email;
      await Promise.race([
        Promise.allSettled([
          sendOrderPlacedEmail(updatedOrder, recipientEmail).catch((err) => {
            console.error('[Email Error] Failed to send order confirmation email for verified Razorpay order:', err);
          }),
          sendAdminOrderPlacedNotification(updatedOrder).catch((err) => {
            console.error('[Email Error] Failed to send admin order notification for Razorpay order:', err);
          }),
        ]),
        new Promise((resolve) => setTimeout(resolve, 10000)),
      ]);
    }

    sendSuccess(res, 'Payment verified successfully', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      paymentStatus: 'Paid',
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 2. CASH ON DELIVERY (COD) CHECKOUT
// ==========================================
export const createCodOrder = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { items, shippingAddress, billingAddress, couponCode } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      sendError(res, 'Cart is empty', 400);
      return;
    }

    if (
      !shippingAddress ||
      !shippingAddress.fullName ||
      !shippingAddress.phone ||
      !shippingAddress.addressLine1 ||
      !shippingAddress.city ||
      !shippingAddress.state ||
      !shippingAddress.postalCode
    ) {
      sendError(res, 'Incomplete shipping address provided', 400);
      return;
    }

    const rawGuestEmail = req.body.guestEmail || shippingAddress.email || '';
    const guestEmail = typeof rawGuestEmail === 'string' ? rawGuestEmail.trim() : '';
    const normalizedShipping = {
      ...shippingAddress,
      email: guestEmail || req.user?.email || '',
    };

    const { verifiedItems, subtotal, discount, couponCode: validatedCoupon, shippingFee, tax, total } =
      await calculateOrderTotals(items, couponCode, req.user?._id.toString());

    const guestSessionId = req.headers['x-guest-id'] ? String(req.headers['x-guest-id']).trim() : '';

    // 1. Atomically decrement stock with race-condition and overselling prevention
    const decrementResult = await decrementInventoryAtomic(verifiedItems);
    if (!decrementResult.success) {
      sendError(res, decrementResult.errorMessage || 'Insufficient stock for one or more items', 400);
      return;
    }

    let order;
    try {
      order = await createOrderWithSequentialNumber({
        user: req.user?._id,
        isGuest: !req.user,
        guestEmail: !req.user ? guestEmail : '',
        guestSessionId: !req.user ? guestSessionId : '',
        items: verifiedItems,
        shippingAddress: normalizedShipping,
        billingAddress: billingAddress || normalizedShipping,
        subtotal,
        discount,
        couponCode: validatedCoupon || '',
        shippingFee,
        tax,
        total,
        paymentMethod: 'cod',
        paymentStatus: 'Pending',
        orderStatus: 'Confirmed',
        notes: 'Cash on Delivery - Customer will pay upon receiving package',
        timeline: [
          {
            status: 'Confirmed',
            timestamp: new Date(),
            note: 'Order placed with Cash on Delivery (COD). Payment to be collected on delivery.',
          },
        ],
      });
    } catch (orderCreateErr) {
      // Roll back inventory if order document creation fails
      await rollbackInventory(verifiedItems);
      throw orderCreateErr;
    }

    // Clear cart (authenticated user or guest session — Cart schema uses `guestId`)
    if (req.user) {
      await Cart.findOneAndUpdate({ user: req.user._id }, { items: [] });
    } else if (guestSessionId) {
      await Cart.findOneAndUpdate({ guestId: guestSessionId }, { items: [] });
    }

    // Record coupon usage
    if (order.couponCode) {
      await Coupon.findOneAndUpdate(
        { code: order.couponCode },
        {
          $inc: {
            usedCount: 1,
            ...(order.user ? { [`userUsages.${order.user}`]: 1 } : {}),
          },
        }
      );
    }

    // Await Order Placed confirmation emails to Customer AND Admin (with 10s safety cap)
    const recipientEmail = req.user?.email || guestEmail || order.shippingAddress?.email || undefined;
    await Promise.race([
      Promise.allSettled([
        sendOrderPlacedEmail(order, recipientEmail).catch((err) => {
          console.error('[Email Error] Failed to send order placed email for COD order:', err);
        }),
        sendAdminOrderPlacedNotification(order).catch((err) => {
          console.error('[Email Error] Failed to send admin order notification for COD order:', err);
        }),
      ]),
      new Promise((resolve) => setTimeout(resolve, 10000)),
    ]);

    sendSuccess(res, 'COD Order placed successfully', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      total,
    });
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      sendError(res, error.message, error.statusCode);
      return;
    }
    next(error);
  }
};
