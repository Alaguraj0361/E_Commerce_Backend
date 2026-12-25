import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Order } from '../models/Order.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { sendOrderStatusUpdateEmail } from '../services/mail.service.js';
import { escapeRegex } from '../middleware/sanitize.js';

function maskPhone(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

function maskEmail(email?: string): string {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (!local) return `***@${domain}`;
  return `${local[0]}***@${domain}`;
}

export const getUserOrders = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const orders = await Order.find({ user: req.user!._id }).sort({ createdAt: -1 });
    sendSuccess(res, 'User orders retrieved successfully', orders);
  } catch (error) {
    next(error);
  }
};

export const getOrderById = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const clean = (id || '').trim();

    let query: any = {};
    if (mongoose.Types.ObjectId.isValid(clean)) {
      query = { $or: [{ _id: clean }, { orderNumber: clean }] };
    } else {
      query = { orderNumber: { $regex: new RegExp(`^${escapeRegex(clean, 60)}$`, 'i') } };
    }

    const order = await Order.findOne(query).populate('items.product', 'name slug images price');

    if (!order) {
      sendError(res, `Order #${clean} not found. Please verify your order number.`, 404);
      return;
    }

    // Verify ownership or admin/manager — strictly deny guest orders to non-admin customers (prevents IDOR)
    const isStaff = req.user && ['admin', 'manager', 'cashier'].includes(req.user.role);
    if (!isStaff) {
      if (!req.user || !order.user || order.user.toString() !== req.user._id.toString()) {
        sendError(res, 'Unauthorized to view this order', 403);
        return;
      }
    }

    sendSuccess(res, 'Order retrieved successfully', order);
  } catch (error) {
    next(error);
  }
};

export const trackOrderPublic = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { identifier } = req.params;
    const clean = (identifier || '').trim();

    if (!clean) {
      sendError(res, 'Please provide an Order ID or Order Number', 400);
      return;
    }

    let query: any = {};
    if (mongoose.Types.ObjectId.isValid(clean)) {
      query = { $or: [{ _id: clean }, { orderNumber: clean }] };
    } else {
      query = { orderNumber: { $regex: new RegExp(`^${escapeRegex(clean, 60)}$`, 'i') } };
    }

    const order = await Order.findOne(query)
      .select('-razorpaySignature -stripePaymentIntentId -stripeSessionId -razorpayPaymentDetails')
      .populate('items.product', 'name slug images price');

    if (!order) {
      res.status(200).json({
        success: false,
        message: `No order found matching "${clean}". Please verify your Order ID (e.g. ORD-20260929-9377) from your order confirmation email or SMS.`,
        data: null,
      });
      return;
    }

    const safeOrder = order.toObject();
    if (safeOrder.shippingAddress) {
      safeOrder.shippingAddress = {
        fullName: safeOrder.shippingAddress.fullName
          ? `${safeOrder.shippingAddress.fullName.slice(0, 2)}***`
          : '',
        phone: maskPhone(safeOrder.shippingAddress.phone),
        ...(safeOrder.shippingAddress.email ? { email: maskEmail(safeOrder.shippingAddress.email) } : {}),
        addressLine1: '*** (Hidden for privacy)',
        addressLine2: '',
        city: safeOrder.shippingAddress.city,
        state: safeOrder.shippingAddress.state,
        postalCode: safeOrder.shippingAddress.postalCode,
        country: safeOrder.shippingAddress.country,
      };
    }
    delete safeOrder.billingAddress;
    delete safeOrder.guestSessionId;
    if (safeOrder.guestEmail) {
      safeOrder.guestEmail = maskEmail(safeOrder.guestEmail);
    }

    sendSuccess(res, 'Order tracking details retrieved successfully', safeOrder);
  } catch (error) {
    next(error);
  }
};

export const getAllOrders = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { page = 1, limit = 15, status, paymentStatus, search } = req.query;

    const query: any = {};
    if (status) query.orderStatus = status;
    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (search && typeof search === 'string') {
      const safeSearch = escapeRegex(search);
      query.$or = [
        { orderNumber: { $regex: safeSearch, $options: 'i' } },
        { 'shippingAddress.fullName': { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 15));
    const skip = (pageNum - 1) * limitNum;

    const [orders, total] = await Promise.all([
      Order.find(query)
        .populate('user', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Order.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limitNum);

    sendSuccess(res, 'Orders retrieved successfully', orders, 200, {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages,
    });
  } catch (error) {
    next(error);
  }
};

export const updateOrderStatus = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { orderStatus, trackingNumber, note } = req.body;

    const order = await Order.findById(id).populate('user', 'firstName lastName email');
    if (!order) {
      sendError(res, 'Order not found', 404);
      return;
    }

    order.orderStatus = orderStatus;
    if (trackingNumber !== undefined) {
      order.trackingNumber = trackingNumber;
    }

    order.timeline.push({
      status: orderStatus,
      timestamp: new Date(),
      note: note || `Order marked as ${orderStatus}`,
    });

    await order.save();

    // Send royal order status update email
    sendOrderStatusUpdateEmail(
      order,
      orderStatus,
      note,
      trackingNumber !== undefined ? trackingNumber : order.trackingNumber
    ).catch((err) => {
      console.error('[Email Error] Failed to send order status update email:', err);
    });

    sendSuccess(res, 'Order status updated successfully', order);
  } catch (error) {
    next(error);
  }
};

export const deleteOrder = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const order = await Order.findByIdAndDelete(id);

    if (!order) {
      sendError(res, 'Order not found', 404);
      return;
    }

    sendSuccess(res, 'Order permanently deleted', {
      id: order._id,
      orderNumber: order.orderNumber,
    });
  } catch (error) {
    next(error);
  }
};

export const clearAllOrders = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await Order.deleteMany({});
    sendSuccess(res, `All orders cleared successfully (${result.deletedCount} removed)`, {
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    next(error);
  }
};

