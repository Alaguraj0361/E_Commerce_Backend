import { Router } from 'express';
import {
  getUserOrders,
  getOrderById,
  trackOrderPublic,
  getAllOrders,
  updateOrderStatus,
  deleteOrder,
  clearAllOrders,
} from '../controllers/order.controller.js';
import { authenticate, requireAdmin, requireRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { trackOrderLimiter } from '../middleware/rateLimiter.js';
import { updateOrderStatusSchema } from '../validators/order.validator.js';

const router = Router();

router.get('/track/:identifier', trackOrderLimiter, trackOrderPublic);
router.get('/', authenticate, getUserOrders);
router.get('/:id', authenticate, getOrderById);

// Admin & Manager routes
router.get('/admin/all', authenticate, requireRoles('admin', 'manager'), getAllOrders);
router.put(
  '/admin/:id/status',
  authenticate,
  requireRoles('admin', 'manager'),
  validate(updateOrderStatusSchema),
  updateOrderStatus
);
router.delete('/admin/clear-all', authenticate, requireAdmin, clearAllOrders);
router.delete('/admin/:id', authenticate, requireRoles('admin', 'manager'), deleteOrder);

export default router;
