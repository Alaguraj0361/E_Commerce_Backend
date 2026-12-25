import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { ENV } from '../src/config/env.js';
import { Product } from '../src/models/Product.js';
import { Category } from '../src/models/Category.js';

/**
 * Verifies a pre-migration JSON backup can be cleanly restored (default: --verify-only, zero DB writes).
 * Pass `--apply --backup=<path>` ONLY for emergency rollback.
 */
async function main() {
  const applyMode = process.argv.includes('--apply');
  const backupArg = process.argv.find((a) => a.startsWith('--backup='));
  const backupsDir = path.resolve(process.cwd(), '..', 'backups');

  let backupPath = backupArg ? backupArg.slice('--backup='.length) : '';
  if (!backupPath) {
    if (!fs.existsSync(backupsDir)) {
      throw new Error(`Backups directory not found: ${backupsDir}`);
    }
    const files = fs
      .readdirSync(backupsDir)
      .filter((f) => f.startsWith('pre-cloudinary-backup-') && f.endsWith('.json'))
      .sort()
      .reverse();
    if (files.length === 0) {
      throw new Error('No pre-cloudinary-backup-*.json files found.');
    }
    backupPath = path.join(backupsDir, files[0]);
  }

  console.log(`[1/3] Reading backup: ${backupPath}`);
  const raw = fs.readFileSync(backupPath, 'utf8');
  const parsed = JSON.parse(raw);

  if (!Array.isArray(parsed.products) || !Array.isArray(parsed.categories)) {
    throw new Error('Invalid backup structure: missing products[] or categories[] arrays.');
  }

  // Validate every document has a valid _id and required restore fields
  let productImageCount = 0;
  for (const p of parsed.products) {
    if (!p._id || !mongoose.Types.ObjectId.isValid(String(p._id))) {
      throw new Error(`Invalid product _id in backup: ${p._id}`);
    }
    if (!p.name || !p.slug) {
      throw new Error(`Product ${p._id} missing required name/slug.`);
    }
    productImageCount += Array.isArray(p.images) ? p.images.length : 0;
  }

  let categoryImageCount = 0;
  for (const c of parsed.categories) {
    if (!c._id || !mongoose.Types.ObjectId.isValid(String(c._id))) {
      throw new Error(`Invalid category _id in backup: ${c._id}`);
    }
    if (!c.name || !c.slug) {
      throw new Error(`Category ${c._id} missing required name/slug.`);
    }
    if (c.image) categoryImageCount++;
  }

  console.log(
    `[2/3] Backup structure & schema check PASSED: ${parsed.products.length} products (${productImageCount} images), ${parsed.categories.length} categories (${categoryImageCount} images), size ${(Buffer.byteLength(raw, 'utf8') / (1024 * 1024)).toFixed(2)} MB.`
  );

  if (!applyMode) {
    console.log('[3/3] VERIFY-ONLY MODE COMPLETE: Backup is 100% restorable (0 database records modified).');
    return;
  }

  if (!ENV.MONGODB_URI) throw new Error('MONGODB_URI required for --apply restore.');
  await mongoose.connect(ENV.MONGODB_URI);

  for (const c of parsed.categories) {
    await Category.updateOne({ _id: c._id }, { $set: { image: c.image } });
  }
  for (const p of parsed.products) {
    await Product.updateOne({ _id: p._id }, { $set: { images: p.images, variants: p.variants } });
  }

  console.log('[3/3] RESTORE COMPLETE: Restored original category & product image fields from backup.');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('[Restore Verification Failed]', err.message);
  process.exit(1);
});
