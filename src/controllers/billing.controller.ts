import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import {
  Bill,
  BillDiscountType,
  BillItemType,
  BillPaymentMethod,
  IBill,
  IBillItem,
} from '../models/Bill.js';
import { Product } from '../models/Product.js';
import { SareePurchase } from '../models/SareePurchase.js';
import { StitchingOrder } from '../models/StitchingOrder.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { sendError, sendSuccess } from '../utils/apiResponse.js';

const round2 = (num: number): number => Math.round(num * 100) / 100;
const escapeRegex = (str: string): string => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const generateNextInvoiceNumber = async (isStitchingBill: boolean): Promise<string> => {
  const year = new Date().getFullYear();
  const prefix = isStitchingBill ? `NF-${year}-` : `NFP-${year}-`;

  const existingBills = await Bill.find({
    invoiceNumber: { $regex: `^${prefix}` },
  })
    .select('invoiceNumber')
    .lean();

  let maxSeq = 0;
  for (const b of existingBills) {
    if (!b.invoiceNumber) continue;
    const tail = b.invoiceNumber.replace(prefix, '');
    const parsed = parseInt(tail, 10);
    if (!Number.isNaN(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }

  const nextSeq = maxSeq + 1;

  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = `${prefix}${String(nextSeq + attempt).padStart(4, '0')}`;
    const exists = await Bill.exists({ invoiceNumber: candidate });
    if (!exists) return candidate;
  }

  return `${prefix}${Date.now().toString().slice(-6)}`;
};

const adjustVariantAndProductStock = async (
  productId: mongoose.Types.ObjectId | string,
  variantId: string | undefined,
  variantSku: string | undefined,
  delta: number
): Promise<void> => {
  const qty = Math.abs(delta);
  if (!qty) return;

  const isDecrement = delta < 0;
  const hasValidVariantId = Boolean(variantId && mongoose.Types.ObjectId.isValid(variantId));
  const variantObjectId = hasValidVariantId ? new mongoose.Types.ObjectId(variantId) : null;
  const cleanSku = typeof variantSku === 'string' ? variantSku.trim() : '';

  let variantUpdated = false;

  if (variantObjectId || cleanSku) {
    const matchers: Array<{ elem: Record<string, any>; arr: Record<string, any> }> = [];
    if (variantObjectId) {
      matchers.push({
        elem: { _id: variantObjectId },
        arr: { 'v._id': variantObjectId },
      });
    }
    if (cleanSku) {
      matchers.push({
        elem: { sku: cleanSku },
        arr: { 'v.sku': cleanSku },
      });
    }

    for (const matcher of matchers) {
      const elemQuery = isDecrement
        ? { ...matcher.elem, stock: { $gte: qty } }
        : matcher.elem;
      const arrFilter = isDecrement
        ? { ...matcher.arr, 'v.stock': { $gte: qty } }
        : matcher.arr;

      const res = await Product.updateOne(
        {
          _id: productId,
          variants: { $elemMatch: elemQuery },
        },
        { $inc: { 'variants.$[v].stock': delta } },
        { arrayFilters: [arrFilter] }
      );

      if (res.modifiedCount > 0) {
        variantUpdated = true;
        break;
      }
    }
  }

  // Keep top-level stock synced with variant stocks when product has variants,
  // or update top-level stock directly for single-SKU products.
  const prod = await Product.findById(productId).select('stock variants.stock').lean();
  if (!prod) return;

  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    const syncedTotal = prod.variants.reduce(
      (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
      0
    );
    await Product.updateOne({ _id: productId }, { $set: { stock: syncedTotal } });
  } else if (!variantUpdated) {
    if (isDecrement) {
      await Product.updateOne(
        { _id: productId, stock: { $gte: qty } },
        { $inc: { stock: -qty } }
      );
    } else {
      await Product.updateOne({ _id: productId }, { $inc: { stock: qty } });
    }
  }
};

const adjustResellerPurchaseStock = async (
  resellerPurchaseId: mongoose.Types.ObjectId | string,
  resellerItemIndex: number,
  deltaSold: number
): Promise<void> => {
  if (!resellerPurchaseId || Number.isNaN(resellerItemIndex) || resellerItemIndex < 0 || !deltaSold) {
    return;
  }
  const purchase = await SareePurchase.findById(resellerPurchaseId);
  if (!purchase || !Array.isArray(purchase.items) || !purchase.items[resellerItemIndex]) {
    return;
  }
  const item = purchase.items[resellerItemIndex];
  const currentSold = Math.max(0, Number(item.soldQuantity) || 0);
  item.soldQuantity = Math.min(item.quantity, Math.max(0, currentSold + deltaSold));
  purchase.markModified('items');
  await purchase.save();
};

export const createBill = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      sendError(res, 'Authentication required.', 401);
      return;
    }

    const {
      customerName,
      customerPhone,
      customerEmail,
      customerGstin,
      items,
      discountType,
      discountValue,
      taxRate,
      advancePaid,
      stitchingOrderId,
      stitchingOrderNumber,
      paymentMethod,
      amountReceived,
      paymentStatus,
      notes,
      additionalInformation,
      replaceInvoiceId,
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      sendError(res, 'Please add at least one item to generate a bill.', 400);
      return;
    }

    const rawProductIds = Array.from(
      new Set(
        items
          .map((raw) =>
            typeof raw?.productId === 'string' && mongoose.Types.ObjectId.isValid(raw.productId)
              ? raw.productId
              : null
          )
          .filter((id): id is string => Boolean(id))
      )
    );

    const productCostMap = new Map<string, number>();
    if (rawProductIds.length > 0) {
      const linkedProducts = await Product.find({ _id: { $in: rawProductIds } })
        .select('costPrice')
        .lean();
      for (const p of linkedProducts) {
        productCostMap.set(p._id.toString(), Number(p.costPrice) || 0);
      }
    }

    const normalizedItems: IBillItem[] = [];
    for (const raw of items) {
      const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
      const quantity = Number(raw?.quantity);
      const unitPrice = Number(raw?.unitPrice);
      const itemType: BillItemType =
        raw?.itemType === 'stitching' || raw?.itemType === 'custom'
          ? raw.itemType
          : 'product';

      if (!name || Number.isNaN(quantity) || quantity < 1 || Number.isNaN(unitPrice) || unitPrice < 0) {
        sendError(res, 'Each bill item must have a valid name, quantity >= 1, and unit price >= 0.', 400);
        return;
      }

      const lineTotal = round2(quantity * unitPrice);
      const validProductId =
        itemType === 'product' &&
        typeof raw?.productId === 'string' &&
        mongoose.Types.ObjectId.isValid(raw.productId)
          ? raw.productId
          : undefined;

      const validResellerPurchaseId =
        typeof raw?.resellerPurchaseId === 'string' &&
        mongoose.Types.ObjectId.isValid(raw.resellerPurchaseId)
          ? raw.resellerPurchaseId
          : undefined;
      const parsedResellerItemIndex =
        validResellerPurchaseId && raw?.resellerItemIndex !== undefined
          ? Math.floor(Number(raw.resellerItemIndex))
          : undefined;
      const validResellerItemIndex =
        parsedResellerItemIndex !== undefined &&
        !Number.isNaN(parsedResellerItemIndex) &&
        parsedResellerItemIndex >= 0
          ? parsedResellerItemIndex
          : undefined;

      const explicitCost = Number(raw?.costPrice);
      const snapshotCost =
        !Number.isNaN(explicitCost) && explicitCost >= 0 && raw?.costPrice !== undefined
          ? round2(explicitCost)
          : validProductId
          ? round2(productCostMap.get(validProductId) || 0)
          : 0;

      normalizedItems.push({
        itemType,
        productId: validProductId,
        resellerPurchaseId: validResellerPurchaseId,
        resellerItemIndex: validResellerItemIndex,
        sku: typeof raw?.sku === 'string' ? raw.sku.trim() : '',
        variantId: typeof raw?.variantId === 'string' ? raw.variantId.trim() : '',
        variantSku: typeof raw?.variantSku === 'string' ? raw.variantSku.trim() : '',
        variantLabel: typeof raw?.variantLabel === 'string' ? raw.variantLabel.trim() : '',
        name,
        quantity,
        unitPrice: round2(unitPrice),
        costPrice: snapshotCost,
        lineTotal,
      });
    }

    const subtotal = round2(
      normalizedItems.reduce((acc, item) => acc + item.lineTotal, 0)
    );

    const safeDiscountType: BillDiscountType =
      discountType === 'percent' ? 'percent' : 'flat';
    const rawDiscountVal = Math.max(0, Number(discountValue) || 0);
    const discountAmount =
      safeDiscountType === 'percent'
        ? round2((subtotal * Math.min(100, rawDiscountVal)) / 100)
        : round2(Math.min(subtotal, rawDiscountVal));

    const taxableAmount = round2(Math.max(0, subtotal - discountAmount));
    const safeTaxRate = Math.min(28, Math.max(0, Number(taxRate) || 0));
    const taxAmount = round2((taxableAmount * safeTaxRate) / 100);
    const totalBeforeAdvance = round2(taxableAmount + taxAmount);
    const safeAdvancePaid = round2(
      Math.min(totalBeforeAdvance, Math.max(0, Number(advancePaid) || 0))
    );
    const grandTotal = round2(Math.max(0, totalBeforeAdvance - safeAdvancePaid));

    const validStitchingOrderId =
      typeof stitchingOrderId === 'string' && mongoose.Types.ObjectId.isValid(stitchingOrderId)
        ? new mongoose.Types.ObjectId(stitchingOrderId)
        : undefined;
    const cleanStitchingOrderNumber =
      typeof stitchingOrderNumber === 'string' ? stitchingOrderNumber.trim() : '';

    const allowedPayments: BillPaymentMethod[] = ['Cash', 'UPI', 'Card', 'Split'];
    const safePaymentMethod: BillPaymentMethod = allowedPayments.includes(paymentMethod)
      ? paymentMethod
      : 'Cash';

    const safeStatus = paymentStatus === 'Pending' ? 'Pending' : 'Paid';

    const parsedReceived = Number(amountReceived);
    const safeAmountReceived =
      safeStatus === 'Pending'
        ? 0
        : safePaymentMethod === 'Cash' && !Number.isNaN(parsedReceived) && parsedReceived > 0
          ? round2(parsedReceived)
          : grandTotal;

    const changeDue =
      safeStatus === 'Pending'
        ? 0
        : safePaymentMethod === 'Cash'
          ? round2(Math.max(0, safeAmountReceived - grandTotal))
          : 0;

    // Reopen & edit an existing invoice (keeps the same invoice number)
    let existingBill: IBill | null = null;
    if (typeof replaceInvoiceId === 'string' && replaceInvoiceId.trim()) {
      if (req.user.role !== 'admin' && req.user.role !== 'manager') {
        sendError(res, 'Only admin or manager can edit an existing invoice.', 403);
        return;
      }
      if (!mongoose.Types.ObjectId.isValid(replaceInvoiceId)) {
        sendError(res, 'Invalid invoice selected for editing.', 400);
        return;
      }
      existingBill = await Bill.findById(replaceInvoiceId);
      if (!existingBill) {
        sendError(res, 'Invoice to edit was not found.', 404);
        return;
      }

      // Put back stock from the old items before applying the new items
      if (existingBill.paymentStatus !== 'Voided') {
        for (const it of existingBill.items) {
          if (it.itemType === 'product' && it.productId) {
            await adjustVariantAndProductStock(
              it.productId,
              it.variantId,
              it.variantSku,
              it.quantity
            );
          } else if (it.resellerPurchaseId && it.resellerItemIndex !== undefined) {
            await adjustResellerPurchaseStock(
              it.resellerPurchaseId,
              it.resellerItemIndex,
              -it.quantity
            );
          }
        }
      }
    }

    // Validate remaining reseller stock for any reseller-linked items in this bill
    const resellerDemand = new Map<
      string,
      { purchaseId: string; itemIndex: number; qty: number; name: string }
    >();
    for (const it of normalizedItems) {
      if (it.resellerPurchaseId && it.resellerItemIndex !== undefined) {
        const key = `${String(it.resellerPurchaseId)}::${it.resellerItemIndex}`;
        const prev = resellerDemand.get(key);
        resellerDemand.set(key, {
          purchaseId: String(it.resellerPurchaseId),
          itemIndex: it.resellerItemIndex,
          qty: (prev?.qty || 0) + it.quantity,
          name: it.name,
        });
      }
    }
    for (const reqItem of resellerDemand.values()) {
      const rec = await SareePurchase.findById(reqItem.purchaseId).select('items').lean();
      const targetItem = rec?.items?.[reqItem.itemIndex];
      if (!targetItem) continue;
      const available = Math.max(0, targetItem.quantity - (Number(targetItem.soldQuantity) || 0));
      if (reqItem.qty > available) {
        sendError(
          res,
          `Only ${available} piece(s) left in reseller stock for "${reqItem.name}".`,
          400
        );
        return;
      }
    }

    const billData = {
      customerName:
        typeof customerName === 'string' && customerName.trim()
          ? customerName.trim()
          : 'Walk-in Customer',
      customerPhone: typeof customerPhone === 'string' ? customerPhone.trim() : '',
      customerEmail:
        typeof customerEmail === 'string' ? customerEmail.trim().toLowerCase() : '',
      customerGstin:
        typeof customerGstin === 'string' ? customerGstin.trim().toUpperCase() : '',
      items: normalizedItems,
      subtotal,
      discountType: safeDiscountType,
      discountValue: rawDiscountVal,
      discountAmount,
      taxRate: safeTaxRate,
      taxAmount,
      advancePaid: safeAdvancePaid,
      grandTotal,
      stitchingOrderId: validStitchingOrderId || existingBill?.stitchingOrderId,
      stitchingOrderNumber: cleanStitchingOrderNumber || existingBill?.stitchingOrderNumber || '',
      paymentMethod: safePaymentMethod,
      amountReceived: safeAmountReceived,
      changeDue,
      paymentStatus: safeStatus,
      notes: typeof notes === 'string' ? notes.trim() : '',
      additionalInformation:
        typeof additionalInformation === 'string' ? additionalInformation.trim().slice(0, 1000) : '',
    };

    const isStitchingBill = Boolean(
      validStitchingOrderId ||
        cleanStitchingOrderNumber ||
        normalizedItems.some((it) => it.itemType === 'stitching')
    );

    let bill;
    if (existingBill) {
      bill = await Bill.findByIdAndUpdate(existingBill._id, { $set: billData }, { new: true });
    } else {
      const invoiceNumber = await generateNextInvoiceNumber(isStitchingBill);
      bill = await Bill.create({
        invoiceNumber,
        ...billData,
        cashier: req.user._id,
        cashierName:
          `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
        cashierRole: req.user.role,
      });
    }

    if (!bill) {
      sendError(res, 'Could not save invoice.', 500);
      return;
    }

    // Safely decrement stock on the exact selected variant (using $elemMatch + arrayFilters)
    // and sync top-level product stock, plus update Reseller purchase soldQuantity
    for (const it of normalizedItems) {
      if (it.itemType === 'product' && it.productId) {
        await adjustVariantAndProductStock(
          it.productId,
          it.variantId,
          it.variantSku,
          -it.quantity
        );
      } else if (it.resellerPurchaseId && it.resellerItemIndex !== undefined) {
        await adjustResellerPurchaseStock(
          it.resellerPurchaseId,
          it.resellerItemIndex,
          it.quantity
        );
      }
    }

    // Remove billed stitching order from Stitching & Dispatch
    if (validStitchingOrderId) {
      await StitchingOrder.findByIdAndDelete(validStitchingOrderId);
    } else if (cleanStitchingOrderNumber) {
      await StitchingOrder.findOneAndDelete({
        stitchingOrderNumber: cleanStitchingOrderNumber,
      });
    }

    sendSuccess(
      res,
      existingBill
        ? `Invoice ${bill.invoiceNumber} updated successfully`
        : `Invoice ${bill.invoiceNumber} generated successfully`,
      { invoice: bill },
      existingBill ? 200 : 201
    );
  } catch (error) {
    next(error);
  }
};

export const getBills = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const paymentMethod =
      typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const todayOnly = req.query.todayOnly === 'true';

    const query: Record<string, any> = {};

    if (search) {
      const safe = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { invoiceNumber: safe },
        { customerName: safe },
        { customerPhone: safe },
        { cashierName: safe },
      ];
    }

    if (paymentMethod && paymentMethod !== 'all') {
      query.paymentMethod = paymentMethod;
    }

    if (status && status !== 'all') {
      query.paymentStatus = status;
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    if (todayOnly) {
      query.createdAt = { $gte: startOfToday };
    }

    const [invoices, allNonVoidedBills] = await Promise.all([
      Bill.find(query).sort({ createdAt: -1 }).limit(200),
      Bill.find({ paymentStatus: { $ne: 'Voided' } }).select(
        'grandTotal paymentMethod createdAt'
      ),
    ]);

    let todayTotal = 0;
    let todayCount = 0;
    let cashTotal = 0;
    let upiCardTotal = 0;
    let allTimeTotal = 0;

    for (const b of allNonVoidedBills) {
      const total = b.grandTotal || 0;
      allTimeTotal += total;
      if (b.createdAt && new Date(b.createdAt) >= startOfToday) {
        todayTotal += total;
        todayCount += 1;
        if (b.paymentMethod === 'Cash') {
          cashTotal += total;
        } else {
          upiCardTotal += total;
        }
      }
    }

    sendSuccess(res, 'Billing invoices retrieved successfully', {
      invoices,
      summary: {
        todayTotal: round2(todayTotal),
        todayCount,
        cashTotal: round2(cashTotal),
        upiCardTotal: round2(upiCardTotal),
        allTimeTotal: round2(allTimeTotal),
        totalInvoices: allNonVoidedBills.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getBillById = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const invoice = await Bill.findById(id);
    if (!invoice) {
      sendError(res, 'Invoice not found.', 404);
      return;
    }
    sendSuccess(res, 'Invoice retrieved successfully', { invoice });
  } catch (error) {
    next(error);
  }
};

export const voidBill = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const invoice = await Bill.findById(id);
    if (!invoice) {
      sendError(res, 'Invoice not found.', 404);
      return;
    }

    if (invoice.paymentStatus === 'Voided') {
      sendError(res, 'Invoice is already voided.', 400);
      return;
    }

    invoice.paymentStatus = 'Voided';
    await invoice.save();

    // Restore stock for linked product items (exact variant + top-level sync) and reseller items
    for (const it of invoice.items) {
      if (it.itemType === 'product' && it.productId) {
        await adjustVariantAndProductStock(
          it.productId,
          it.variantId,
          it.variantSku,
          it.quantity
        );
      } else if (it.resellerPurchaseId && it.resellerItemIndex !== undefined) {
        await adjustResellerPurchaseStock(
          it.resellerPurchaseId,
          it.resellerItemIndex,
          -it.quantity
        );
      }
    }

    // Restore linked stitching order back to POS Dispatched queue
    if (invoice.stitchingOrderId) {
      const linkedOrder = await StitchingOrder.findById(invoice.stitchingOrderId);
      if (linkedOrder) {
        linkedOrder.posInvoiceId = undefined;
        linkedOrder.posInvoiceNumber = '';
        linkedOrder.posBilledAt = undefined;
        linkedOrder.balanceDue = round2(
          Math.max(0, (Number(linkedOrder.stitchingCharge) || 0) - (Number(linkedOrder.advancePaid) || 0))
        );
        await linkedOrder.save();
      }
    }

    sendSuccess(res, `Invoice ${invoice.invoiceNumber} has been voided`, { invoice });
  } catch (error) {
    next(error);
  }
};

export const markBillPaid = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const invoice = await Bill.findById(id);
    if (!invoice) {
      sendError(res, 'Invoice not found.', 404);
      return;
    }

    if (invoice.paymentStatus === 'Paid') {
      sendError(res, 'Invoice is already Paid.', 400);
      return;
    }

    const wasVoided = invoice.paymentStatus === 'Voided';
    const requestedMethod = req.body?.paymentMethod;
    const allowedPayments: BillPaymentMethod[] = ['Cash', 'UPI', 'Card', 'Split'];
    if (allowedPayments.includes(requestedMethod)) {
      invoice.paymentMethod = requestedMethod;
    }
    invoice.paymentStatus = 'Paid';
    if (!invoice.amountReceived || invoice.amountReceived <= 0) {
      invoice.amountReceived = invoice.grandTotal;
    }
    await invoice.save();

    if (wasVoided) {
      for (const it of invoice.items) {
        if (it.itemType === 'product' && it.productId) {
          await adjustVariantAndProductStock(
            it.productId,
            it.variantId,
            it.variantSku,
            -it.quantity
          );
        } else if (it.resellerPurchaseId && it.resellerItemIndex !== undefined) {
          await adjustResellerPurchaseStock(
            it.resellerPurchaseId,
            it.resellerItemIndex,
            it.quantity
          );
        }
      }
    }

    if (invoice.stitchingOrderId) {
      await StitchingOrder.findByIdAndDelete(invoice.stitchingOrderId);
    }

    sendSuccess(res, `Invoice ${invoice.invoiceNumber} marked as Paid`, { invoice });
  } catch (error) {
    next(error);
  }
};

export const deleteBill = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const invoice = await Bill.findById(id);
    if (!invoice) {
      sendError(res, 'Invoice not found.', 404);
      return;
    }

    if (invoice.paymentStatus !== 'Voided') {
      for (const it of invoice.items) {
        if (it.itemType === 'product' && it.productId) {
          await adjustVariantAndProductStock(
            it.productId,
            it.variantId,
            it.variantSku,
            it.quantity
          );
        } else if (it.resellerPurchaseId && it.resellerItemIndex !== undefined) {
          await adjustResellerPurchaseStock(
            it.resellerPurchaseId,
            it.resellerItemIndex,
            -it.quantity
          );
        }
      }
    }

    if (invoice.stitchingOrderId) {
      const linkedOrder = await StitchingOrder.findById(invoice.stitchingOrderId);
      if (linkedOrder) {
        linkedOrder.posInvoiceId = undefined;
        linkedOrder.posInvoiceNumber = '';
        linkedOrder.posBilledAt = undefined;
        linkedOrder.balanceDue = round2(
          Math.max(0, (Number(linkedOrder.stitchingCharge) || 0) - (Number(linkedOrder.advancePaid) || 0))
        );
        await linkedOrder.save();
      }
    }

    await Bill.findByIdAndDelete(id);
    sendSuccess(res, `Invoice ${invoice.invoiceNumber} permanently deleted`);
  } catch (error) {
    next(error);
  }
};
