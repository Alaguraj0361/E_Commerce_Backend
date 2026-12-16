import mongoose from 'mongoose';
import { Product } from '../models/Product.js';

export interface InventoryItemToDecrement {
  product: any;
  variantId?: string;
  quantity: number;
  name?: string;
}

export interface DecrementResult {
  success: boolean;
  failedItem?: string;
  errorMessage?: string;
}

/**
 * Atomically decrements product and variant inventory with strict non-negative conditions (stock >= qty).
 * Uses $elemMatch + arrayFilters so the exact selected variant is always decremented.
 * If any item cannot be decremented due to concurrent depletion, all previously decremented
 * items in this batch are rolled back immediately, guaranteeing consistency and zero overselling.
 */
export async function decrementInventoryAtomic(
  items: InventoryItemToDecrement[]
): Promise<DecrementResult> {
  const decrementedSoFar: InventoryItemToDecrement[] = [];

  for (const item of items) {
    const qty = Math.max(1, item.quantity);
    const productId = item.product?._id || item.product;

    // 1. If variant is present, decrement the exact variant stock atomically via $elemMatch + arrayFilters
    if (item.variantId) {
      const variantFilterVal = mongoose.Types.ObjectId.isValid(item.variantId)
        ? new mongoose.Types.ObjectId(item.variantId)
        : item.variantId;

      const updatedVariant = await Product.findOneAndUpdate(
        {
          _id: productId,
          variants: { $elemMatch: { _id: variantFilterVal, stock: { $gte: qty } } },
        },
        {
          $inc: { 'variants.$[v].stock': -qty },
        },
        {
          new: true,
          arrayFilters: [{ 'v._id': variantFilterVal, 'v.stock': { $gte: qty } }],
        }
      );

      if (!updatedVariant) {
        // Rollback previously decremented items
        await rollbackInventory(decrementedSoFar);
        return {
          success: false,
          failedItem: item.name || String(productId),
          errorMessage: `Insufficient stock for variant "${item.name || productId}"`,
        };
      }

      // Keep top-level stock synced with the sum of all variant stocks
      const syncedTotal = (updatedVariant.variants || []).reduce(
        (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
        0
      );
      await Product.updateOne({ _id: productId }, { $set: { stock: syncedTotal } });
    } else {
      // 2. Single-SKU product: decrement main product stock atomically
      const updatedProduct = await Product.findOneAndUpdate(
        {
          _id: productId,
          stock: { $gte: qty },
        },
        {
          $inc: { stock: -qty },
        },
        { new: true }
      );

      if (!updatedProduct) {
        await rollbackInventory(decrementedSoFar);
        return {
          success: false,
          failedItem: item.name || String(productId),
          errorMessage: `Insufficient stock for product "${item.name || productId}"`,
        };
      }
    }

    decrementedSoFar.push(item);
  }

  return { success: true };
}

/**
 * Reverts decremented inventory if an order creation or checkout step fails.
 */
export async function rollbackInventory(items: InventoryItemToDecrement[]): Promise<void> {
  for (const item of items) {
    const qty = Math.max(1, item.quantity);
    const productId = item.product?._id || item.product;

    if (item.variantId) {
      const variantFilterVal = mongoose.Types.ObjectId.isValid(item.variantId)
        ? new mongoose.Types.ObjectId(item.variantId)
        : item.variantId;

      const restored = await Product.findOneAndUpdate(
        { _id: productId, 'variants._id': variantFilterVal },
        { $inc: { 'variants.$[v].stock': qty } },
        { new: true, arrayFilters: [{ 'v._id': variantFilterVal }] }
      );
      if (restored && Array.isArray(restored.variants) && restored.variants.length > 0) {
        const syncedTotal = restored.variants.reduce(
          (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
          0
        );
        await Product.updateOne({ _id: productId }, { $set: { stock: syncedTotal } });
      }
    } else {
      await Product.findByIdAndUpdate(productId, {
        $inc: { stock: qty },
      });
    }
  }
}
