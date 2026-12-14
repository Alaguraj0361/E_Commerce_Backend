import { Request, Response } from 'express';
import crypto from 'crypto';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { sendSuccess, sendError } from '../utils/apiResponse.js';

const uploadDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.jpg';
    cb(null, `img-${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype.toLowerCase();

  if (ALLOWED_EXTENSIONS.has(ext) && ALLOWED_MIME_TYPES.has(mime)) {
    cb(null, true);
  } else {
    cb(new Error('Only raster image files (JPEG, PNG, WebP, GIF) are allowed'));
  }
};

export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter,
});

export const uploadSingleImage = (req: Request, res: Response): void => {
  if (!req.file) {
    sendError(res, 'No image file uploaded', 400);
    return;
  }
  const host = req.get('host') || 'localhost:5000';
  const protocol = req.protocol || 'http';
  const fileUrl = `${protocol}://${host}/uploads/${req.file.filename}`;
  sendSuccess(res, 'Image uploaded successfully', { 
    url: fileUrl, 
    relativeUrl: `/uploads/${req.file.filename}` 
  });
};

export const uploadMultipleImages = (req: Request, res: Response): void => {
  const files = req.files as Express.Multer.File[];
  if (!files || files.length === 0) {
    sendError(res, 'No image files uploaded', 400);
    return;
  }
  const host = req.get('host') || 'localhost:5000';
  const protocol = req.protocol || 'http';
  const urls = files.map((f) => `${protocol}://${host}/uploads/${f.filename}`);
  sendSuccess(res, 'Images uploaded successfully', { 
    urls,
    files: files.map((f) => ({
      url: `${protocol}://${host}/uploads/${f.filename}`,
      filename: f.filename,
      originalName: f.originalname,
    })),
  });
};
