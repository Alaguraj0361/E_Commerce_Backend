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
  getWebsiteStitchingRequests,
  decideWebsiteStitchingRequest,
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
import { authenticate, requireRoles } from '../middleware/auth.js';
import { publicFormLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Public Customer Booking Routes
router.post('/book', publicFormLimiter, bookStitchingService);
router.post('/public-booking', publicFormLimiter, bookStitchingService);

// Category Routes
router.get('/categories', getStitchingCategories);
router.post('/categories', authenticate, requireRoles('admin', 'manager', 'tailor'), createStitchingCategory);
router.put('/categories/:id', authenticate, requireRoles('admin', 'manager', 'tailor'), updateStitchingCategory);
router.delete('/categories/:id', authenticate, requireRoles('admin', 'manager', 'tailor'), deleteStitchingCategory);

// Measurement Routes
router.get('/measurements', authenticate, requireRoles('admin', 'manager', 'tailor'), getStitchingMeasurements);
router.post('/measurements', authenticate, requireRoles('admin', 'manager', 'tailor'), createStitchingMeasurement);
router.put('/measurements/:id', authenticate, requireRoles('admin', 'manager', 'tailor'), updateStitchingMeasurement);
router.delete('/measurements/:id', authenticate, requireRoles('admin', 'manager', 'tailor'), deleteStitchingMeasurement);

// Dispatch Order Routes
router.get('/dispatch-orders', authenticate, requireRoles('admin', 'manager', 'tailor', 'cashier'), getStitchingOrders);
router.get('/website-requests', authenticate, requireRoles('admin', 'manager', 'tailor'), getWebsiteStitchingRequests);
router.patch('/website-requests/:id/decision', authenticate, requireRoles('admin', 'manager', 'tailor'), decideWebsiteStitchingRequest);
router.post('/dispatch-orders', authenticate, requireRoles('admin', 'manager', 'tailor'), createStitchingOrder);
router.put('/dispatch-orders/:id', authenticate, requireRoles('admin', 'manager', 'tailor'), updateStitchingOrder);
router.delete('/dispatch-orders/:id', authenticate, requireRoles('admin', 'manager', 'tailor', 'cashier'), deleteStitchingOrder);

// Stitching Gallery Routes
router.get('/gallery', getStitchingGallery);
router.post('/gallery', authenticate, requireRoles('admin', 'manager', 'tailor'), createStitchingGalleryItem);
router.put('/gallery/:id', authenticate, requireRoles('admin', 'manager', 'tailor'), updateStitchingGalleryItem);
router.delete('/gallery/:id', authenticate, requireRoles('admin', 'manager', 'tailor'), deleteStitchingGalleryItem);

export default router;
