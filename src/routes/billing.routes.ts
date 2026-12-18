import { Router } from 'express';
import {
  createBill,
  getBills,
  getBillById,
  voidBill,
  markBillPaid,
  deleteBill,
} from '../controllers/billing.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/invoices', authenticate, requireRoles('admin', 'manager', 'cashier'), getBills);
router.get('/invoices/:id', authenticate, requireRoles('admin', 'manager', 'cashier'), getBillById);
router.post('/invoices', authenticate, requireRoles('admin', 'manager', 'cashier'), createBill);
router.patch('/invoices/:id/void', authenticate, requireRoles('admin', 'manager'), voidBill);
router.patch('/invoices/:id/paid', authenticate, requireRoles('admin', 'manager'), markBillPaid);
router.delete('/invoices/:id', authenticate, requireRoles('admin', 'manager'), deleteBill);

export default router;
