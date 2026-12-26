import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from './User.js';

export const EXPENSE_CATEGORIES = [
  'Rent & Utilities',
  'Raw Materials & Fabrics',
  'Tailor & Staff Wages',
  'Packaging & Courier',
  'Marketing & Ads',
  'Maintenance & Repairs',
  'Tea, Snacks & Petty Cash',
  'Water Can',
  'Food',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Card',
  'Bank Transfer',
] as const;

export type ExpensePaymentMethod = (typeof EXPENSE_PAYMENT_METHODS)[number];

export interface IExpense extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string; // YYYY-MM-DD
  paymentMethod: ExpensePaymentMethod;
  paidTo?: string;
  referenceNumber?: string;
  notes?: string;
  recordedBy: mongoose.Types.ObjectId;
  recordedByName: string;
  recordedByRole: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
      maxlength: 140,
    },
    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
      default: 'Other',
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Expense amount is required'],
      min: [0.01, 'Amount must be greater than zero'],
    },
    expenseDate: {
      type: String,
      required: [true, 'Expense date is required'],
      trim: true,
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: EXPENSE_PAYMENT_METHODS,
      default: 'Cash',
      index: true,
    },
    paidTo: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    referenceNumber: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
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

export const Expense = mongoose.model<IExpense>('Expense', ExpenseSchema);
