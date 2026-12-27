import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from './User.js';

export const SAREE_PURCHASE_PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Card',
  'Bank Transfer',
  'Credit',
] as const;

export type SareePurchasePaymentMethod = (typeof SAREE_PURCHASE_PAYMENT_METHODS)[number];

export const SAREE_PURCHASE_TYPES = ['Wholesale', 'Reseller'] as const;

export type SareePurchaseType = (typeof SAREE_PURCHASE_TYPES)[number];

export const SAREE_PURCHASE_PAYMENT_STATUSES = ['Paid', 'Partial', 'Pending'] as const;

export type SareePurchasePaymentStatus = (typeof SAREE_PURCHASE_PAYMENT_STATUSES)[number];

export interface ISareePurchaseItem {
  sareeName: string;
  unitPrice: number;
  quantity: number;
  soldQuantity?: number;
  lineTotal: number;
}

export interface ISareePurchase extends Document {
  _id: mongoose.Types.ObjectId;
  purchaseDate: string; // YYYY-MM-DD
  purchaseType: SareePurchaseType;
  dealerName: string;
  dealerPhone?: string;
  dealerLocation?: string;
  billNumber?: string;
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
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  recordedByName: string;
  recordedByRole: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

const SareePurchaseItemSchema = new Schema<ISareePurchaseItem>(
  {
    sareeName: {
      type: String,
      required: [true, 'Saree name is required'],
      trim: true,
      maxlength: 140,
    },
    unitPrice: {
      type: Number,
      required: [true, 'Unit price is required'],
      min: 0,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: 1,
    },
    soldQuantity: {
      type: Number,
      default: 0,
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

const SareePurchaseSchema = new Schema<ISareePurchase>(
  {
    purchaseDate: {
      type: String,
      required: [true, 'Purchase date is required'],
      trim: true,
      index: true,
    },
    purchaseType: {
      type: String,
      enum: SAREE_PURCHASE_TYPES,
      default: 'Wholesale',
      index: true,
    },
    dealerName: {
      type: String,
      required: [true, 'Dealer name is required'],
      trim: true,
      maxlength: 140,
      index: true,
    },
    dealerPhone: {
      type: String,
      default: '',
      trim: true,
      maxlength: 30,
    },
    dealerLocation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    billNumber: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
      index: true,
    },
    items: {
      type: [SareePurchaseItemSchema],
      required: true,
      validate: {
        validator: (arr: ISareePurchaseItem[]) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one saree item is required.',
      },
    },
    totalQuantity: {
      type: Number,
      required: true,
      min: 1,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    transportCharge: {
      type: Number,
      default: 0,
      min: 0,
    },
    gstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    discountAmount: {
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
      enum: SAREE_PURCHASE_PAYMENT_METHODS,
      default: 'Cash',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: SAREE_PURCHASE_PAYMENT_STATUSES,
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

export const SareePurchase = mongoose.model<ISareePurchase>(
  'SareePurchase',
  SareePurchaseSchema
);
