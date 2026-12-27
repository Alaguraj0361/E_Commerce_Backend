import { Response, NextFunction } from 'express';
import {
  SareePurchase,
  SAREE_PURCHASE_TYPES,
  SAREE_PURCHASE_PAYMENT_METHODS,
  SAREE_PURCHASE_PAYMENT_STATUSES,
  ISareePurchaseItem,
  SareePurchaseType,
  SareePurchasePaymentMethod,
  SareePurchasePaymentStatus,
} from '../models/SareePurchase.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { sendError, sendSuccess } from '../utils/apiResponse.js';

const round2 = (num: number): number => Math.round(num * 100) / 100;
const escapeRegex = (str: string): string => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getTodayDateString = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

interface NormalizedPurchasePayload {
  purchaseDate: string;
  purchaseType: SareePurchaseType;
  dealerName: string;
  dealerPhone: string;
  dealerLocation: string;
  billNumber: string;
  items: ISareePurchaseItem[];
  totalQuantity: number;
  subtotal: number;
  transportCharge: number;
  gstAmount: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: SareePurchasePaymentMethod;
  paymentStatus: SareePurchasePaymentStatus;
  amountPaid: number;
  balanceDue: number;
  notes: string;
}

const normalizeAndComputePurchase = (
  body: Record<string, any>,
  existingItems?: ISareePurchaseItem[]
): { data?: NormalizedPurchasePayload; error?: string } => {
  const dealerName = typeof body.dealerName === 'string' ? body.dealerName.trim() : '';
  if (!dealerName) {
    return { error: 'Dealer name is required.' };
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return { error: 'Please add at least one saree item.' };
  }

  const normalizedItems: ISareePurchaseItem[] = [];
  for (let idx = 0; idx < body.items.length; idx++) {
    const raw = body.items[idx];
    const sareeName = typeof raw?.sareeName === 'string' ? raw.sareeName.trim() : '';
    const unitPrice = round2(Number(raw?.unitPrice));
    const quantity = Math.floor(Number(raw?.quantity));

    if (!sareeName || Number.isNaN(unitPrice) || unitPrice < 0 || Number.isNaN(quantity) || quantity < 1) {
      return {
        error: 'Each saree item must have a valid saree name, price >= 0, and quantity >= 1.',
      };
    }

    const explicitSold = raw?.soldQuantity !== undefined ? Math.floor(Number(raw.soldQuantity)) : NaN;
    const prevSold = existingItems?.[idx]?.soldQuantity ?? 0;
    const rawSold = !Number.isNaN(explicitSold) ? explicitSold : prevSold;
    const soldQuantity = Math.min(quantity, Math.max(0, rawSold));

    normalizedItems.push({
      sareeName,
      unitPrice,
      quantity,
      soldQuantity,
      lineTotal: round2(unitPrice * quantity),
    });
  }

  const totalQuantity = normalizedItems.reduce((acc, it) => acc + it.quantity, 0);
  const subtotal = round2(normalizedItems.reduce((acc, it) => acc + it.lineTotal, 0));
  const transportCharge = round2(Math.max(0, Number(body.transportCharge) || 0));
  const gstAmount = round2(Math.max(0, Number(body.gstAmount) || 0));
  const discountAmount = round2(Math.max(0, Number(body.discountAmount) || 0));

  const totalAmount = round2(
    Math.max(0, subtotal + transportCharge + gstAmount - discountAmount)
  );

  const safePurchaseType: SareePurchaseType = SAREE_PURCHASE_TYPES.includes(body.purchaseType)
    ? body.purchaseType
    : 'Wholesale';

  const safePaymentMethod: SareePurchasePaymentMethod =
    SAREE_PURCHASE_PAYMENT_METHODS.includes(body.paymentMethod)
      ? body.paymentMethod
      : 'Cash';

  const requestedStatus: SareePurchasePaymentStatus =
    SAREE_PURCHASE_PAYMENT_STATUSES.includes(body.paymentStatus)
      ? body.paymentStatus
      : 'Paid';

  let amountPaid = totalAmount;
  if (requestedStatus === 'Pending') {
    amountPaid = 0;
  } else if (requestedStatus === 'Partial') {
    const parsedPaid = round2(Math.max(0, Number(body.amountPaid) || 0));
    amountPaid = Math.min(totalAmount, parsedPaid);
  }

  const balanceDue = round2(Math.max(0, totalAmount - amountPaid));
  const paymentStatus: SareePurchasePaymentStatus =
    balanceDue === 0 ? 'Paid' : amountPaid > 0 ? 'Partial' : 'Pending';

  const purchaseDate =
    typeof body.purchaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.purchaseDate.trim())
      ? body.purchaseDate.trim()
      : getTodayDateString();

  return {
    data: {
      purchaseDate,
      purchaseType: safePurchaseType,
      dealerName,
      dealerPhone: typeof body.dealerPhone === 'string' ? body.dealerPhone.trim() : '',
      dealerLocation: typeof body.dealerLocation === 'string' ? body.dealerLocation.trim() : '',
      billNumber: typeof body.billNumber === 'string' ? body.billNumber.trim() : '',
      items: normalizedItems,
      totalQuantity,
      subtotal,
      transportCharge,
      gstAmount,
      discountAmount,
      totalAmount,
      paymentMethod: safePaymentMethod,
      paymentStatus,
      amountPaid,
      balanceDue,
      notes: typeof body.notes === 'string' ? body.notes.trim() : '',
    },
  };
};

export const getSareePurchases = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const paymentStatus =
      typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus.trim() : '';
    const paymentMethod =
      typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod.trim() : '';
    const purchaseType =
      typeof req.query.purchaseType === 'string' ? req.query.purchaseType.trim() : '';
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';

    const query: Record<string, any> = {};

    if (search) {
      const safe = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { dealerName: safe },
        { dealerPhone: safe },
        { dealerLocation: safe },
        { billNumber: safe },
        { 'items.sareeName': safe },
        { notes: safe },
      ];
    }

    if (
      paymentStatus &&
      paymentStatus !== 'all' &&
      SAREE_PURCHASE_PAYMENT_STATUSES.includes(paymentStatus as SareePurchasePaymentStatus)
    ) {
      query.paymentStatus = paymentStatus;
    }

    if (
      paymentMethod &&
      paymentMethod !== 'all' &&
      SAREE_PURCHASE_PAYMENT_METHODS.includes(paymentMethod as SareePurchasePaymentMethod)
    ) {
      query.paymentMethod = paymentMethod;
    }

    if (
      purchaseType &&
      purchaseType !== 'all' &&
      SAREE_PURCHASE_TYPES.includes(purchaseType as SareePurchaseType)
    ) {
      query.purchaseType = purchaseType;
    }

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      query.purchaseDate = { $regex: `^${month}` };
    }

    const [purchases, allPurchases] = await Promise.all([
      SareePurchase.find(query).sort({ purchaseDate: -1, createdAt: -1 }).limit(300),
      SareePurchase.find().select('totalAmount totalQuantity balanceDue purchaseDate'),
    ]);

    const todayStr = getTodayDateString();
    const targetMonth = /^\d{4}-\d{2}$/.test(month) ? month : todayStr.slice(0, 7);

    let thisMonthTotal = 0;
    let allTimeTotal = 0;
    let totalSareesCount = 0;
    let totalBalanceDue = 0;

    for (const p of allPurchases) {
      allTimeTotal += p.totalAmount || 0;
      totalSareesCount += p.totalQuantity || 0;
      totalBalanceDue += p.balanceDue || 0;
      if (p.purchaseDate && p.purchaseDate.startsWith(targetMonth)) {
        thisMonthTotal += p.totalAmount || 0;
      }
    }

    sendSuccess(res, 'Saree purchase expenses retrieved successfully', {
      purchases,
      summary: {
        thisMonthTotal: round2(thisMonthTotal),
        allTimeTotal: round2(allTimeTotal),
        totalSareesCount,
        totalBalanceDue: round2(totalBalanceDue),
        totalBillsCount: allPurchases.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createSareePurchase = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      sendError(res, 'Authentication required.', 401);
      return;
    }

    const { data, error } = normalizeAndComputePurchase(req.body);
    if (error || !data) {
      sendError(res, error || 'Invalid saree purchase data.', 400);
      return;
    }

    const purchase = await SareePurchase.create({
      ...data,
      recordedBy: req.user._id,
      recordedByName:
        `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
      recordedByRole: req.user.role,
    });

    sendSuccess(
      res,
      `Saree purchase from "${purchase.dealerName}" recorded successfully`,
      { purchase },
      201
    );
  } catch (error) {
    next(error);
  }
};

export const updateSareePurchase = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await SareePurchase.findById(id);

    if (!existing) {
      sendError(res, 'Saree purchase record not found.', 404);
      return;
    }

    const { data, error } = normalizeAndComputePurchase(req.body, existing.items);
    if (error || !data) {
      sendError(res, error || 'Invalid saree purchase data.', 400);
      return;
    }

    Object.assign(existing, data);
    await existing.save();

    sendSuccess(res, 'Saree purchase updated successfully', { purchase: existing });
  } catch (error) {
    next(error);
  }
};

export const updateSareePurchaseStock = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await SareePurchase.findById(id);

    if (!existing) {
      sendError(res, 'Saree purchase record not found.', 404);
      return;
    }

    const updates = Array.isArray(req.body?.items) ? req.body.items : [];
    if (updates.length === 0) {
      sendError(res, 'Please provide at least one item stock update.', 400);
      return;
    }

    let quantitiesChanged = false;

    for (const upd of updates) {
      const idx = Math.floor(Number(upd?.index));
      if (Number.isNaN(idx) || idx < 0 || idx >= existing.items.length) {
        continue;
      }

      const item = existing.items[idx];
      let nextQty = item.quantity;
      if (upd?.quantity !== undefined) {
        const parsedQty = Math.floor(Number(upd.quantity));
        if (!Number.isNaN(parsedQty) && parsedQty >= 1 && parsedQty !== item.quantity) {
          nextQty = parsedQty;
          item.quantity = nextQty;
          item.lineTotal = round2(item.unitPrice * nextQty);
          quantitiesChanged = true;
        }
      }

      if (upd?.remainingStock !== undefined) {
        const parsedRemaining = Math.floor(Number(upd.remainingStock));
        if (!Number.isNaN(parsedRemaining) && parsedRemaining >= 0) {
          if (parsedRemaining > nextQty) {
            nextQty = parsedRemaining;
            item.quantity = nextQty;
            item.lineTotal = round2(item.unitPrice * nextQty);
            quantitiesChanged = true;
          }
          item.soldQuantity = Math.max(0, nextQty - parsedRemaining);
        }
      } else if (upd?.soldQuantity !== undefined) {
        const parsedSold = Math.floor(Number(upd.soldQuantity));
        if (!Number.isNaN(parsedSold) && parsedSold >= 0) {
          item.soldQuantity = Math.min(nextQty, parsedSold);
        }
      } else {
        item.soldQuantity = Math.min(nextQty, Math.max(0, item.soldQuantity || 0));
      }
    }

    if (quantitiesChanged) {
      existing.totalQuantity = existing.items.reduce((acc, it) => acc + it.quantity, 0);
      existing.subtotal = round2(existing.items.reduce((acc, it) => acc + it.lineTotal, 0));
      existing.totalAmount = round2(
        Math.max(
          0,
          existing.subtotal +
            existing.transportCharge +
            existing.gstAmount -
            existing.discountAmount
        )
      );
      existing.amountPaid = Math.min(existing.totalAmount, existing.amountPaid);
      existing.balanceDue = round2(Math.max(0, existing.totalAmount - existing.amountPaid));
      existing.paymentStatus =
        existing.balanceDue === 0
          ? 'Paid'
          : existing.amountPaid > 0
            ? 'Partial'
            : 'Pending';
    }

    existing.markModified('items');
    await existing.save();

    sendSuccess(res, 'Reseller stock updated successfully', { purchase: existing });
  } catch (error) {
    next(error);
  }
};

export const deleteSareePurchase = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await SareePurchase.findByIdAndDelete(id);

    if (!deleted) {
      sendError(res, 'Saree purchase record not found.', 404);
      return;
    }

    sendSuccess(res, `Saree purchase from "${deleted.dealerName}" deleted successfully`);
  } catch (error) {
    next(error);
  }
};
