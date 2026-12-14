import { Router } from 'express';
import {
  getOrderSummary,
  createRazorpayOrder,
  verifyRazorpayPayment,
  createCodOrder,
} from '../controllers/checkout.controller.js';
import { optionalAuth } from '../middleware/auth.js';
import { checkoutLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Order Summary
router.post('/summary', optionalAuth, getOrderSummary);

// Razorpay Checkout (UPI - GPay, PhonePe, Paytm, QR, Net Banking, Cards) — supports logged-in & guest checkout
router.post('/razorpay/create-order', checkoutLimiter, optionalAuth, createRazorpayOrder);
router.post('/razorpay/verify-payment', checkoutLimiter, optionalAuth, verifyRazorpayPayment);

// Cash on Delivery (COD) — supports logged-in & guest checkout
router.post('/cod/create-order', checkoutLimiter, optionalAuth, createCodOrder);

export default router;
