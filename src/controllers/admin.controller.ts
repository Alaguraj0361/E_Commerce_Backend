import { Response, NextFunction } from 'express';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { User, UserRole } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Expense } from '../models/Expense.js';
import { SareePurchase } from '../models/SareePurchase.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

const VALID_ROLES: UserRole[] = ['admin', 'manager', 'cashier', 'tailor', 'customer'];

const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getDashboardStats = async (
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const [
      totalOrders,
      totalCustomers,
      totalProducts,
      pendingOrders,
      lowStockProducts,
      paidOrders,
      recentOrders,
      categories,
      allExpenses,
      allDressPurchases,
    ] = await Promise.all([
      Order.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      Product.countDocuments({ isActive: true }),
      Order.countDocuments({ orderStatus: 'Pending' }),
      Product.find({ stock: { $lte: 5 }, isActive: true }).select('name sku stock price images'),
      Order.find({ paymentStatus: 'Paid', orderStatus: { $nin: ['Cancelled', 'Refunded'] } }).select('total createdAt'),
      Order.find()
        .populate('user', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .limit(6),
      Category.find({ isActive: true }).select('name slug'),
      Expense.find()
        .select('title category amount expenseDate paymentMethod paidTo createdAt')
        .sort({ expenseDate: -1, createdAt: -1 }),
      SareePurchase.find()
        .select('dealerName billNumber purchaseDate totalQuantity totalAmount amountPaid balanceDue paymentStatus paymentMethod createdAt')
        .sort({ purchaseDate: -1, createdAt: -1 }),
    ]);

    // Total Revenue & Expenses
    const totalRevenue = paidOrders.reduce((sum, order) => sum + (order.total || 0), 0);

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthPrefix = now.toISOString().slice(0, 7);

    let otherExpensesTotal = 0;
    let otherExpensesMonth = 0;
    let otherExpensesToday = 0;

    for (const exp of allExpenses) {
      const amt = Number(exp.amount) || 0;
      otherExpensesTotal += amt;
      if (exp.expenseDate?.startsWith(monthPrefix)) otherExpensesMonth += amt;
      if (exp.expenseDate === todayStr) otherExpensesToday += amt;
    }

    let dressPurchaseTotal = 0;
    let dressPurchaseMonth = 0;
    let dressPurchaseToday = 0;
    let dealerBalanceDue = 0;
    let totalPurchasedPieces = 0;

    for (const pur of allDressPurchases) {
      const amt = Number(pur.totalAmount) || 0;
      dressPurchaseTotal += amt;
      if (pur.purchaseDate?.startsWith(monthPrefix)) dressPurchaseMonth += amt;
      if (pur.purchaseDate === todayStr) dressPurchaseToday += amt;
      dealerBalanceDue += Number(pur.balanceDue) || 0;
      totalPurchasedPieces += Number(pur.totalQuantity) || 0;
    }

    const totalExpenses = round2(otherExpensesTotal + dressPurchaseTotal);
    const thisMonthExpenses = round2(otherExpensesMonth + dressPurchaseMonth);
    const todayExpenses = round2(otherExpensesToday + dressPurchaseToday);
    const netCashFlow = round2(totalRevenue - totalExpenses);

    // Sales & Expenses over last 7 days
    const last7Days: { date: string; sales: number; expenses: number; orders: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);

      const dayOrders = paidOrders.filter((o) => {
        if (!o.createdAt) return false;
        try {
          return new Date(o.createdAt).toISOString().slice(0, 10) === dateStr;
        } catch {
          return false;
        }
      });
      const daySales = dayOrders.reduce((sum, o) => sum + (o.total || 0), 0);

      const dayOtherExpenses = allExpenses
        .filter((e) => e.expenseDate === dateStr)
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const dayDressExpenses = allDressPurchases
        .filter((p) => p.purchaseDate === dateStr)
        .reduce((sum, p) => sum + (Number(p.totalAmount) || 0), 0);

      last7Days.push({
        date: dateStr,
        sales: round2(daySales),
        expenses: round2(dayOtherExpenses + dayDressExpenses),
        orders: dayOrders.length,
      });
    }

    // Top selling products
    const topProducts = await Product.find({ isActive: true })
      .sort({ bestSeller: -1, reviewCount: -1 })
      .limit(5)
      .select('name price stock rating reviewCount images sku');

    sendSuccess(res, 'Admin analytics retrieved successfully', {
      metrics: {
        totalRevenue: round2(totalRevenue),
        totalOrders,
        totalCustomers,
        totalProducts,
        pendingOrders,
        lowStockCount: lowStockProducts.length,
        totalExpenses,
        thisMonthExpenses,
        todayExpenses,
        otherExpensesTotal: round2(otherExpensesTotal),
        otherExpensesMonth: round2(otherExpensesMonth),
        dressPurchaseTotal: round2(dressPurchaseTotal),
        dressPurchaseMonth: round2(dressPurchaseMonth),
        dealerBalanceDue: round2(dealerBalanceDue),
        totalPurchasedPieces,
        netCashFlow,
      },
      lowStockProducts,
      salesChart: last7Days,
      recentOrders,
      recentExpenses: allExpenses.slice(0, 5),
      recentDressPurchases: allDressPurchases.slice(0, 5),
      topProducts,
      categoriesCount: categories.length,
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomers = async (
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const customers = await User.find({ role: 'customer' })
      .select('-password')
      .sort({ createdAt: -1 });

    sendSuccess(res, 'Customers list retrieved', customers);
  } catch (error) {
    next(error);
  }
};

export const deleteCustomer = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;

    const customer = await User.findById(id);
    if (!customer) {
      sendError(res, 'Customer account not found', 404);
      return;
    }

    // Safety: Protect administrator accounts from deletion
    if (customer.role === 'admin' || customer.email === 'admin@ecommerce.com') {
      sendError(res, 'Administrator accounts cannot be deleted', 403);
      return;
    }

    // Prevent deleting currently logged-in account
    if (req.user?._id && req.user._id.toString() === id) {
      sendError(res, 'Cannot delete currently logged-in account', 403);
      return;
    }

    await User.findByIdAndDelete(id);

    sendSuccess(
      res,
      `Customer "${customer.firstName} ${customer.lastName}" (${customer.email}) deleted successfully`
    );
  } catch (error) {
    next(error);
  }
};

export const getAllUsers = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const query: Record<string, any> = {};
    if (roleFilter && roleFilter !== 'all' && VALID_ROLES.includes(roleFilter as UserRole)) {
      query.role = roleFilter;
    }

    if (search) {
      const safeSearch = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { firstName: safeSearch },
        { lastName: safeSearch },
        { email: safeSearch },
        { phone: safeSearch },
      ];
    }

    const [users, roleAgg] = await Promise.all([
      User.find(query).select('-password').sort({ createdAt: -1 }),
      User.aggregate<{ _id: UserRole; count: number }>([
        { $group: { _id: '$role', count: { $sum: 1 } } },
      ]),
    ]);

    const counts: Record<UserRole, number> = {
      admin: 0,
      manager: 0,
      cashier: 0,
      tailor: 0,
      customer: 0,
    };
    for (const row of roleAgg) {
      if (row._id && row._id in counts) {
        counts[row._id] = row.count;
      }
    }

    sendSuccess(res, 'Users retrieved successfully', {
      users,
      counts,
    });
  } catch (error) {
    next(error);
  }
};

export const createUser = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { firstName, lastName, email, phone, password, role, isActive } = req.body;

    if (!firstName?.trim() || !lastName?.trim() || !email?.trim() || !password) {
      sendError(res, 'First name, last name, email, and password are required.', 400);
      return;
    }

    if (typeof password !== 'string' || password.length < 6) {
      sendError(res, 'Password must be at least 6 characters long.', 400);
      return;
    }

    const requestedRole = (role || 'customer') as UserRole;
    if (!VALID_ROLES.includes(requestedRole)) {
      sendError(res, 'Invalid role specified.', 400);
      return;
    }

    if (
      req.user?.role === 'manager' &&
      (requestedRole === 'admin' || requestedRole === 'manager')
    ) {
      sendError(res, 'Managers can only create Cashier, Tailor, or Customer accounts.', 403);
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      sendError(res, 'An account with this email already exists.', 409);
      return;
    }

    const user = await User.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      phone: phone?.trim() || '',
      password,
      role: requestedRole,
      isActive: isActive !== false,
      isEmailVerified: true,
    });

    const sanitizedUser = await User.findById(user._id).select('-password');
    sendSuccess(
      res,
      `User "${user.firstName} ${user.lastName}" (${user.role}) created successfully`,
      { user: sanitizedUser },
      201
    );
  } catch (error) {
    next(error);
  }
};

export const updateUser = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { firstName, lastName, email, phone, role, isActive, password } = req.body;

    const user = await User.findById(id).select('+password');
    if (!user) {
      sendError(res, 'User account not found.', 404);
      return;
    }

    if (
      req.user?.role === 'manager' &&
      (user.role === 'admin' || user.role === 'manager')
    ) {
      sendError(res, 'Managers cannot modify Administrator or Manager accounts.', 403);
      return;
    }

    const isSelf = req.user?._id?.toString() === user._id.toString();

    if (role !== undefined) {
      if (!VALID_ROLES.includes(role as UserRole)) {
        sendError(res, 'Invalid role specified.', 400);
        return;
      }
      if (req.user?.role === 'manager' && (role === 'admin' || role === 'manager')) {
        sendError(res, 'Managers cannot assign Administrator or Manager roles.', 403);
        return;
      }
      if (isSelf && user.role === 'admin' && role !== 'admin') {
        sendError(res, 'You cannot remove your own Administrator role.', 400);
        return;
      }
      user.role = role as UserRole;
    }

    if (isActive !== undefined) {
      if (isSelf && isActive === false) {
        sendError(res, 'You cannot deactivate your own account.', 400);
        return;
      }
      user.isActive = Boolean(isActive);
    }

    if (email !== undefined && email.toLowerCase().trim() !== user.email) {
      const normalizedEmail = email.toLowerCase().trim();
      const dup = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
      if (dup) {
        sendError(res, 'Another account is already using this email address.', 409);
        return;
      }
      user.email = normalizedEmail;
    }

    if (firstName !== undefined && firstName.trim()) {
      user.firstName = firstName.trim();
    }
    if (lastName !== undefined && lastName.trim()) {
      user.lastName = lastName.trim();
    }
    if (phone !== undefined) {
      user.phone = phone.trim();
    }
    if (password && typeof password === 'string' && password.trim().length > 0) {
      if (password.length < 6) {
        sendError(res, 'New password must be at least 6 characters long.', 400);
        return;
      }
      user.password = password;
    }

    await user.save();
    const updatedUser = await User.findById(user._id).select('-password');
    sendSuccess(res, 'User account updated successfully', { user: updatedUser });
  } catch (error) {
    next(error);
  }
};

export const deleteUser = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const target = await User.findById(id);

    if (!target) {
      sendError(res, 'User account not found.', 404);
      return;
    }

    if (req.user?._id && req.user._id.toString() === id) {
      sendError(res, 'You cannot delete your own active account.', 403);
      return;
    }

    if (target.role === 'admin') {
      const activeAdmins = await User.countDocuments({
        role: 'admin',
        isActive: { $ne: false },
        _id: { $ne: target._id },
      });
      if (activeAdmins === 0) {
        sendError(res, 'Cannot delete the last remaining active Administrator account.', 403);
        return;
      }
    }

    await User.findByIdAndDelete(id);
    sendSuccess(
      res,
      `User "${target.firstName} ${target.lastName}" (${target.email}) deleted successfully`
    );
  } catch (error) {
    next(error);
  }
};

