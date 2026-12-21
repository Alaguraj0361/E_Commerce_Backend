import { Response, NextFunction } from 'express';
import {
  TailorCost,
  TAILOR_COST_WORKER_TYPES,
  TAILOR_COST_PAYMENT_METHODS,
  TAILOR_COST_PAYMENT_STATUSES,
  ITailorCostItem,
  TailorCostWorkerType,
  TailorCostPaymentMethod,
  TailorCostPaymentStatus,
} from '../models/TailorCost.js';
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

interface NormalizedTailorCostPayload {
  entryDate: string;
  workerType: TailorCostWorkerType;
  workerName: string;
  workerPhone: string;
  stitchingOrderNumber: string;
  customerName: string;
  items: ITailorCostItem[];
  totalPieces: number;
  totalAmount: number;
  paymentMethod: TailorCostPaymentMethod;
  paymentStatus: TailorCostPaymentStatus;
  amountPaid: number;
  balanceDue: number;
  notes: string;
}

const normalizeAndComputeTailorCost = (
  body: Record<string, any>
): { data?: NormalizedTailorCostPayload; error?: string } => {
  const workerName = typeof body.workerName === 'string' ? body.workerName.trim() : '';
  if (!workerName) {
    return { error: 'Tailor or Aari designer name is required.' };
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return { error: 'Please add at least one blouse / work charge row.' };
  }

  const normalizedItems: ITailorCostItem[] = [];
  for (const raw of body.items) {
    const itemName = typeof raw?.itemName === 'string' ? raw.itemName.trim() : '';
    const quantity = Math.max(1, Math.floor(Number(raw?.quantity) || 1));
    const rate = round2(Number(raw?.rate));

    if (!itemName || Number.isNaN(rate) || rate < 0) {
      return {
        error: 'Each row must have a valid blouse/work name and rate >= 0.',
      };
    }

    normalizedItems.push({
      itemName,
      workDescription: typeof raw?.workDescription === 'string' ? raw.workDescription.trim() : '',
      customerRef: typeof raw?.customerRef === 'string' ? raw.customerRef.trim() : '',
      stitchingOrderNumber:
        typeof raw?.stitchingOrderNumber === 'string' ? raw.stitchingOrderNumber.trim() : '',
      quantity,
      rate,
      lineTotal: round2(quantity * rate),
    });
  }

  const totalPieces = normalizedItems.reduce((acc, it) => acc + it.quantity, 0);
  const totalAmount = round2(normalizedItems.reduce((acc, it) => acc + it.lineTotal, 0));

  const safeWorkerType: TailorCostWorkerType = TAILOR_COST_WORKER_TYPES.includes(body.workerType)
    ? body.workerType
    : 'Blouse Tailor';

  const safePaymentMethod: TailorCostPaymentMethod = TAILOR_COST_PAYMENT_METHODS.includes(
    body.paymentMethod
  )
    ? body.paymentMethod
    : 'Cash';

  let safePaymentStatus: TailorCostPaymentStatus = TAILOR_COST_PAYMENT_STATUSES.includes(
    body.paymentStatus
  )
    ? body.paymentStatus
    : 'Paid';

  let amountPaid = 0;
  if (safePaymentStatus === 'Paid') {
    amountPaid = totalAmount;
  } else if (safePaymentStatus === 'Pending') {
    amountPaid = 0;
  } else {
    const parsedPaid = Number(body.amountPaid);
    amountPaid = Number.isNaN(parsedPaid)
      ? 0
      : round2(Math.min(totalAmount, Math.max(0, parsedPaid)));
    if (amountPaid <= 0) safePaymentStatus = 'Pending';
    else if (amountPaid >= totalAmount) safePaymentStatus = 'Paid';
  }

  const balanceDue = round2(Math.max(0, totalAmount - amountPaid));
  const entryDate =
    typeof body.entryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.entryDate.trim())
      ? body.entryDate.trim()
      : getTodayDateString();

  return {
    data: {
      entryDate,
      workerType: safeWorkerType,
      workerName,
      workerPhone: typeof body.workerPhone === 'string' ? body.workerPhone.trim() : '',
      stitchingOrderNumber:
        typeof body.stitchingOrderNumber === 'string' ? body.stitchingOrderNumber.trim() : '',
      customerName: typeof body.customerName === 'string' ? body.customerName.trim() : '',
      items: normalizedItems,
      totalPieces,
      totalAmount,
      paymentMethod: safePaymentMethod,
      paymentStatus: safePaymentStatus,
      amountPaid,
      balanceDue,
      notes: typeof body.notes === 'string' ? body.notes.trim() : '',
    },
  };
};

export const getTailorCosts = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const workerType = typeof req.query.workerType === 'string' ? req.query.workerType.trim() : '';
    const paymentStatus =
      typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus.trim() : '';
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';

    const query: Record<string, any> = {};

    if (search) {
      const safe = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { workerName: safe },
        { customerName: safe },
        { stitchingOrderNumber: safe },
        { notes: safe },
        { 'items.itemName': safe },
        { 'items.workDescription': safe },
      ];
    }

    if (
      workerType &&
      workerType !== 'all' &&
      TAILOR_COST_WORKER_TYPES.includes(workerType as TailorCostWorkerType)
    ) {
      query.workerType = workerType;
    }

    if (
      paymentStatus &&
      paymentStatus !== 'all' &&
      TAILOR_COST_PAYMENT_STATUSES.includes(paymentStatus as TailorCostPaymentStatus)
    ) {
      query.paymentStatus = paymentStatus;
    }

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      query.entryDate = { $regex: `^${month}` };
    }

    const [records, allRecords] = await Promise.all([
      TailorCost.find(query).sort({ entryDate: -1, createdAt: -1 }).limit(300),
      TailorCost.find().select('entryDate workerType totalAmount balanceDue totalPieces'),
    ]);

    const todayStr = getTodayDateString();
    const targetMonth = /^\d{4}-\d{2}$/.test(month) ? month : todayStr.slice(0, 7);

    let thisMonthTotal = 0;
    let allTimeTotal = 0;
    let blouseTailorTotal = 0;
    let aariDesignerTotal = 0;
    let sareePrePleatingTotal = 0;
    let ownTailorTotal = 0;
    let totalBalanceDue = 0;
    let totalPieces = 0;

    for (const rec of allRecords) {
      const amt = Number(rec.totalAmount) || 0;
      const due = Number(rec.balanceDue) || 0;
      const pcs = Number(rec.totalPieces) || 0;

      allTimeTotal += amt;
      totalBalanceDue += due;
      totalPieces += pcs;

      if (rec.entryDate && rec.entryDate.startsWith(targetMonth)) {
        thisMonthTotal += amt;
      }

      if (rec.workerType === 'Blouse Tailor') blouseTailorTotal += amt;
      else if (rec.workerType === 'Aari Designer') aariDesignerTotal += amt;
      else if (rec.workerType === 'Saree Pre-Pleating') sareePrePleatingTotal += amt;
      else if (rec.workerType === 'Own Tailor') ownTailorTotal += amt;
    }

    sendSuccess(res, 'Tailor & Aari work costs retrieved successfully', {
      records,
      summary: {
        thisMonthTotal: round2(thisMonthTotal),
        allTimeTotal: round2(allTimeTotal),
        blouseTailorTotal: round2(blouseTailorTotal),
        aariDesignerTotal: round2(aariDesignerTotal),
        sareePrePleatingTotal: round2(sareePrePleatingTotal),
        ownTailorTotal: round2(ownTailorTotal),
        totalBalanceDue: round2(totalBalanceDue),
        totalPieces,
        totalCount: allRecords.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createTailorCost = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      sendError(res, 'Authentication required.', 401);
      return;
    }

    const { data, error } = normalizeAndComputeTailorCost(req.body || {});
    if (error || !data) {
      sendError(res, error || 'Invalid tailor cost details.', 400);
      return;
    }

    const record = await TailorCost.create({
      ...data,
      recordedBy: req.user._id,
      recordedByName:
        `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
      recordedByRole: req.user.role,
    });

    sendSuccess(res, 'Tailor / Aari cost entry saved successfully', { record }, 201);
  } catch (error) {
    next(error);
  }
};

export const updateTailorCost = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await TailorCost.findById(id);
    if (!existing) {
      sendError(res, 'Tailor cost record not found.', 404);
      return;
    }

    const merged = {
      entryDate: req.body.entryDate ?? existing.entryDate,
      workerType: req.body.workerType ?? existing.workerType,
      workerName: req.body.workerName ?? existing.workerName,
      workerPhone: req.body.workerPhone ?? existing.workerPhone,
      stitchingOrderNumber: req.body.stitchingOrderNumber ?? existing.stitchingOrderNumber,
      customerName: req.body.customerName ?? existing.customerName,
      items: req.body.items ?? existing.items,
      paymentMethod: req.body.paymentMethod ?? existing.paymentMethod,
      paymentStatus: req.body.paymentStatus ?? existing.paymentStatus,
      amountPaid: req.body.amountPaid ?? existing.amountPaid,
      notes: req.body.notes ?? existing.notes,
    };

    const { data, error } = normalizeAndComputeTailorCost(merged);
    if (error || !data) {
      sendError(res, error || 'Invalid tailor cost update.', 400);
      return;
    }

    const updated = await TailorCost.findByIdAndUpdate(id, { $set: data }, { new: true });
    sendSuccess(res, 'Tailor / Aari cost entry updated successfully', { record: updated });
  } catch (error) {
    next(error);
  }
};

export const deleteTailorCost = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await TailorCost.findByIdAndDelete(id);
    if (!deleted) {
      sendError(res, 'Tailor cost record not found.', 404);
      return;
    }
    sendSuccess(res, 'Tailor / Aari cost entry deleted successfully');
  } catch (error) {
    next(error);
  }
};
