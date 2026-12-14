import { Router } from 'express';
import {
  getStitchingCategories,
  createStitchingCategory,
  updateStitchingCategory,
  deleteStitchingCategory,
  getStitchingMeasurements,
  createStitchingMeasurement,
  updateStitchingMeasurement,
  deleteStitchingMeasurement,
  getStitchingOrders,
  createStitchingOrder,
  updateStitchingOrder,
  deleteStitchingOrder,
  bookStitchingService,
} from '../controllers/stitching.controller.js';
import {
  getStitchingGallery,
  createStitchingGalleryItem,
  updateStitchingGalleryItem,
  deleteStitchingGalleryItem,
} from '../controllers/stitchingGallery.controller.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { publicFormLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Public Customer Booking Routes
router.post('/book', publicFormLimiter, bookStitchingService);
router.post('/public-booking', publicFormLimiter, bookStitchingService);

// Category Routes
router.get('/categories', getStitchingCategories);
router.post('/categories', authenticate, requireAdmin, createStitchingCategory);
router.put('/categories/:id', authenticate, requireAdmin, updateStitchingCategory);
router.delete('/categories/:id', authenticate, requireAdmin, deleteStitchingCategory);

// Measurement Routes
router.get('/measurements', authenticate, requireAdmin, getStitchingMeasurements);
router.post('/measurements', authenticate, requireAdmin, createStitchingMeasurement);
router.put('/measurements/:id', authenticate, requireAdmin, updateStitchingMeasurement);
router.delete('/measurements/:id', authenticate, requireAdmin, deleteStitchingMeasurement);

// Dispatch Order Routes
router.get('/dispatch-orders', authenticate, requireAdmin, getStitchingOrders);
router.post('/dispatch-orders', authenticate, requireAdmin, createStitchingOrder);
router.put('/dispatch-orders/:id', authenticate, requireAdmin, updateStitchingOrder);
router.delete('/dispatch-orders/:id', authenticate, requireAdmin, deleteStitchingOrder);

// Stitching Gallery Routes
router.get('/gallery', getStitchingGallery);
router.post('/gallery', authenticate, requireAdmin, createStitchingGalleryItem);
router.put('/gallery/:id', authenticate, requireAdmin, updateStitchingGalleryItem);
router.delete('/gallery/:id', authenticate, requireAdmin, deleteStitchingGalleryItem);

export default router;
