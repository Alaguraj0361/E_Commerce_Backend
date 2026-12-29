import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from backend directory and current working directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') });

export const ENV = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGODB_URI: process.env.MONGODB_URI || '',
  
  JWT_SECRET: process.env.JWT_SECRET || 'super_secret_jwt_key_ecommerce_2026_default',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'super_secret_refresh_jwt_key_ecommerce_2026_default',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder_key',
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || 'whsec_placeholder_secret',
  
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder_key',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || 'rzp_test_placeholder_secret',
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  
  SMTP_HOST: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
  SMTP_PORT: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 465,
  SMTP_USER: (process.env.SMTP_USER || 'nalmarafashion@gmail.com').trim(),
  SMTP_PASSWORD: (process.env.SMTP_PASSWORD || process.env.SMTP_PASS || '').replace(/\s+/g, ''),
  EMAIL_SERVICE_URL: (process.env.EMAIL_SERVICE_URL || '').trim(),
  EMAIL_API_SECRET: (process.env.EMAIL_API_SECRET || '').trim(),
  EMAIL_FROM: (process.env.EMAIL_FROM || process.env.SMTP_USER || 'nalmarafashion@gmail.com').trim(),
  ADMIN_EMAIL: (process.env.ADMIN_EMAIL || process.env.SMTP_USER || 'nalmarafashion@gmail.com').trim(),
  
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',
  ADMIN_URL: process.env.ADMIN_URL || '',
  BACKEND_PUBLIC_URL: process.env.BACKEND_PUBLIC_URL || '',

  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || '',
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
};

export function validateSecurityEnv(): void {
  const isProd = ENV.NODE_ENV === 'production';

  if (!ENV.MONGODB_URI) {
    const msg = '[Security Error] MONGODB_URI environment variable is missing.';
    if (isProd) throw new Error(msg);
    console.warn(msg);
  }

  const weakDefaults = [
    'super_secret_jwt_key_ecommerce_2026_default',
    'super_secret_refresh_jwt_key_ecommerce_2026_default',
  ];
  if (
    !ENV.JWT_SECRET ||
    !ENV.JWT_REFRESH_SECRET ||
    ENV.JWT_SECRET.length < 16 ||
    ENV.JWT_REFRESH_SECRET.length < 16 ||
    weakDefaults.includes(ENV.JWT_SECRET) ||
    weakDefaults.includes(ENV.JWT_REFRESH_SECRET)
  ) {
    const msg =
      '[Security Error] Weak or placeholder JWT_SECRET / JWT_REFRESH_SECRET detected. Set strong random secrets (>=16 chars) in environment variables.';
    if (isProd) throw new Error(msg);
    console.warn(msg);
  }

  if (
    !ENV.RAZORPAY_WEBHOOK_SECRET ||
    ENV.RAZORPAY_WEBHOOK_SECRET.includes('placeholder')
  ) {
    const msg =
      '[Security Error] RAZORPAY_WEBHOOK_SECRET is missing or placeholder. Production requires a valid Razorpay webhook secret.';
    if (isProd) throw new Error(msg);
    console.warn(msg);
  }

  if (
    !ENV.RAZORPAY_KEY_ID ||
    !ENV.RAZORPAY_KEY_SECRET ||
    ENV.RAZORPAY_KEY_ID.includes('placeholder') ||
    ENV.RAZORPAY_KEY_SECRET.includes('placeholder')
  ) {
    const msg =
      '[Security Error] RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are missing or placeholder in production.';
    if (isProd) throw new Error(msg);
    console.warn(msg);
  }
}
