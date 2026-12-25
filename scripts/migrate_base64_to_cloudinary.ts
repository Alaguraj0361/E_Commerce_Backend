import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { ENV } from '../src/config/env.js';
import { Product } from '../src/models/Product.js';
import { Category } from '../src/models/Category.js';
import {
  isCloudinaryConfigured,
  uploadImageToCloudinary,
} from '../src/services/cloudinary.service.js';

const IS_BASE64_IMAGE = (val: unknown): val is string =>
  typeof val === 'string' && val.trim().startsWith('data:image/');

const isDryRun = process.argv.includes('--dry-run');

function shortHash(data: string): string {
  return crypto.createHash('sha1').update(data).digest('hex').slice(0, 10);
}

async function migrateBase64ImagesToCloudinary() {
  if (!ENV.MONGODB_URI) {
    throw new Error('MONGODB_URI is required.');
  }
  if (!isDryRun && !isCloudinaryConfigured()) {
    throw new Error(
      'Missing Cloudinary credentials. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env before running live migration (or pass --dry-run to verify backup & scan).'
    );
  }

  console.log(`[1/4] Connecting to MongoDB... (mode: ${isDryRun ? 'DRY-RUN (READ-ONLY)' : 'LIVE MIGRATION'})`);
  await mongoose.connect(ENV.MONGODB_URI);

  // Step 1: Create AND validate full JSON backup BEFORE touching any record
  const backupDir = path.resolve(process.cwd(), '..', 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `pre-cloudinary-backup-${stamp}.json`);

  const [allProducts, allCategories] = await Promise.all([
    Product.find().lean(),
    Category.find().lean(),
  ]);

  const backupPayload = {
    createdAt: new Date().toISOString(),
    mode: isDryRun ? 'dry-run' : 'live-migration',
    counts: {
      products: allProducts.length,
      categories: allCategories.length,
    },
    products: allProducts,
    categories: allCategories,
  };

  fs.writeFileSync(backupPath, JSON.stringify(backupPayload, null, 2), 'utf8');

  // Verify backup integrity immediately by re-reading and parsing
  const verifyParsed = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  const backupBytes = fs.statSync(backupPath).size;
  if (
    !verifyParsed ||
    verifyParsed.products?.length !== allProducts.length ||
    verifyParsed.categories?.length !== allCategories.length
  ) {
    throw new Error('Backup integrity verification failed! Aborting migration.');
  }

  console.log(
    `[2/4] Backup created & verified OK: ${backupPath} (${(backupBytes / (1024 * 1024)).toFixed(2)} MB, ${allProducts.length} products, ${allCategories.length} categories).`
  );

  let categoryBase64Count = 0;
  let productBase64Count = 0;
  let variantBase64Count = 0;
  let totalBase64Bytes = 0;
  let alreadyHttpCount = 0;
  const migratedUrls: Array<{ scope: string; name: string; url: string }> = [];
  const failedItems: Array<{ scope: string; name: string; error: string }> = [];

  // Step 2: Scan / Migrate Category images
  for (const cat of allCategories) {
    if (IS_BASE64_IMAGE(cat.image)) {
      categoryBase64Count++;
      totalBase64Bytes += cat.image.length;
      if (!isDryRun) {
        try {
          const publicId = `cat_${cat._id.toString()}_${shortHash(cat.image)}`;
          const uploaded = await uploadImageToCloudinary(cat.image, 'nalmara/categories', publicId);
          await Category.updateOne({ _id: cat._id }, { $set: { image: uploaded.url } });
          migratedUrls.push({ scope: 'category', name: cat.name, url: uploaded.url });
          console.log(`  [Category] Migrated "${cat.name}" -> ${uploaded.url}`);
        } catch (err: any) {
          failedItems.push({ scope: 'category', name: cat.name, error: err?.message || String(err) });
          console.error(`  [Category FAILED] "${cat.name}": ${err?.message || err}`);
        }
      }
    } else if (typeof cat.image === 'string' && cat.image.startsWith('http')) {
      alreadyHttpCount++;
    }
  }

  // Step 3: Scan / Migrate Product images (main + variants) — atomic per-product update for safe retries
  for (const prod of allProducts) {
    let changed = false;
    const updatedImages = [...(prod.images || [])];

    for (let i = 0; i < updatedImages.length; i++) {
      const img = updatedImages[i];
      if (img && IS_BASE64_IMAGE(img.url)) {
        productBase64Count++;
        totalBase64Bytes += img.url.length;
        if (!isDryRun) {
          try {
            const publicId = `prod_${prod._id.toString()}_img_${i}_${shortHash(img.url)}`;
            const uploaded = await uploadImageToCloudinary(img.url, 'nalmara/products', publicId);
            updatedImages[i] = { ...img, url: uploaded.url };
            migratedUrls.push({ scope: `product[${i}]`, name: prod.name, url: uploaded.url });
            changed = true;
          } catch (err: any) {
            failedItems.push({ scope: `product[${i}]`, name: prod.name, error: err?.message || String(err) });
            console.error(`  [Product FAILED] "${prod.name}"[${i}]: ${err?.message || err}`);
          }
        }
      } else if (img?.url?.startsWith('http')) {
        alreadyHttpCount++;
      }
    }

    const updatedVariants = [...(prod.variants || [])];
    for (let v = 0; v < updatedVariants.length; v++) {
      const variant = updatedVariants[v];
      if (variant && Array.isArray(variant.images)) {
        const vImgs = [...variant.images];
        for (let j = 0; j < vImgs.length; j++) {
          if (IS_BASE64_IMAGE(vImgs[j])) {
            variantBase64Count++;
            totalBase64Bytes += vImgs[j].length;
            if (!isDryRun) {
              try {
                const publicId = `prod_${prod._id.toString()}_var_${v}_${j}_${shortHash(vImgs[j])}`;
                const uploaded = await uploadImageToCloudinary(vImgs[j], 'nalmara/products/variants', publicId);
                vImgs[j] = uploaded.url;
                migratedUrls.push({ scope: `variant[${v}][${j}]`, name: prod.name, url: uploaded.url });
                changed = true;
              } catch (err: any) {
                failedItems.push({ scope: `variant[${v}][${j}]`, name: prod.name, error: err?.message || String(err) });
                console.error(`  [Variant FAILED] "${prod.name}"[${v}][${j}]: ${err?.message || err}`);
              }
            }
          } else if (typeof vImgs[j] === 'string' && vImgs[j].startsWith('http')) {
            alreadyHttpCount++;
          }
        }
        updatedVariants[v] = { ...variant, images: vImgs };
      }
    }

    if (!isDryRun && changed) {
      await Product.updateOne(
        { _id: prod._id },
        { $set: { images: updatedImages, variants: updatedVariants } }
      );
      console.log(`  [Product] Migrated "${prod.name}" (${prod.slug})`);
    }
  }

  // Step 4: Verify all migrated Cloudinary URLs return HTTP 200 + image/* (live mode only)
  let verifiedOkCount = 0;
  const verifyFailures: Array<{ scope: string; name: string; url: string; status: number | string }> = [];
  if (!isDryRun && migratedUrls.length > 0) {
    console.log(`[3.5/4] Verifying all ${migratedUrls.length} migrated Cloudinary URLs...`);
    for (const item of migratedUrls) {
      try {
        const res = await fetch(item.url, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.startsWith('image/')) {
          verifiedOkCount++;
        } else {
          verifyFailures.push({ ...item, status: `${res.status} (${ct})` });
        }
      } catch (err: any) {
        verifyFailures.push({ ...item, status: err?.message || 'FETCH_ERR' });
      }
    }
    const reportPath = path.join(backupDir, `cloudinary-migration-report-${stamp}.json`);
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          backupPath,
          totalMigrated: migratedUrls.length,
          verifiedOkCount,
          failedUploads: failedItems,
          verifyFailures,
        },
        null,
        2
      ),
      'utf8'
    );
    console.log(`  Migration report saved: ${reportPath}`);
  }

  const totalBase64Images = categoryBase64Count + productBase64Count + variantBase64Count;
  console.log(`[3/4] Scan Summary:`);
  console.log(`  - Category Base64 images : ${categoryBase64Count}`);
  console.log(`  - Product Base64 images  : ${productBase64Count}`);
  console.log(`  - Variant Base64 images  : ${variantBase64Count}`);
  console.log(`  - Total Base64 images    : ${totalBase64Images} (${(totalBase64Bytes / (1024 * 1024)).toFixed(2)} MB in MongoDB)`);
  console.log(`  - Already HTTPS URLs     : ${alreadyHttpCount}`);
  if (!isDryRun) {
    console.log(`  - Migrated & Verified OK : ${verifiedOkCount}/${migratedUrls.length}`);
    console.log(`  - Failed uploads         : ${failedItems.length}`);
    console.log(`  - Failed URL checks      : ${verifyFailures.length}`);
  }
  console.log(
    `[4/4] ${isDryRun ? 'DRY-RUN COMPLETE (0 database records modified, 0 uploads performed).' : 'LIVE MIGRATION COMPLETE.'}`
  );

  await mongoose.disconnect();
}

migrateBase64ImagesToCloudinary().catch((err) => {
  console.error('[Migration Failed]', err.message);
  process.exit(1);
});
