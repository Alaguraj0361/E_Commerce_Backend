import { Router } from 'express';
import { getDashboardStats, getCustomers, deleteCustomer } from '../controllers/admin.controller.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/analytics', authenticate, requireAdmin, getDashboardStats);
router.get('/customers', authenticate, requireAdmin, getCustomers);
router.delete('/customers/:id', authenticate, requireAdmin, deleteCustomer);

export default router;
