import { Response, NextFunction } from 'express';
import {
  Expense,
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  ExpenseCategory,
  ExpensePaymentMethod,
} from '../models/Expense.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { sendError, sendSuccess } from '../utils/apiResponse.js';

const round2 = (num: number): number => Math.round(num * 100) / 100;
const escapeRegex = (str: string): string => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getTodayDateString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getExpenses = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const paymentMethod =
      typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod.trim() : '';
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';

    const query: Record<string, any> = {};

    if (search) {
      const safe = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { title: safe },
        { paidTo: safe },
        { referenceNumber: safe },
        { notes: safe },
        { recordedByName: safe },
      ];
    }

    if (category && category !== 'all' && EXPENSE_CATEGORIES.includes(category as ExpenseCategory)) {
      query.category = category;
    }

    if (
      paymentMethod &&
      paymentMethod !== 'all' &&
      EXPENSE_PAYMENT_METHODS.includes(paymentMethod as ExpensePaymentMethod)
    ) {
      query.paymentMethod = paymentMethod;
    }

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      query.expenseDate = { $regex: `^${month}` };
    }

    const [expenses, allExpenses] = await Promise.all([
      Expense.find(query).sort({ expenseDate: -1, createdAt: -1 }).limit(300),
      Expense.find().select('amount expenseDate paymentMethod category'),
    ]);

    const todayStr = getTodayDateString();
    const targetMonth = /^\d{4}-\d{2}$/.test(month) ? month : todayStr.slice(0, 7);

    let todayTotal = 0;
    let thisMonthTotal = 0;
    let allTimeTotal = 0;
    let cashTotal = 0;
    let digitalTotal = 0;
    const categoryTotals: Record<string, number> = {};

    for (const exp of allExpenses) {
      const amt = exp.amount || 0;
      allTimeTotal += amt;

      if (exp.expenseDate === todayStr) {
        todayTotal += amt;
      }

      if (exp.expenseDate && exp.expenseDate.startsWith(targetMonth)) {
        thisMonthTotal += amt;
        if (exp.paymentMethod === 'Cash') {
          cashTotal += amt;
        } else {
          digitalTotal += amt;
        }
      }

      categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + amt;
    }

    let topCategory = 'None';
    let topCategoryAmount = 0;
    for (const [cat, total] of Object.entries(categoryTotals)) {
      if (total > topCategoryAmount) {
        topCategoryAmount = total;
        topCategory = cat;
      }
    }

    sendSuccess(res, 'Expenses retrieved successfully', {
      expenses,
      summary: {
        todayTotal: round2(todayTotal),
        thisMonthTotal: round2(thisMonthTotal),
        allTimeTotal: round2(allTimeTotal),
        totalCount: allExpenses.length,
        cashTotal: round2(cashTotal),
        digitalTotal: round2(digitalTotal),
        topCategory,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createExpense = async (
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
      title,
      category,
      amount,
      expenseDate,
      paymentMethod,
      paidTo,
      referenceNumber,
      notes,
    } = req.body;

    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const parsedAmount = round2(Number(amount));

    if (!cleanTitle) {
      sendError(res, 'Expense title is required.', 400);
      return;
    }

    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      sendError(res, 'Expense amount must be greater than 0.', 400);
      return;
    }

    const safeCategory: ExpenseCategory = EXPENSE_CATEGORIES.includes(category)
      ? category
      : 'Other';
    const safePaymentMethod: ExpensePaymentMethod = EXPENSE_PAYMENT_METHODS.includes(paymentMethod)
      ? paymentMethod
      : 'Cash';
    const cleanDate =
      typeof expenseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(expenseDate.trim())
        ? expenseDate.trim()
        : getTodayDateString();

    const expense = await Expense.create({
      title: cleanTitle,
      category: safeCategory,
      amount: parsedAmount,
      expenseDate: cleanDate,
      paymentMethod: safePaymentMethod,
      paidTo: typeof paidTo === 'string' ? paidTo.trim() : '',
      referenceNumber: typeof referenceNumber === 'string' ? referenceNumber.trim() : '',
      notes: typeof notes === 'string' ? notes.trim() : '',
      recordedBy: req.user._id,
      recordedByName:
        `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email,
      recordedByRole: req.user.role,
    });

    sendSuccess(res, `Expense "${expense.title}" recorded successfully`, { expense }, 201);
  } catch (error) {
    next(error);
  }
};

export const updateExpense = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const expense = await Expense.findById(id);

    if (!expense) {
      sendError(res, 'Expense entry not found.', 404);
      return;
    }

    const {
      title,
      category,
      amount,
      expenseDate,
      paymentMethod,
      paidTo,
      referenceNumber,
      notes,
    } = req.body;

    if (title !== undefined) {
      const cleanTitle = typeof title === 'string' ? title.trim() : '';
      if (!cleanTitle) {
        sendError(res, 'Expense title cannot be empty.', 400);
        return;
      }
      expense.title = cleanTitle;
    }

    if (amount !== undefined) {
      const parsedAmount = round2(Number(amount));
      if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
        sendError(res, 'Expense amount must be greater than 0.', 400);
        return;
      }
      expense.amount = parsedAmount;
    }

    if (category !== undefined && EXPENSE_CATEGORIES.includes(category)) {
      expense.category = category;
    }

    if (paymentMethod !== undefined && EXPENSE_PAYMENT_METHODS.includes(paymentMethod)) {
      expense.paymentMethod = paymentMethod;
    }

    if (
      expenseDate !== undefined &&
      typeof expenseDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(expenseDate.trim())
    ) {
      expense.expenseDate = expenseDate.trim();
    }

    if (paidTo !== undefined) {
      expense.paidTo = typeof paidTo === 'string' ? paidTo.trim() : '';
    }

    if (referenceNumber !== undefined) {
      expense.referenceNumber = typeof referenceNumber === 'string' ? referenceNumber.trim() : '';
    }

    if (notes !== undefined) {
      expense.notes = typeof notes === 'string' ? notes.trim() : '';
    }

    await expense.save();
    sendSuccess(res, 'Expense updated successfully', { expense });
  } catch (error) {
    next(error);
  }
};

export const deleteExpense = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const expense = await Expense.findByIdAndDelete(id);

    if (!expense) {
      sendError(res, 'Expense entry not found.', 404);
      return;
    }

    sendSuccess(res, `Expense "${expense.title}" deleted successfully`);
  } catch (error) {
    next(error);
  }
};
