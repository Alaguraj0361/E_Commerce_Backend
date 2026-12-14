import { Router } from 'express';
import {
  getOrderSummary,
  createRazorpayOrder,
  verifyRazorpayPayment,
  createCodOrder,
} from '../controllers/checkout.controller.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';

const router = Router();

// Order Summary
router.post('/summary', optionalAuth, getOrderSummary);

// Razorpay Checkout (UPI - GPay, PhonePe, Paytm, QR, Net Banking, Cards)
router.post('/razorpay/create-order', authenticate, createRazorpayOrder);
router.post('/razorpay/verify-payment', authenticate, verifyRazorpayPayment);

// Cash on Delivery (COD)
router.post('/cod/create-order', authenticate, createCodOrder);

export default router;
