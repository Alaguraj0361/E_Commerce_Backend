import { Router } from 'express';
import {
  getPublicReviews,
  getProductReviews,
  createReview,
  voteHelpful,
  getAllReviewsAdmin,
  deleteReviewAdmin,
} from '../controllers/review.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createReviewSchema } from '../validators/review.validator.js';

const router = Router();

router.get('/', getPublicReviews);
router.get('/admin/all', authenticate, requireRoles('admin', 'manager'), getAllReviewsAdmin);
router.delete('/admin/:id', authenticate, requireRoles('admin', 'manager'), deleteReviewAdmin);

router.get('/product/:id', getProductReviews);
router.post('/product/:id', authenticate, validate(createReviewSchema), createReview);
router.post('/:id/helpful', voteHelpful);

export default router;
