import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from './User.js';

export const TAILOR_COST_WORKER_TYPES = [
  'Blouse Tailor',
  'Aari Designer',
  'Saree Pre-Pleating',
  'Own Tailor',
] as const;

export type TailorCostWorkerType = (typeof TAILOR_COST_WORKER_TYPES)[number];

export const TAILOR_COST_PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'Card',
] as const;

export type TailorCostPaymentMethod = (typeof TAILOR_COST_PAYMENT_METHODS)[number];

export const TAILOR_COST_PAYMENT_STATUSES = ['Paid', 'Partial', 'Pending'] as const;

export type TailorCostPaymentStatus = (typeof TAILOR_COST_PAYMENT_STATUSES)[number];

export interface ITailorCostItem {
  itemName: string;
  workDescription?: string;
  customerRef?: string;
  stitchingOrderNumber?: string;
  quantity: number;
  rate: number;
  lineTotal: number;
}

export interface ITailorCost extends Document {
  _id: mongoose.Types.ObjectId;
  entryDate: string; // YYYY-MM-DD
  workerType: TailorCostWorkerType;
  workerName: string;
  workerPhone?: string;
  stitchingOrderNumber?: string;
  customerName?: string;
  items: ITailorCostItem[];
  totalPieces: number;
  totalAmount: number;
  paymentMethod: TailorCostPaymentMethod;
  paymentStatus: TailorCostPaymentStatus;
  amountPaid: number;
  balanceDue: number;
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  recordedByName: string;
  recordedByRole: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

const TailorCostItemSchema = new Schema<ITailorCostItem>(
  {
    itemName: {
      type: String,
      required: [true, 'Blouse / work item name is required'],
      trim: true,
      maxlength: 140,
    },
    workDescription: {
      type: String,
      default: '',
      trim: true,
      maxlength: 220,
    },
    customerRef: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    stitchingOrderNumber: {
      type: String,
      default: '',
      trim: true,
      maxlength: 60,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: 1,
      default: 1,
    },
    rate: {
      type: Number,
      required: [true, 'Rate / charge is required'],
      min: 0,
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const TailorCostSchema = new Schema<ITailorCost>(
  {
    entryDate: {
      type: String,
      required: [true, 'Entry date is required'],
      trim: true,
      index: true,
    },
    workerType: {
      type: String,
      enum: TAILOR_COST_WORKER_TYPES,
      default: 'Blouse Tailor',
      index: true,
    },
    workerName: {
      type: String,
      required: [true, 'Tailor / Aari designer name is required'],
      trim: true,
      maxlength: 140,
      index: true,
    },
    workerPhone: {
      type: String,
      default: '',
      trim: true,
      maxlength: 30,
    },
    stitchingOrderNumber: {
      type: String,
      default: '',
      trim: true,
      maxlength: 60,
      index: true,
    },
    customerName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    items: {
      type: [TailorCostItemSchema],
      required: true,
      validate: {
        validator: (arr: ITailorCostItem[]) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one blouse / work charge entry is required.',
      },
    },
    totalPieces: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      enum: TAILOR_COST_PAYMENT_METHODS,
      default: 'Cash',
    },
    paymentStatus: {
      type: String,
      enum: TAILOR_COST_PAYMENT_STATUSES,
      default: 'Paid',
      index: true,
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    balanceDue: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recordedByName: {
      type: String,
      required: true,
      trim: true,
    },
    recordedByRole: {
      type: String,
      enum: ['customer', 'admin', 'manager', 'cashier', 'tailor'],
      default: 'admin',
    },
  },
  {
    timestamps: true,
  }
);

export const TailorCost = mongoose.model<ITailorCost>('TailorCost', TailorCostSchema);
