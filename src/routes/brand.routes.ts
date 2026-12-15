import { Router } from 'express';
import { getBrands, createBrand, deleteBrand } from '../controllers/brand.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', getBrands);
router.post('/', authenticate, requireRoles('admin', 'manager'), createBrand);
router.delete('/:id', authenticate, requireRoles('admin', 'manager'), deleteBrand);

export default router;
