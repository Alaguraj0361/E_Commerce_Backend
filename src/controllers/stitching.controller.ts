import { Request, Response, NextFunction } from 'express';
import { StitchingCategory } from '../models/StitchingCategory.js';
import { StitchingMeasurement } from '../models/StitchingMeasurement.js';
import { StitchingOrder } from '../models/StitchingOrder.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { sendEmail } from '../config/mail.js';
import { ENV } from '../config/env.js';
import { escapeRegex } from '../middleware/sanitize.js';

const escapeHtml = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeHeader = (val: unknown): string =>
  String(val ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 140);

const getMaxNumericSuffix = (codes: Array<string | undefined>, prefix: string, base: number): number => {
  let maxSeq = base;
  const regex = new RegExp(`^${prefix}(\\d+)$`);
  for (const code of codes) {
    if (!code) continue;
    const match = code.match(regex);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return maxSeq;
};

const generateNextMeasurementCode = async (): Promise<string> => {
  const existing = await StitchingMeasurement.find({
    measurementCode: { $regex: /^MEAS-\d+$/ },
  })
    .select('measurementCode')
    .lean();
  const maxSeq = getMaxNumericSuffix(
    existing.map((m) => m.measurementCode),
    'MEAS-',
    1000
  );
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = `MEAS-${maxSeq + 1 + attempt}`;
    const taken = await StitchingMeasurement.exists({ measurementCode: candidate });
    if (!taken) return candidate;
  }
  return `MEAS-${Date.now().toString().slice(-6)}`;
};

const generateNextStitchingOrderNumber = async (): Promise<string> => {
  const existing = await StitchingOrder.find({
    stitchingOrderNumber: { $regex: /^STITCH-\d+$/ },
  })
    .select('stitchingOrderNumber')
    .lean();
  const maxSeq = getMaxNumericSuffix(
    existing.map((o) => o.stitchingOrderNumber),
    'STITCH-',
    2000
  );
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = `STITCH-${maxSeq + 1 + attempt}`;
    const taken = await StitchingOrder.exists({ stitchingOrderNumber: candidate });
    if (!taken) return candidate;
  }
  return `STITCH-${Date.now().toString().slice(-6)}`;
};

// =========================================================================
// 1. CATEGORY CONTROLLERS
// =========================================================================
export const getStitchingCategories = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const categories = await StitchingCategory.find().sort({ createdAt: -1 });
    sendSuccess(res, 'Stitching categories fetched successfully', categories);
  } catch (error) {
    next(error);
  }
};

export const createStitchingCategory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, slug, description, basePrice, estimatedTurnaroundDays, fields, isActive } = req.body;
    if (!name || !slug) {
      sendError(res, 'Name and slug are required', 400);
      return;
    }
    const created = await StitchingCategory.create({
      name,
      slug,
      description,
      basePrice,
      estimatedTurnaroundDays,
      fields,
      isActive: isActive !== undefined ? isActive : true,
    });
    sendSuccess(res, 'Category created successfully', created, 201);
  } catch (error) {
    next(error);
  }
};

export const updateStitchingCategory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const allowedFields = [
      'name',
      'slug',
      'description',
      'image',
      'basePrice',
      'estimatedDays',
      'measurementFields',
      'isActive',
      'displayOrder',
    ] as const;
    const sanitized: Record<string, any> = {};
    for (const f of allowedFields) {
      if (req.body[f] !== undefined) sanitized[f] = req.body[f];
    }
    const updated = await StitchingCategory.findByIdAndUpdate(
      id,
      { $set: sanitized },
      { new: true, runValidators: true }
    );
    if (!updated) {
      sendError(res, 'Category not found', 404);
      return;
    }
    sendSuccess(res, 'Category updated successfully', updated);
  } catch (error) {
    next(error);
  }
};

export const deleteStitchingCategory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await StitchingCategory.findByIdAndDelete(id);
    if (!deleted) {
      sendError(res, 'Category not found', 404);
      return;
    }
    sendSuccess(res, 'Category deleted successfully', deleted);
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 2. MEASUREMENT CONTROLLERS
// =========================================================================
export const getStitchingMeasurements = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { search, category, date } = req.query;
    const query: any = {};

    if (category) {
      query.categorySlug = category;
    }
    if (date) {
      query.date = date;
    }
    if (search) {
      const q = escapeRegex(String(search).trim());
      query.$or = [
        { customerName: { $regex: q, $options: 'i' } },
        { customerPhone: { $regex: q, $options: 'i' } },
        { measurementCode: { $regex: q, $options: 'i' } },
      ];
    }

    const measurements = await StitchingMeasurement.find(query).sort({ createdAt: -1 });
    sendSuccess(res, 'Customer measurements fetched successfully', measurements);
  } catch (error) {
    next(error);
  }
};

export const createStitchingMeasurement = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      date,
      customerName,
      customerPhone,
      customerEmail,
      customerCity,
      categorySlug,
      categoryName,
      measurements,
      specialInstructions,
      fitPreference,
      unit,
    } = req.body;

    if (!customerName || !customerPhone || !categorySlug) {
      sendError(res, 'Customer name, phone, and category are required', 400);
      return;
    }

    const measurementCode = await generateNextMeasurementCode();

    const created = await StitchingMeasurement.create({
      measurementCode,
      date: date || new Date().toISOString().split('T')[0],
      customerName,
      customerPhone,
      customerEmail,
      customerCity,
      categorySlug,
      categoryName,
      measurements: measurements || {},
      specialInstructions,
      fitPreference,
      unit: unit || 'inches',
    });

    sendSuccess(res, 'Measurement recorded successfully', created, 201);
  } catch (error) {
    next(error);
  }
};

export const updateStitchingMeasurement = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const updated = await StitchingMeasurement.findByIdAndUpdate(id, req.body, { new: true });
    if (!updated) {
      sendError(res, 'Measurement record not found', 404);
      return;
    }
    sendSuccess(res, 'Measurement updated successfully', updated);
  } catch (error) {
    next(error);
  }
};

export const deleteStitchingMeasurement = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await StitchingMeasurement.findByIdAndDelete(id);
    if (!deleted) {
      sendError(res, 'Measurement record not found', 404);
      return;
    }
    sendSuccess(res, 'Measurement record deleted successfully', deleted);
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 3. DISPATCH ORDER CONTROLLERS
// =========================================================================
export const getStitchingOrders = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { search, status, category, priority } = req.query;
    const query: any = {};
    const unbilledFilter = {
      $or: [
        { posInvoiceNumber: { $exists: false } },
        { posInvoiceNumber: '' },
        { posInvoiceNumber: null },
      ],
    };

    if (status && status !== 'all') {
      query.status = status;
    }
    if (category) {
      query.categorySlug = category;
    }
    if (priority && priority !== 'all') {
      query.priority = priority;
    }
    if (search) {
      const q = escapeRegex(String(search).trim());
      query.$and = [
        unbilledFilter,
        {
          $or: [
            { customerName: { $regex: q, $options: 'i' } },
            { customerPhone: { $regex: q, $options: 'i' } },
            { stitchingOrderNumber: { $regex: q, $options: 'i' } },
            { trackingNumber: { $regex: q, $options: 'i' } },
          ],
        },
      ];
    } else {
      query.$or = unbilledFilter.$or;
    }

    const orders = await StitchingOrder.find(query).sort({ createdAt: -1 });
    sendSuccess(res, 'Stitching dispatch orders fetched successfully', orders);
  } catch (error) {
    next(error);
  }
};

const round2 = (num: number): number => Math.round(num * 100) / 100;

const normalizeGarments = (rawGarments: any): Array<{
  categorySlug: string;
  categoryName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}> => {
  if (!Array.isArray(rawGarments)) return [];
  return rawGarments
    .map((g) => {
      const slug = typeof g?.categorySlug === 'string' ? g.categorySlug.trim() : '';
      const name = typeof g?.categoryName === 'string' ? g.categoryName.trim() : slug;
      const quantity = Math.max(1, Math.round(Number(g?.quantity) || 1));
      const unitPrice = Math.max(0, Number(g?.unitPrice) || 0);
      const lineTotal = round2(quantity * unitPrice);
      return {
        categorySlug: slug,
        categoryName: name || slug,
        quantity,
        unitPrice: round2(unitPrice),
        lineTotal,
      };
    })
    .filter((g) => Boolean(g.categorySlug));
};

const normalizeReferenceImages = (raw: any): string[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((url) => url.trim())
    .filter(Boolean)
    .slice(0, 6);
};

export const createStitchingOrder = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      date,
      customerName,
      customerPhone,
      customerAddress,
      categorySlug,
      categoryName,
      garments,
      measurementId,
      measurementCode,
      measurementSummary,
      estimatedDispatchDate,
      additionalInformation,
      liningType,
      fabricProvidedBy,
      assignedTailor,
      priority,
      status,
      stitchingCharge,
      advancePaid,
      deliveryMode,
      splitFromOrderNumber,
      splitToOrderNumber,
      courierPartner,
      trackingNumber,
      referenceImages,
      notes,
    } = req.body;

    if (!customerName || !estimatedDispatchDate) {
      sendError(res, 'Customer name and estimated dispatch date are required', 400);
      return;
    }

    const normalizedGarments = normalizeGarments(garments);
    const derivedSlug =
      normalizedGarments.length > 0
        ? normalizedGarments[0].categorySlug
        : typeof categorySlug === 'string'
        ? categorySlug.trim()
        : '';
    const derivedName =
      normalizedGarments.length > 0
        ? normalizedGarments
            .map((g) => (g.quantity > 1 ? `${g.categoryName} ×${g.quantity}` : g.categoryName))
            .join(', ')
        : typeof categoryName === 'string' && categoryName.trim()
        ? categoryName.trim()
        : derivedSlug;

    if (!derivedSlug) {
      sendError(res, 'At least one garment category is required', 400);
      return;
    }

    const stitchingOrderNumber = await generateNextStitchingOrderNumber();
    const charge =
      normalizedGarments.length > 0
        ? round2(normalizedGarments.reduce((sum, g) => sum + g.lineTotal, 0))
        : Math.max(0, Number(stitchingCharge) || 0);
    const advance = Math.max(0, Number(advancePaid) || 0);
    const balanceDue = round2(Math.max(0, charge - advance));
    const safeStatus = status || 'Order Confirmed';
    const safeDeliveryMode: 'Pickup' | 'Delivery' =
      deliveryMode === 'Delivery' ? 'Delivery' : 'Pickup';

    const created = await StitchingOrder.create({
      stitchingOrderNumber,
      date: date || new Date().toISOString().split('T')[0],
      customerName,
      customerPhone: typeof customerPhone === 'string' ? customerPhone.trim() : '',
      customerAddress,
      categorySlug: derivedSlug,
      categoryName: derivedName,
      garments: normalizedGarments,
      measurementId,
      measurementCode,
      measurementSummary,
      estimatedDispatchDate,
      actualDispatchDate:
        safeStatus === 'Dispatched' ? new Date().toISOString().split('T')[0] : undefined,
      additionalInformation,
      liningType,
      fabricProvidedBy,
      assignedTailor,
      priority: priority || 'Normal',
      status: safeStatus,
      stitchingCharge: charge,
      advancePaid: advance,
      balanceDue,
      deliveryMode: safeDeliveryMode,
      splitFromOrderNumber:
        typeof splitFromOrderNumber === 'string' ? splitFromOrderNumber.trim() : '',
      splitToOrderNumber: typeof splitToOrderNumber === 'string' ? splitToOrderNumber.trim() : '',
      courierPartner: safeDeliveryMode === 'Delivery' ? courierPartner || '' : '',
      trackingNumber: safeDeliveryMode === 'Delivery' ? trackingNumber || '' : '',
      referenceImages: normalizeReferenceImages(referenceImages),
      notes,
    });

    sendSuccess(res, 'Stitching order created successfully', created, 201);
  } catch (error) {
    next(error);
  }
};

export const updateStitchingOrder = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await StitchingOrder.findById(id);
    if (!existing) {
      sendError(res, 'Stitching order not found', 404);
      return;
    }

    const updates: Record<string, any> = { ...req.body };

    if (req.body.garments !== undefined) {
      const normalizedGarments = normalizeGarments(req.body.garments);
      if (normalizedGarments.length > 0) {
        updates.garments = normalizedGarments;
        updates.categorySlug = normalizedGarments[0].categorySlug;
        updates.categoryName = normalizedGarments
          .map((g) => (g.quantity > 1 ? `${g.categoryName} ×${g.quantity}` : g.categoryName))
          .join(', ');
        updates.stitchingCharge = round2(
          normalizedGarments.reduce((sum, g) => sum + g.lineTotal, 0)
        );
      }
    }

    if (req.body.referenceImages !== undefined) {
      updates.referenceImages = normalizeReferenceImages(req.body.referenceImages);
    }

    const effectiveCharge =
      updates.stitchingCharge !== undefined
        ? Math.max(0, Number(updates.stitchingCharge) || 0)
        : Number(existing.stitchingCharge) || 0;
    const effectiveAdvance =
      updates.advancePaid !== undefined
        ? Math.max(0, Number(updates.advancePaid) || 0)
        : Number(existing.advancePaid) || 0;

    if (!existing.posInvoiceId) {
      updates.balanceDue = round2(Math.max(0, effectiveCharge - effectiveAdvance));
    }

    if (updates.status === 'Dispatched' && !existing.actualDispatchDate && !updates.actualDispatchDate) {
      updates.actualDispatchDate = new Date().toISOString().split('T')[0];
    }

    const updated = await StitchingOrder.findByIdAndUpdate(id, updates, { new: true });
    sendSuccess(res, 'Stitching order updated successfully', updated);
  } catch (error) {
    next(error);
  }
};

export const deleteStitchingOrder = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await StitchingOrder.findByIdAndDelete(id);
    if (!deleted) {
      sendError(res, 'Stitching order not found', 404);
      return;
    }
    sendSuccess(res, 'Stitching order deleted successfully', deleted);
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 4. PUBLIC STOREFRONT BESPOKE STITCHING BOOKING
// =========================================================================
export const bookStitchingService = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      customerName,
      customerPhone,
      customerEmail,
      customerCity,
      customerAddress,
      categorySlug,
      categoryName,
      styleName,
      step1Value,
      step2Value,
      step3Value,
      step4Choice,
      customInfoSummary,
      addons,
      measurementMode,
      measurements,
      specialInstructions,
      fitPreference,
      unit,
      stitchingCharge,
      notes,
    } = req.body;

    if (!customerName || !customerPhone || !categorySlug) {
      sendError(res, 'Customer name, phone number, and stitching category are required', 400);
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // 1. Create Measurement Record
    const measurementCode = await generateNextMeasurementCode();

    const newMeasurement = await StitchingMeasurement.create({
      measurementCode,
      date: todayStr,
      customerName,
      customerPhone,
      customerEmail: customerEmail || 'stitching@nalmarafashion.com',
      customerCity: customerCity || 'Thoothukudi',
      categorySlug,
      categoryName: categoryName || categorySlug,
      measurements: measurements || {},
      specialInstructions: specialInstructions || notes || '',
      fitPreference: fitPreference || 'Comfort Fit',
      unit: unit || 'inches',
    });

    // 2. Format additional information summary
    const additionalParts = [
      styleName ? `Style: ${styleName}` : '',
      step1Value ? `Step 1: ${step1Value}` : '',
      step2Value ? `Step 2: ${step2Value}` : '',
      step3Value ? `Step 3: ${step3Value}` : '',
      step4Choice ? `Lining: ${step4Choice}` : '',
      customInfoSummary ? `Customizations: ${customInfoSummary}` : '',
      Array.isArray(addons) && addons.length > 0 ? `Add-ons: ${addons.join(', ')}` : '',
      measurementMode ? `Measurement Mode: ${measurementMode}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    // 3. Estimated Dispatch Date (7 business days default)
    const estDate = new Date();
    estDate.setDate(estDate.getDate() + 7);
    const estimatedDispatchDate = estDate.toISOString().split('T')[0];

    // 4. Create Stitching Dispatch Order — derive stitchingCharge server-side from StitchingCategory
    const stitchingOrderNumber = await generateNextStitchingOrderNumber();
    const matchedCategory = categorySlug
      ? await StitchingCategory.findOne({ slug: String(categorySlug).trim() }).select('basePrice name').lean()
      : null;
    const charge = matchedCategory && typeof (matchedCategory as any).basePrice === 'number'
      ? Math.max(0, Number((matchedCategory as any).basePrice))
      : Math.max(0, Number(stitchingCharge) || 0);
    const resolvedCategoryName = (matchedCategory as any)?.name || categoryName || categorySlug;

    const newOrder = await StitchingOrder.create({
      stitchingOrderNumber,
      date: todayStr,
      customerName,
      customerPhone,
      customerAddress: customerAddress || customerCity || 'Thoothukudi',
      categorySlug,
      categoryName: resolvedCategoryName,
      measurementId: newMeasurement._id,
      measurementCode,
      measurementSummary:
        measurementMode === 'whatsapp'
          ? 'Measurements via WhatsApp / Sample Garment'
          : Object.entries(measurements || {})
              .map(([k, v]) => `${k}: ${v}`)
              .join(', ') || 'Online Bespoke Custom Measurement Form',
      estimatedDispatchDate,
      additionalInformation: additionalParts,
      liningType: step4Choice || 'Pure Mulmul Cotton (Pre-Washed)',
      fabricProvidedBy: 'Customer Provided',
      assignedTailor: 'Master Murugan (Atelier 1)',
      priority: 'Normal',
      status: 'Order Confirmed',
      stitchingCharge: charge,
      advancePaid: 0,
      balanceDue: charge,
      notes: notes || '',
    });

    // 5. Send notification email to admin (with HTML & header escaping)
    try {
      await sendEmail({
        to: ENV.ADMIN_EMAIL || 'nalmarafashion@gmail.com',
        subject: `[New Stitching Order ${sanitizeHeader(stitchingOrderNumber)}] ${sanitizeHeader(customerName)} - ${sanitizeHeader(resolvedCategoryName)}`,
        html: `
          <div style="font-family: serif; color: #1a1a1a; max-width: 600px; border: 1px solid #D4AF37; padding: 24px; border-radius: 12px; background: #FAF8F5;">
            <h2 style="color: #760159; border-bottom: 2px solid #D4AF37; padding-bottom: 8px;">New Bespoke Stitching Order Received</h2>
            <p><strong>Order Number:</strong> <span style="color: #760159; font-weight: bold;">${escapeHtml(stitchingOrderNumber)}</span></p>
            <p><strong>Measurement Code:</strong> ${escapeHtml(measurementCode)}</p>
            <p><strong>Customer Name:</strong> ${escapeHtml(customerName)}</p>
            <p><strong>Phone:</strong> ${escapeHtml(customerPhone)}</p>
            <p><strong>City / Address:</strong> ${escapeHtml(customerAddress || customerCity || 'Thoothukudi')}</p>
            <p><strong>Service / Category:</strong> ${escapeHtml(resolvedCategoryName)}</p>
            <p><strong>Specifications:</strong> ${escapeHtml(additionalParts || 'Standard')}</p>
            <p><strong>Estimated Dispatch:</strong> ${escapeHtml(estimatedDispatchDate)}</p>
            <p><strong>Stitching Charge:</strong> ₹${escapeHtml(charge)}</p>
            <p style="margin-top: 20px; font-size: 11px; color: #777;">Access live order details in Nalmara Fashion Admin Panel &gt; Stitching &amp; Dispatch</p>
          </div>
        `,
      });
    } catch (e) {
      console.warn('Failed to send admin email notification for stitching booking:', e);
    }

    sendSuccess(
      res,
      'Bespoke stitching booking submitted successfully',
      {
        order: newOrder,
        measurement: newMeasurement,
      },
      201
    );
  } catch (error) {
    next(error);
  }
};
