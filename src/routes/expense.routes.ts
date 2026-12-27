import { Router } from 'express';
import {
  getExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
} from '../controllers/expense.controller.js';
import {
  getSareePurchases,
  createSareePurchase,
  updateSareePurchase,
  updateSareePurchaseStock,
  deleteSareePurchase,
} from '../controllers/sareePurchase.controller.js';
import {
  getTailorCosts,
  createTailorCost,
  updateTailorCost,
  deleteTailorCost,
} from '../controllers/tailorCost.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();

// Saree Purchase Expenses (mounted before /:id routes)
router.get('/saree-purchases', authenticate, requireRoles('admin', 'manager', 'cashier'), getSareePurchases);
router.post('/saree-purchases', authenticate, requireRoles('admin', 'manager', 'cashier'), createSareePurchase);
router.put('/saree-purchases/:id', authenticate, requireRoles('admin', 'manager'), updateSareePurchase);
router.patch('/saree-purchases/:id/stock', authenticate, requireRoles('admin', 'manager', 'cashier'), updateSareePurchaseStock);
router.delete('/saree-purchases/:id', authenticate, requireRoles('admin', 'manager'), deleteSareePurchase);

// Tailor & Aari Work Cost Expenses (mounted before /:id routes)
router.get('/tailor-costs', authenticate, requireRoles('admin', 'manager', 'cashier'), getTailorCosts);
router.post('/tailor-costs', authenticate, requireRoles('admin', 'manager', 'cashier'), createTailorCost);
router.put('/tailor-costs/:id', authenticate, requireRoles('admin', 'manager'), updateTailorCost);
router.delete('/tailor-costs/:id', authenticate, requireRoles('admin', 'manager'), deleteTailorCost);

// Other Expenses
router.get('/', authenticate, requireRoles('admin', 'manager', 'cashier'), getExpenses);
router.post('/', authenticate, requireRoles('admin', 'manager', 'cashier'), createExpense);
router.put('/:id', authenticate, requireRoles('admin', 'manager'), updateExpense);
router.delete('/:id', authenticate, requireRoles('admin', 'manager'), deleteExpense);

export default router;
