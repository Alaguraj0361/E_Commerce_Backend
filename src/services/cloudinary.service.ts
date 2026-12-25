import crypto from 'crypto';
import { ENV } from '../config/env.js';

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    ENV.CLOUDINARY_CLOUD_NAME &&
      ENV.CLOUDINARY_API_KEY &&
      ENV.CLOUDINARY_API_SECRET
  );
}

/**
 * Converts a Cloudinary secure_url into an optimized WebP/auto-quality delivery URL.
 */
export function toOptimizedCloudinaryUrl(secureUrl: string, width?: number): string {
  if (!secureUrl || !secureUrl.includes('/image/upload/')) return secureUrl;
  const transform = width ? `f_auto,q_auto,w_${width},c_limit` : 'f_auto,q_auto';
  return secureUrl.replace('/image/upload/', `/image/upload/${transform}/`);
}

/**
 * Zero-dependency signed Cloudinary image upload (supports Base64 data URIs or file buffers).
 * Supports deterministic `publicId` so retries are 100% idempotent without duplicating assets.
 */
export async function uploadImageToCloudinary(
  dataUriOrUrl: string,
  folder = 'nalmara/products',
  deterministicPublicId?: string
): Promise<{ url: string; thumbnailUrl: string; publicId: string }> {
  if (!isCloudinaryConfigured()) {
    throw new Error(
      'Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are not configured.'
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signParams: Record<string, string> = {
    folder,
    timestamp: String(timestamp),
  };
  if (deterministicPublicId) {
    signParams.overwrite = 'true';
    signParams.public_id = deterministicPublicId;
  }

  const paramsToSign = Object.keys(signParams)
    .sort()
    .map((k) => `${k}=${signParams[k]}`)
    .join('&');

  const signature = crypto
    .createHash('sha1')
    .update(`${paramsToSign}${ENV.CLOUDINARY_API_SECRET}`)
    .digest('hex');

  const form = new FormData();
  form.append('file', dataUriOrUrl);
  form.append('folder', folder);
  form.append('timestamp', String(timestamp));
  if (deterministicPublicId) {
    form.append('public_id', deterministicPublicId);
    form.append('overwrite', 'true');
  }
  form.append('api_key', ENV.CLOUDINARY_API_KEY);
  form.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    ENV.CLOUDINARY_CLOUD_NAME
  )}/image/upload`;

  const response = await fetch(endpoint, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Cloudinary upload failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data: any = await response.json();
  const secureUrl: string = data.secure_url;

  return {
    url: toOptimizedCloudinaryUrl(secureUrl, 1200),
    thumbnailUrl: toOptimizedCloudinaryUrl(secureUrl, 480),
    publicId: data.public_id,
  };
}
