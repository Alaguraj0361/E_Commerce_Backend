import mongoose, { Schema, Document } from 'mongoose';

export interface IStitchingOrderGarment {
  categorySlug: string;
  categoryName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface IStitchingOrder extends Document {
  stitchingOrderNumber: string;
  date: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  categorySlug: string;
  categoryName: string;
  garments?: IStitchingOrderGarment[];
  measurementId?: mongoose.Types.ObjectId;
  measurementCode?: string;
  measurementSummary?: string;
  estimatedDispatchDate: string;
  actualDispatchDate?: string;
  additionalInformation?: string;
  liningType?: string;
  fabricProvidedBy?: string;
  assignedTailor?: string;
  priority: string;
  status: string;
  stitchingCharge: number;
  advancePaid: number;
  balanceDue: number;
  deliveryMode?: 'Pickup' | 'Delivery';
  splitFromOrderNumber?: string;
  splitToOrderNumber?: string;
  courierPartner?: string;
  trackingNumber?: string;
  referenceImages?: string[];
  posInvoiceId?: mongoose.Types.ObjectId;
  posInvoiceNumber?: string;
  posBilledAt?: Date;
  notes?: string;
  source?: 'boutique' | 'website';
  approvalStatus?: 'Pending' | 'Accepted' | 'Rejected';
  rejectionReason?: string;
  approvedAt?: Date;
  rejectedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StitchingOrderGarmentSchema = new Schema<IStitchingOrderGarment>(
  {
    categorySlug: { type: String, required: true },
    categoryName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    unitPrice: { type: Number, required: true, min: 0, default: 0 },
    lineTotal: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false }
);

const StitchingOrderSchema = new Schema<IStitchingOrder>(
  {
    stitchingOrderNumber: { type: String, required: true, unique: true, index: true },
    date: { type: String, required: true, default: () => new Date().toISOString().split('T')[0] },
    customerName: { type: String, required: true, index: true },
    customerPhone: { type: String, default: '', index: true },
    customerAddress: { type: String, default: '' },
    categorySlug: { type: String, required: true, index: true },
    categoryName: { type: String, required: true },
    garments: { type: [StitchingOrderGarmentSchema], default: [] },
    measurementId: { type: Schema.Types.ObjectId, ref: 'StitchingMeasurement' },
    measurementCode: { type: String, default: '' },
    measurementSummary: { type: String, default: '' },
    estimatedDispatchDate: { type: String, required: true, index: true },
    actualDispatchDate: { type: String },
    additionalInformation: { type: String, default: '' },
    liningType: { type: String, default: 'Pure Mulmul Cotton (Pre-Washed)' },
    fabricProvidedBy: { type: String, default: 'Customer Provided' },
    assignedTailor: { type: String, default: 'Murugalakshmi' },
    priority: { type: String, default: 'Normal', enum: ['Normal', 'Express (48h)', 'Urgent Wedding VIP'] },
    status: {
      type: String,
      default: 'Order Confirmed',
      enum: [
        'Order Confirmed',
        'Fabric Received',
        'Pattern Cutting',
        'Embroidery / Aari',
        'Stitching In Progress',
        'Trial / Alteration',
        'Ironing & Packed',
        'Ready for Dispatch',
        'Dispatched',
        'Delivered',
      ],
      index: true,
    },
    stitchingCharge: { type: Number, default: 0, min: 0 },
    advancePaid: { type: Number, default: 0, min: 0 },
    balanceDue: { type: Number, default: 0, min: 0 },
    deliveryMode: { type: String, enum: ['Pickup', 'Delivery'], default: 'Pickup' },
    splitFromOrderNumber: { type: String, default: '' },
    splitToOrderNumber: { type: String, default: '' },
    courierPartner: { type: String, default: '' },
    trackingNumber: { type: String, default: '' },
    referenceImages: { type: [String], default: [] },
    posInvoiceId: { type: Schema.Types.ObjectId, ref: 'Bill' },
    posInvoiceNumber: { type: String, default: '', index: true },
    posBilledAt: { type: Date },
    notes: { type: String, default: '' },
    source: {
      type: String,
      enum: ['boutique', 'website'],
      default: 'boutique',
      index: true,
    },
    approvalStatus: {
      type: String,
      enum: ['Pending', 'Accepted', 'Rejected'],
      default: 'Accepted',
      index: true,
    },
    rejectionReason: { type: String, default: '' },
    approvedAt: { type: Date },
    rejectedAt: { type: Date },
  },
  { timestamps: true }
);

export const StitchingOrder = mongoose.model<IStitchingOrder>(
  'StitchingOrder',
  StitchingOrderSchema
);

