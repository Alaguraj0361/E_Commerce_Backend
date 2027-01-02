import { Router } from 'express';
import {
  getDashboardStats,
  getCustomers,
  deleteCustomer,
  getAllUsers,
  createUser,
  updateUser,
  deleteUser,
  getProfitReport,
  bulkUpdateProductCosts,
  getMailHealth,
  sendAdminTestEmail,
} from '../controllers/admin.controller.js';
import { getExecutiveReports } from '../controllers/reports.controller.js';
import { authenticate, requireAdmin, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/analytics', authenticate, requireRoles('admin', 'manager'), getDashboardStats);
router.get('/reports', authenticate, requireRoles('admin', 'manager'), getExecutiveReports);
router.get('/mail-health', authenticate, requireRoles('admin', 'manager'), getMailHealth);
router.post('/mail-test', authenticate, requireRoles('admin', 'manager'), sendAdminTestEmail);
router.get('/profit-report', authenticate, requireRoles('admin', 'manager'), getProfitReport);
router.patch('/products/costs', authenticate, requireRoles('admin', 'manager'), bulkUpdateProductCosts);
router.get('/customers', authenticate, requireRoles('admin', 'manager'), getCustomers);
router.delete('/customers/:id', authenticate, requireAdmin, deleteCustomer);

router.get('/users', authenticate, requireRoles('admin', 'manager'), getAllUsers);
router.post('/users', authenticate, requireRoles('admin', 'manager'), createUser);
router.put('/users/:id', authenticate, requireRoles('admin', 'manager'), updateUser);
router.delete('/users/:id', authenticate, requireAdmin, deleteUser);

export default router;
