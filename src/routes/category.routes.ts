import { Router } from 'express';
import {
  getCategories,
  getCategoryBySlug,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/category.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', getCategories);
router.get('/:slug', getCategoryBySlug);

// Admin
router.post('/', authenticate, requireRoles('admin', 'manager'), createCategory);
router.put('/:id', authenticate, requireRoles('admin', 'manager'), updateCategory);
router.delete('/:id', authenticate, requireRoles('admin', 'manager'), deleteCategory);

export default router;
