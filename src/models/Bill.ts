import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from './User.js';

export type BillItemType = 'product' | 'stitching' | 'custom';
export type BillDiscountType = 'flat' | 'percent';
export type BillPaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Split';
export type BillPaymentStatus = 'Paid' | 'Pending' | 'Voided';

export interface IBillItem {
  itemType: BillItemType;
  productId?: mongoose.Types.ObjectId | string;
  resellerPurchaseId?: mongoose.Types.ObjectId | string;
  resellerItemIndex?: number;
  sku?: string;
  variantId?: string;
  variantSku?: string;
  variantLabel?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  costPrice?: number;
  lineTotal: number;
}

export interface IBill extends Document {
  _id: mongoose.Types.ObjectId;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerGstin?: string;
  items: IBillItem[];
  subtotal: number;
  discountType: BillDiscountType;
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  advancePaid: number;
  grandTotal: number;
  stitchingOrderId?: mongoose.Types.ObjectId;
  stitchingOrderNumber?: string;
  paymentMethod: BillPaymentMethod;
  amountReceived: number;
  changeDue: number;
  paymentStatus: BillPaymentStatus;
  notes?: string;
  additionalInformation?: string;
  cashier: mongoose.Types.ObjectId;
  cashierName: string;
  cashierRole: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

const BillItemSchema = new Schema<IBillItem>(
  {
    itemType: {
      type: String,
      enum: ['product', 'stitching', 'custom'],
      default: 'product',
    },
    productId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
    },
    resellerPurchaseId: {
      type: Schema.Types.ObjectId,
      ref: 'SareePurchase',
    },
    resellerItemIndex: {
      type: Number,
      min: 0,
    },
    sku: {
      type: String,
      trim: true,
      default: '',
    },
    variantId: {
      type: String,
      trim: true,
      default: '',
    },
    variantSku: {
      type: String,
      trim: true,
      default: '',
    },
    variantLabel: {
      type: String,
      trim: true,
      default: '',
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    costPrice: {
      type: Number,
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

const BillSchema = new Schema<IBill>(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    customerName: {
      type: String,
      default: 'Walk-in Customer',
      trim: true,
      maxlength: 100,
    },
    customerPhone: {
      type: String,
      default: '',
      trim: true,
      maxlength: 30,
    },
    customerEmail: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    customerGstin: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
    },
    items: {
      type: [BillItemSchema],
      required: true,
      validate: {
        validator: (arr: IBillItem[]) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one billing item is required.',
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    discountType: {
      type: String,
      enum: ['flat', 'percent'],
      default: 'flat',
    },
    discountValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    taxRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 28,
    },
    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    advancePaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    grandTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    stitchingOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'StitchingOrder',
    },
    stitchingOrderNumber: {
      type: String,
      default: '',
      trim: true,
    },
    paymentMethod: {
      type: String,
      enum: ['Cash', 'UPI', 'Card', 'Split'],
      default: 'Cash',
      index: true,
    },
    amountReceived: {
      type: Number,
      default: 0,
      min: 0,
    },
    changeDue: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['Paid', 'Pending', 'Voided'],
      default: 'Paid',
      index: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    additionalInformation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    cashier: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    cashierName: {
      type: String,
      required: true,
      trim: true,
    },
    cashierRole: {
      type: String,
      enum: ['customer', 'admin', 'manager', 'cashier', 'tailor'],
      default: 'cashier',
    },
  },
  {
    timestamps: true,
  }
);

export const Bill = mongoose.model<IBill>('Bill', BillSchema);
