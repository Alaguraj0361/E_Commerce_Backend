import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import path from 'path';


import { ENV, validateSecurityEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import { generalLimiter } from './middleware/rateLimiter.js';
import { sanitizeInputs } from './middleware/sanitize.js';
import { errorHandler } from './middleware/errorHandler.js';

// Import Route Handlers
import authRoutes from './routes/auth.routes.js';
import productRoutes from './routes/product.routes.js';
import categoryRoutes from './routes/category.routes.js';
import brandRoutes from './routes/brand.routes.js';
import cartRoutes from './routes/cart.routes.js';
import wishlistRoutes from './routes/wishlist.routes.js';
import couponRoutes from './routes/coupon.routes.js';
import checkoutRoutes from './routes/checkout.routes.js';
import orderRoutes from './routes/order.routes.js';
import reviewRoutes from './routes/review.routes.js';
import adminRoutes from './routes/admin.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import contactRoutes from './routes/contact.routes.js';
import stitchingRoutes from './routes/stitching.routes.js';
import billingRoutes from './routes/billing.routes.js';
import expenseRoutes from './routes/expense.routes.js';
import { handleRazorpayWebhook } from './controllers/webhook.controller.js';


const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security Headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
    },
  })
);

// CORS
const allowedOrigins = [
  ENV.FRONTEND_URL?.replace(/\/$/, ''),
  ENV.ADMIN_URL?.replace(/\/$/, ''),
  'https://admin.nalmarafashion.com',
  'https://nalmarafashion.com',
  'https://www.nalmarafashion.com',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
].filter(Boolean) as string[];

const ALLOWED_PREVIEW_ORIGIN_RE =
  /^https:\/\/(nalmara|nalmarafashion)[a-z0-9-]*\.vercel\.app$/i;

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.replace(/\/$/, '');
      if (
        allowedOrigins.includes(cleanOrigin) ||
        (ENV.NODE_ENV !== 'production' && ALLOWED_PREVIEW_ORIGIN_RE.test(cleanOrigin))
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-guest-id'],
  })
);

// Request Logging
if (ENV.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Razorpay Webhook: Receives raw buffer for HMAC SHA256 signature verification
app.post(
  '/api/payments/razorpay/webhook',
  express.raw({ type: '*/*' }),
  handleRazorpayWebhook
);

// 2. Standard Body Parsing & NoSQL/Prototype Injection Sanitization
app.use(express.json({ limit: '3mb' }));
app.use(express.urlencoded({ extended: true, limit: '3mb' }));
app.use(cookieParser());
app.use(sanitizeInputs);

// Rate Limiting
app.use('/api', generalLimiter);

// Serve static uploaded files with strict nosniff + sandbox CSP headers
const uploadsPath = path.resolve(process.cwd(), 'uploads');
app.use(
  '/uploads',
  express.static(uploadsPath, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    },
  })
);

// Health Check
app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/payments', checkoutRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/stitching', stitchingRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/expenses', expenseRoutes);

// 404 Handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `API Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized Error Handling
app.use(errorHandler);

// Start Server
export const startServer = async () => {
  validateSecurityEnv();
  await connectDB();
  const server = app.listen(ENV.PORT, () => {
    console.log(`=============================================`);
    console.log(`  E-Commerce Backend Server Started`);
    console.log(`  Port: http://localhost:${ENV.PORT}`);
    console.log(`  Mode: ${ENV.NODE_ENV}`);
    console.log(`  Health Check: http://localhost:${ENV.PORT}/api/health`);
    console.log(`=============================================`);
  });
  return server;
};

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

export default app;
