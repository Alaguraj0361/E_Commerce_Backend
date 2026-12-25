import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { ENV, validateSecurityEnv } from '../src/config/env.js';
import {
  calculateOrderTotals,
  verifyRazorpayPayment,
  CheckoutValidationError,
} from '../src/controllers/checkout.controller.js';
import { getOrderById } from '../src/controllers/order.controller.js';
import {
  processRazorpayWebhook,
  WebhookSignatureError,
} from '../src/services/razorpayWebhook.service.js';
import { hasValidImageMagicBytes } from '../src/controllers/upload.controller.js';
import { Order } from '../src/models/Order.js';
import { Product } from '../src/models/Product.js';
import { Coupon } from '../src/models/Coupon.js';
import { Cart } from '../src/models/Cart.js';
import { User } from '../src/models/User.js';
import { authenticate } from '../src/middleware/auth.js';
import { generateAccessToken } from '../src/utils/jwt.js';

interface MockRes {
  statusCode: number;
  body: any;
  status(code: number): MockRes;
  json(payload: any): MockRes;
}

function createMockRes(): MockRes {
  const res: MockRes = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

const results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string }> = [];

async function runTest(id: string, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ id, name, status: 'PASS', detail: 'Verified' });
    console.log(`  [PASS] ${id}: ${name}`);
  } catch (err: any) {
    results.push({ id, name, status: 'FAIL', detail: err?.message || String(err) });
    console.error(`  [FAIL] ${id}: ${name} -> ${err?.message || err}`);
  }
}

async function main() {
  console.log('=== Nalmara Fashion Security & Payment Regression Suite ===\n');

  const validProductId = new mongoose.Types.ObjectId();
  const validUserId = new mongoose.Types.ObjectId();
  const otherUserId = new mongoose.Types.ObjectId();
  const orderId1 = new mongoose.Types.ObjectId();

  // Save originals to restore cleanly
  const origProductFindById = Product.findById;
  const origCouponFindOne = Coupon.findOne;
  const origOrderFindById = Order.findById;
  const origOrderFindOne = Order.findOne;
  const origOrderFindOneAndUpdate = Order.findOneAndUpdate;
  const origCartFindOneAndUpdate = Cart.findOneAndUpdate;
  const origUserFindById = User.findById;

  // Mock Product.findById
  (Product as any).findById = async (id: any) => {
    if (String(id) === validProductId.toString()) {
      return {
        _id: validProductId,
        name: 'Royal Kanchipuram Silk Saree',
        sku: 'NAL-KS-001',
        price: 2500,
        costPrice: 1200,
        stock: 5,
        isActive: true,
        images: [{ url: 'https://cdn.example.com/saree.webp' }],
        variants: [],
      };
    }
    return null;
  };

  // --- C3: Negative / Zero / Fractional / Excessive Quantity ---
  await runTest('C3-1', 'Reject negative quantity (-5) in calculateOrderTotals', async () => {
    await assert.rejects(
      () => calculateOrderTotals([{ productId: validProductId.toString(), quantity: -5 }]),
      (err: any) => err instanceof CheckoutValidationError && err.statusCode === 400
    );
  });

  await runTest('C3-2', 'Reject zero and fractional quantity (0, 1.5)', async () => {
    await assert.rejects(
      () => calculateOrderTotals([{ productId: validProductId.toString(), quantity: 0 }]),
      CheckoutValidationError
    );
    await assert.rejects(
      () => calculateOrderTotals([{ productId: validProductId.toString(), quantity: 1.5 }]),
      CheckoutValidationError
    );
  });

  await runTest('C3-3', 'Reject split-line stock bypass (3 + 3 > stock 5)', async () => {
    await assert.rejects(
      () =>
        calculateOrderTotals([
          { productId: validProductId.toString(), quantity: 3 },
          { productId: validProductId.toString(), quantity: 3 },
        ]),
      /Insufficient stock/
    );
  });

  // --- H6: Coupon Limits ---
  await runTest('H6-1', 'Reject coupon when usageLimit reached', async () => {
    (Coupon as any).findOne = async () => ({
      code: 'MAXED10',
      isActive: true,
      expiryDate: new Date(Date.now() + 86400000),
      usageLimit: 10,
      usedCount: 10,
      discountType: 'percentage',
      discountValue: 10,
    });
    await assert.rejects(
      () => calculateOrderTotals([{ productId: validProductId.toString(), quantity: 1 }], 'MAXED10'),
      /maximum usage limit/i
    );
  });

  await runTest('H6-2', 'Reject coupon when perUserLimit reached', async () => {
    (Coupon as any).findOne = async () => ({
      code: 'ONCEONLY',
      isActive: true,
      expiryDate: new Date(Date.now() + 86400000),
      perUserLimit: 1,
      usedCount: 1,
      userUsages: new Map([[validUserId.toString(), 1]]),
      discountType: 'fixed',
      discountValue: 200,
    });
    await assert.rejects(
      () =>
        calculateOrderTotals(
          [{ productId: validProductId.toString(), quantity: 1 }],
          'ONCEONLY',
          validUserId.toString()
        ),
      /usage limit for this coupon/i
    );
  });

  await runTest('H6-3', 'Reject coupon before startDate', async () => {
    (Coupon as any).findOne = async () => ({
      code: 'FUTURE10',
      isActive: true,
      startDate: new Date(Date.now() + 86400000),
      expiryDate: new Date(Date.now() + 172800000),
      discountType: 'percentage',
      discountValue: 10,
    });
    await assert.rejects(
      () => calculateOrderTotals([{ productId: validProductId.toString(), quantity: 1 }], 'FUTURE10'),
      /not active yet/i
    );
  });

  // --- C1: Razorpay Payment Verification Bypass, Ownership, OrderId Binding, Replay ---
  const mockOrderDoc = {
    _id: orderId1,
    orderNumber: 'ORD-20261225-1001',
    user: validUserId,
    isGuest: false,
    razorpayOrderId: 'order_REAL_123',
    paymentStatus: 'Pending',
    orderStatus: 'Pending',
    total: 2625,
    items: [],
  };

  (Order as any).findById = async (id: any) =>
    String(id) === orderId1.toString() ? mockOrderDoc : null;

  await runTest('C1-1', 'Reject verifyRazorpayPayment when signature fields are omitted (prevents bypass)', async () => {
    const req: any = {
      body: { orderId: orderId1.toString() },
      user: { _id: validUserId, role: 'customer' },
      headers: {},
    };
    const res = createMockRes();
    await verifyRazorpayPayment(req, res as any, () => {});
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Missing Razorpay payment verification credentials/i);
  });

  await runTest('C1-2', 'Reject verifyRazorpayPayment for unauthorized user (order ownership)', async () => {
    const req: any = {
      body: {
        orderId: orderId1.toString(),
        razorpayOrderId: 'order_REAL_123',
        razorpayPaymentId: 'pay_ABC',
        razorpaySignature: 'deadbeef',
      },
      user: { _id: otherUserId, role: 'customer' },
      headers: {},
    };
    const res = createMockRes();
    await verifyRazorpayPayment(req, res as any, () => {});
    assert.equal(res.statusCode, 403);
  });

  await runTest('C1-3', 'Reject verifyRazorpayPayment when razorpayOrderId does not match DB order', async () => {
    const req: any = {
      body: {
        orderId: orderId1.toString(),
        razorpayOrderId: 'order_OTHER_999',
        razorpayPaymentId: 'pay_ABC',
        razorpaySignature: 'deadbeef',
      },
      user: { _id: validUserId, role: 'customer' },
      headers: {},
    };
    const res = createMockRes();
    await verifyRazorpayPayment(req, res as any, () => {});
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /does not match/i);
  });

  await runTest('C1-4', 'Reject replayed razorpayPaymentId already used on another order (409)', async () => {
    (Order as any).findOne = () => ({
      select: async () => ({ _id: new mongoose.Types.ObjectId(), orderNumber: 'ORD-OLD' }),
    });
    const req: any = {
      body: {
        orderId: orderId1.toString(),
        razorpayOrderId: 'order_REAL_123',
        razorpayPaymentId: 'pay_REPLAYED',
        razorpaySignature: 'deadbeef',
      },
      user: { _id: validUserId, role: 'customer' },
      headers: {},
    };
    const res = createMockRes();
    await verifyRazorpayPayment(req, res as any, () => {});
    assert.equal(res.statusCode, 409);
  });

  await runTest('C1-5', 'Reject invalid HMAC-SHA256 payment signature (400)', async () => {
    (Order as any).findOne = () => ({ select: async () => null });
    const req: any = {
      body: {
        orderId: orderId1.toString(),
        razorpayOrderId: 'order_REAL_123',
        razorpayPaymentId: 'pay_NEW_1',
        razorpaySignature: '0'.repeat(64),
      },
      user: { _id: validUserId, role: 'customer' },
      headers: {},
    };
    const res = createMockRes();
    await verifyRazorpayPayment(req, res as any, () => {});
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Invalid payment signature/i);
  });

  await runTest('C1-6', 'Accept valid HMAC-SHA256 payment signature for rightful owner (200 Paid)', async () => {
    process.env.SKIP_RAZORPAY_REMOTE_FETCH = 'true';
    (Order as any).findOne = () => ({ select: async () => null });
    (Order as any).findOneAndUpdate = async () => ({ ...mockOrderDoc, paymentStatus: 'Paid', orderStatus: 'Confirmed' });
    (Cart as any).findOneAndUpdate = async () => ({});

    const validSig = crypto
      .createHmac('sha256', ENV.RAZORPAY_KEY_SECRET)
      .update('order_REAL_123|pay_VALID_999')
      .digest('hex');

    const req: any = {
      body: {
        orderId: orderId1.toString(),
        razorpayOrderId: 'order_REAL_123',
        razorpayPaymentId: 'pay_VALID_999',
        razorpaySignature: validSig,
      },
      user: { _id: validUserId, role: 'customer' },
      headers: {},
    };
    const res = createMockRes();
    await verifyRazorpayPayment(req, res as any, () => {});
    delete process.env.SKIP_RAZORPAY_REMOTE_FETCH;
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.paymentStatus, 'Paid');
  });

  // --- C2: Razorpay Webhook Fail-Closed ---
  await runTest('C2-1', 'Webhook fails closed when RAZORPAY_WEBHOOK_SECRET is missing', async () => {
    const saved = ENV.RAZORPAY_WEBHOOK_SECRET;
    (ENV as any).RAZORPAY_WEBHOOK_SECRET = '';
    try {
      await assert.rejects(
        () => processRazorpayWebhook(Buffer.from('{"event":"payment.captured"}'), undefined),
        WebhookSignatureError
      );
    } finally {
      (ENV as any).RAZORPAY_WEBHOOK_SECRET = saved;
    }
  });

  await runTest('C2-2', 'Webhook rejects forged/invalid signature', async () => {
    const saved = ENV.RAZORPAY_WEBHOOK_SECRET;
    (ENV as any).RAZORPAY_WEBHOOK_SECRET = 'whsec_test_real_secret_12345';
    try {
      await assert.rejects(
        () => processRazorpayWebhook(Buffer.from('{"event":"payment.captured"}'), 'bad_sig'),
        WebhookSignatureError
      );
    } finally {
      (ENV as any).RAZORPAY_WEBHOOK_SECRET = saved;
    }
  });

  // --- H5: Guest Order IDOR ---
  await runTest('H5-1', 'Block non-admin customer from reading a guest order (IDOR fixed)', async () => {
    (Order as any).findOne = () => ({
      populate: async () => ({
        _id: new mongoose.Types.ObjectId(),
        orderNumber: 'ORD-GUEST-01',
        user: undefined,
        isGuest: true,
      }),
    });
    const req: any = {
      params: { id: 'ORD-GUEST-01' },
      user: { _id: otherUserId, role: 'customer' },
    };
    const res = createMockRes();
    await getOrderById(req, res as any, () => {});
    assert.equal(res.statusCode, 403);
  });

  // --- H8: Production Env Guard ---
  await runTest('H8-1', 'validateSecurityEnv throws in production on default JWT secrets', () => {
    const savedEnv = ENV.NODE_ENV;
    const savedJwt = ENV.JWT_SECRET;
    (ENV as any).NODE_ENV = 'production';
    (ENV as any).JWT_SECRET = 'super_secret_jwt_key_ecommerce_2026_default';
    try {
      assert.throws(() => validateSecurityEnv(), /Weak or placeholder JWT_SECRET/i);
    } finally {
      (ENV as any).NODE_ENV = savedEnv;
      (ENV as any).JWT_SECRET = savedJwt;
    }
  });

  // --- M1: passwordChangedAt Token Revocation ---
  await runTest('M1-1', 'Invalidate JWT issued before user.passwordChangedAt', async () => {
    const token = generateAccessToken({
      userId: validUserId.toString(),
      role: 'customer',
      email: 'test@example.com',
    });
    (User as any).findById = async () => ({
      _id: validUserId,
      role: 'customer',
      isActive: true,
      passwordChangedAt: new Date(Date.now() + 60000),
    });
    const req: any = { cookies: { token }, headers: {} };
    const res = createMockRes();
    let nextCalled = false;
    await authenticate(req, res as any, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
  });

  // --- M5: Upload Magic-Byte Verification ---
  await runTest('M5-1', 'Reject spoofed HTML file disguised with .jpg and accept real PNG bytes', () => {
    const fakeJpg = path.join(os.tmpdir(), `fake-${Date.now()}.jpg`);
    const realPng = path.join(os.tmpdir(), `real-${Date.now()}.png`);
    fs.writeFileSync(fakeJpg, '<html><script>alert(1)</script></html>');
    fs.writeFileSync(realPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]));
    try {
      assert.equal(hasValidImageMagicBytes(fakeJpg), false);
      assert.equal(hasValidImageMagicBytes(realPng), true);
    } finally {
      fs.unlinkSync(fakeJpg);
      fs.unlinkSync(realPng);
    }
  });

  // Restore mocks
  (Product as any).findById = origProductFindById;
  (Coupon as any).findOne = origCouponFindOne;
  (Order as any).findById = origOrderFindById;
  (Order as any).findOne = origOrderFindOne;
  (Order as any).findOneAndUpdate = origOrderFindOneAndUpdate;
  (Cart as any).findOneAndUpdate = origCartFindOneAndUpdate;
  (User as any).findById = origUserFindById;

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
