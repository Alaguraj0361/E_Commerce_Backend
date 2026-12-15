import { Router } from 'express';
import {
  validateCoupon,
  getAllCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
} from '../controllers/coupon.controller.js';
import { authenticate, optionalAuth, requireRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  validateCouponSchema,
  createCouponSchema,
} from '../validators/coupon.validator.js';

const router = Router();

router.post('/validate', optionalAuth, validate(validateCouponSchema), validateCoupon);

// Admin routes
router.get('/', authenticate, requireRoles('admin', 'manager'), getAllCoupons);
router.post('/', authenticate, requireRoles('admin', 'manager'), validate(createCouponSchema), createCoupon);
router.put('/:id', authenticate, requireRoles('admin', 'manager'), updateCoupon);
router.delete('/:id', authenticate, requireRoles('admin', 'manager'), deleteCoupon);

export default router;
