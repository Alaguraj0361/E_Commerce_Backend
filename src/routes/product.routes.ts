import { Router } from 'express';
import {
  getProducts,
  getProductBySlug,
  getProductById,
  getRelatedProducts,
  getHomeCollections,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/product.controller.js';
import { authenticate, optionalAuth, requireRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createProductSchema,
  updateProductSchema,
} from '../validators/product.validator.js';

const router = Router();

router.get('/collections/home', getHomeCollections);
router.get('/', optionalAuth, getProducts);
router.get('/slug/:slug', getProductBySlug);
router.get('/:id', optionalAuth, getProductById);
router.get('/:id/related', getRelatedProducts);

// Admin routes
router.post('/', authenticate, requireRoles('admin', 'manager'), validate(createProductSchema), createProduct);
router.put('/:id', authenticate, requireRoles('admin', 'manager'), validate(updateProductSchema), updateProduct);
router.delete('/:id', authenticate, requireRoles('admin', 'manager'), deleteProduct);

export default router;
