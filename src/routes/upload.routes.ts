import { Router } from 'express';
import {
  uploadMiddleware,
  uploadSingleImage,
  uploadMultipleImages,
} from '../controllers/upload.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();

router.post('/single', authenticate, requireRoles('admin', 'manager', 'tailor'), uploadMiddleware.single('image'), uploadSingleImage);
router.post('/multiple', authenticate, requireRoles('admin', 'manager', 'tailor'), uploadMiddleware.array('images', 10), uploadMultipleImages);

export default router;
