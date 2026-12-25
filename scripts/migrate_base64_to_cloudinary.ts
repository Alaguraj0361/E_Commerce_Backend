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

async function verifyImageUrl(url: string): Promise<{ ok: boolean; status: string; contentType: string; bytes: number }> {
  try {
    let res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(15000) });
    if (res.status === 405) {
      res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(15000) });
    }
    const ct = res.headers.get('content-type') || '';
    const bytes = Number(res.headers.get('content-length') || 0);
    return {
      ok: res.ok && ct.startsWith('image/'),
      status: String(res.status),
      contentType: ct,
      bytes,
    };
  } catch (err: any) {
    return { ok: false, status: err?.message || 'FETCH_ERROR', contentType: '', bytes: 0 };
  }
}

async function migrateBase64ImagesToCloudinary() {
  if (!ENV.MONGODB_URI) {
    throw new Error('MONGODB_URI is required.');
  }
  if (!isDryRun && !isCloudinaryConfigured()) {
    throw new Error(
      'Missing Cloudinary credentials. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env before running live migration.'
    );
  }

  console.log(`[1/5] Connecting to MongoDB... (mode: ${isDryRun ? 'DRY-RUN (READ-ONLY)' : 'LIVE TWO-PHASE MIGRATION'})`);
  await mongoose.connect(ENV.MONGODB_URI);

  // PHASE 1: Create AND verify full JSON backup BEFORE touching any record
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
    mode: isDryRun ? 'dry-run' : 'live-two-phase-migration',
    counts: {
      products: allProducts.length,
      categories: allCategories.length,
    },
    products: allProducts,
    categories: allCategories,
  };

  fs.writeFileSync(backupPath, JSON.stringify(backupPayload, null, 2), 'utf8');

  const verifyParsed = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  const backupBytes = fs.statSync(backupPath).size;
  if (
    !verifyParsed ||
    verifyParsed.products?.length !== allProducts.length ||
    verifyParsed.categories?.length !== allCategories.length
  ) {
    throw new Error('Backup integrity verification failed! Aborting with 0 DB changes.');
  }
  console.log(
    `[2/5] Fresh backup created & verified OK: ${backupPath} (${(backupBytes / (1024 * 1024)).toFixed(2)} MB, ${allProducts.length} products, ${allCategories.length} categories).`
  );

  // PHASE 2: Stage ALL Cloudinary uploads in memory (ZERO DB writes yet!)
  let categoryBase64Count = 0;
  let productBase64Count = 0;
  let variantBase64Count = 0;
  let totalBase64Bytes = 0;
  let alreadyHttpCount = 0;

  const pendingCategoryUpdates: Array<{ _id: any; name: string; newImage: string }> = [];
  const pendingProductUpdates: Array<{ _id: any; name: string; slug: string; images: any[]; variants: any[] }> = [];
  const uploadedUrls: Array<{ scope: string; name: string; url: string; publicId: string }> = [];
  const failedUploads: Array<{ scope: string; name: string; error: string }> = [];

  for (const cat of allCategories) {
    if (IS_BASE64_IMAGE(cat.image)) {
      categoryBase64Count++;
      totalBase64Bytes += cat.image.length;
      if (!isDryRun) {
        try {
          const publicId = `cat_${cat._id.toString()}_${shortHash(cat.image)}`;
          const uploaded = await uploadImageToCloudinary(cat.image, 'nalmara/categories', publicId);
          pendingCategoryUpdates.push({ _id: cat._id, name: cat.name, newImage: uploaded.url });
          uploadedUrls.push({ scope: 'category', name: cat.name, url: uploaded.url, publicId: uploaded.publicId });
          console.log(`  [Upload OK] Category "${cat.name}" -> ${uploaded.url}`);
        } catch (err: any) {
          failedUploads.push({ scope: 'category', name: cat.name, error: err?.message || String(err) });
          console.error(`  [Upload FAILED] Category "${cat.name}": ${err?.message || err}`);
        }
      }
    } else if (typeof cat.image === 'string' && cat.image.startsWith('http')) {
      alreadyHttpCount++;
    }
  }

  for (const prod of allProducts) {
    let prodChanged = false;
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
            uploadedUrls.push({ scope: `product[${i}]`, name: prod.name, url: uploaded.url, publicId: uploaded.publicId });
            prodChanged = true;
            console.log(`  [Upload OK] Product "${prod.name}"[${i}] -> ${uploaded.url}`);
          } catch (err: any) {
            failedUploads.push({ scope: `product[${i}]`, name: prod.name, error: err?.message || String(err) });
            console.error(`  [Upload FAILED] Product "${prod.name}"[${i}]: ${err?.message || err}`);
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
                uploadedUrls.push({ scope: `variant[${v}][${j}]`, name: prod.name, url: uploaded.url, publicId: uploaded.publicId });
                prodChanged = true;
              } catch (err: any) {
                failedUploads.push({ scope: `variant[${v}][${j}]`, name: prod.name, error: err?.message || String(err) });
                console.error(`  [Upload FAILED] Variant "${prod.name}"[${v}][${j}]: ${err?.message || err}`);
              }
            }
          } else if (typeof vImgs[j] === 'string' && vImgs[j].startsWith('http')) {
            alreadyHttpCount++;
          }
        }
        updatedVariants[v] = { ...variant, images: vImgs };
      }
    }

    if (!isDryRun && prodChanged) {
      pendingProductUpdates.push({
        _id: prod._id,
        name: prod.name,
        slug: prod.slug,
        images: updatedImages,
        variants: updatedVariants,
      });
    }
  }

  const totalBase64Images = categoryBase64Count + productBase64Count + variantBase64Count;
  if (isDryRun) {
    console.log(`[3/5] DRY-RUN Summary: ${totalBase64Images} Base64 images (${(totalBase64Bytes / (1024 * 1024)).toFixed(2)} MB). 0 DB records modified.`);
    await mongoose.disconnect();
    return;
  }

  // ABORT BEFORE ANY DB WRITE IF ANY UPLOAD FAILED
  if (failedUploads.length > 0) {
    console.error(`[ABORT] ${failedUploads.length} upload(s) failed. ZERO MongoDB records were modified!`);
    await mongoose.disconnect();
    process.exit(1);
  }

  // PHASE 3: Verify ALL uploaded Cloudinary URLs return HTTP 200 + valid image/* BEFORE ANY DB WRITE
  console.log(`[3/5] Verifying all ${uploadedUrls.length} uploaded Cloudinary URLs (HTTP 200 + image/*) BEFORE touching MongoDB...`);
  let verifiedOkCount = 0;
  const verifyFailures: Array<{ scope: string; name: string; url: string; status: string; contentType: string }> = [];

  for (const item of uploadedUrls) {
    const check = await verifyImageUrl(item.url);
    if (check.ok) {
      verifiedOkCount++;
    } else {
      verifyFailures.push({ ...item, status: check.status, contentType: check.contentType });
    }
  }

  if (verifyFailures.length > 0 || verifiedOkCount !== uploadedUrls.length) {
    console.error(
      `[ABORT] URL verification failed (${verifyFailures.length} failed, ${verifiedOkCount}/${uploadedUrls.length} OK). ZERO MongoDB records were modified!`
    );
    await mongoose.disconnect();
    process.exit(1);
  }
  console.log(`  All ${verifiedOkCount}/${uploadedUrls.length} Cloudinary URLs verified HTTP 200 + image/*!`);

  // PHASE 4: Commit MongoDB updates ONLY after 100% uploads & 100% URL checks succeeded
  console.log(`[4/5] Applying verified URL updates to MongoDB (${pendingCategoryUpdates.length} categories, ${pendingProductUpdates.length} products)...`);
  const appliedCategoryIds: any[] = [];
  const appliedProductIds: any[] = [];
  try {
    for (const c of pendingCategoryUpdates) {
      await Category.updateOne({ _id: c._id }, { $set: { image: c.newImage } });
      appliedCategoryIds.push(c._id);
    }
    for (const p of pendingProductUpdates) {
      await Product.updateOne({ _id: p._id }, { $set: { images: p.images, variants: p.variants } });
      appliedProductIds.push(p._id);
    }
  } catch (dbErr: any) {
    console.error(`[DB WRITE ERROR] Rolling back ${appliedCategoryIds.length} categories & ${appliedProductIds.length} products from backup...`, dbErr.message);
    for (const cId of appliedCategoryIds) {
      const orig = allCategories.find((x) => x._id.toString() === cId.toString());
      if (orig) await Category.updateOne({ _id: cId }, { $set: { image: orig.image } });
    }
    for (const pId of appliedProductIds) {
      const orig = allProducts.find((x) => x._id.toString() === pId.toString());
      if (orig) await Product.updateOne({ _id: pId }, { $set: { images: orig.images, variants: orig.variants } });
    }
    await mongoose.disconnect();
    process.exit(1);
  }

  // PHASE 5: Save migration report
  const reportPath = path.join(backupDir, `cloudinary-migration-report-${stamp}.json`);
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        backupPath,
        backupSizeMB: Number((backupBytes / (1024 * 1024)).toFixed(2)),
        rollbackAvailable: true,
        categoriesUpdated: pendingCategoryUpdates.length,
        productsUpdated: pendingProductUpdates.length,
        totalBase64Migrated: uploadedUrls.length,
        verifiedHttp200ImageCount: verifiedOkCount,
        failedUploads,
        verifyFailures,
        migratedAssets: uploadedUrls,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`[5/5] LIVE MIGRATION COMPLETE!`);
  console.log(`  - Backup preserved   : ${backupPath}`);
  console.log(`  - Migration report   : ${reportPath}`);
  console.log(`  - Categories updated : ${pendingCategoryUpdates.length}`);
  console.log(`  - Products updated   : ${pendingProductUpdates.length}`);
  console.log(`  - Images migrated    : ${uploadedUrls.length} (HTTP 200 image/* verified: ${verifiedOkCount}/${uploadedUrls.length})`);
  console.log(`  - Failed uploads     : ${failedUploads.length}`);

  await mongoose.disconnect();
}

migrateBase64ImagesToCloudinary().catch((err) => {
  console.error('[Migration Failed]', err.message);
  process.exit(1);
});
