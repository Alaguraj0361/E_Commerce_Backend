import { Request, Response } from 'express';
import crypto from 'crypto';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { ENV } from '../config/env.js';

const uploadDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/**
 * Verify raster image magic bytes so spoofed HTML/JS/PHP files disguised with image extensions are rejected.
 */
export function hasValidImageMagicBytes(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;

    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return true;
    }
    // GIF: 47 49 46 38 (GIF8)
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return true;
    // WebP: RIFF....WEBP
    if (
      bytesRead >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function getTrustedPublicBaseUrl(): string {
  if (ENV.BACKEND_PUBLIC_URL) {
    return ENV.BACKEND_PUBLIC_URL.replace(/\/$/, '');
  }
  if (ENV.NODE_ENV === 'production') {
    return 'https://api.nalmarafashion.com';
  }
  return `http://localhost:${ENV.PORT}`;
}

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
  if (!hasValidImageMagicBytes(req.file.path)) {
    try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    sendError(res, 'Uploaded file failed image signature verification', 400);
    return;
  }
  const baseUrl = getTrustedPublicBaseUrl();
  const fileUrl = `${baseUrl}/uploads/${req.file.filename}`;
  sendSuccess(res, 'Image uploaded successfully', {
    url: fileUrl,
    relativeUrl: `/uploads/${req.file.filename}`,
  });
};

export const uploadMultipleImages = (req: Request, res: Response): void => {
  const files = req.files as Express.Multer.File[];
  if (!files || files.length === 0) {
    sendError(res, 'No image files uploaded', 400);
    return;
  }
  for (const f of files) {
    if (!hasValidImageMagicBytes(f.path)) {
      for (const cleanup of files) {
        try { fs.unlinkSync(cleanup.path); } catch { /* ignore */ }
      }
      sendError(res, `File "${f.originalname}" failed image signature verification`, 400);
      return;
    }
  }
  const baseUrl = getTrustedPublicBaseUrl();
  const urls = files.map((f) => `${baseUrl}/uploads/${f.filename}`);
  sendSuccess(res, 'Images uploaded successfully', {
    urls,
    files: files.map((f) => ({
      url: `${baseUrl}/uploads/${f.filename}`,
      filename: f.filename,
      originalName: f.originalname,
    })),
  });
};
