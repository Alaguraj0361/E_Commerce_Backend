import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Order } from '../models/Order.js';
import { Bill } from '../models/Bill.js';
import { Product } from '../models/Product.js';
import { User, UserRole } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Expense } from '../models/Expense.js';
import { SareePurchase } from '../models/SareePurchase.js';
import { TailorCost } from '../models/TailorCost.js';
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
      allTailorCosts,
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
      TailorCost.find()
        .select('workerType workerName entryDate totalAmount amountPaid balanceDue paymentStatus totalPieces createdAt')
        .sort({ entryDate: -1, createdAt: -1 }),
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

    let tailorCostTotal = 0;
    let tailorCostMonth = 0;
    let tailorCostToday = 0;
    let tailorBalanceDue = 0;

    for (const tc of allTailorCosts) {
      const amt = Number(tc.totalAmount) || 0;
      const due = Number(tc.balanceDue) || 0;
      tailorCostTotal += amt;
      tailorBalanceDue += due;
      if (tc.entryDate?.startsWith(monthPrefix)) tailorCostMonth += amt;
      if (tc.entryDate === todayStr) tailorCostToday += amt;
    }

    const totalExpenses = round2(otherExpensesTotal + dressPurchaseTotal + tailorCostTotal);
    const thisMonthExpenses = round2(otherExpensesMonth + dressPurchaseMonth + tailorCostMonth);
    const todayExpenses = round2(otherExpensesToday + dressPurchaseToday + tailorCostToday);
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
      const dayTailorCosts = allTailorCosts
        .filter((t) => t.entryDate === dateStr)
        .reduce((sum, t) => sum + (Number(t.totalAmount) || 0), 0);

      last7Days.push({
        date: dateStr,
        sales: round2(daySales),
        expenses: round2(dayOtherExpenses + dayDressExpenses + dayTailorCosts),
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
        tailorCostTotal: round2(tailorCostTotal),
        tailorCostMonth: round2(tailorCostMonth),
        tailorBalanceDue: round2(tailorBalanceDue),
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

export const getProfitReport = async (
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const [allProducts, allOrders, allBills, allResellerPurchases] = await Promise.all([
      Product.find()
        .populate('category', 'name slug')
        .select('name slug sku price compareAtPrice costPrice stock category images isActive createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      Order.find()
        .populate('user', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .lean(),
      Bill.find().sort({ createdAt: -1 }).lean(),
      SareePurchase.find({ purchaseType: 'Reseller' }).select('items').lean(),
    ]);

    const resellerCostMap = new Map<string, number>();
    for (const rec of allResellerPurchases) {
      (rec.items || []).forEach((it: any, idx: number) => {
        resellerCostMap.set(`${rec._id.toString()}::${idx}`, round2(Number(it.unitPrice) || 0));
      });
    }

    const productById = new Map<string, any>();
    const productBySku = new Map<string, any>();

    for (const prod of allProducts) {
      productById.set(prod._id.toString(), prod);
      if (prod.sku) {
        productBySku.set(String(prod.sku).trim().toLowerCase(), prod);
      }
    }

    const productsReport = allProducts.map((prod: any) => {
      const sellingPrice = round2(Number(prod.price) || 0);
      const costPrice = round2(Number(prod.costPrice) || 0);
      const unitProfit = round2(sellingPrice - costPrice);
      const marginPercent = sellingPrice > 0 ? round2((unitProfit / sellingPrice) * 100) : 0;
      const catName =
        prod.category && typeof prod.category === 'object' && 'name' in prod.category
          ? String(prod.category.name)
          : 'Uncategorized';

      return {
        _id: prod._id.toString(),
        name: prod.name,
        slug: prod.slug,
        sku: prod.sku,
        categoryName: catName,
        image: prod.images?.[0]?.url || '',
        sellingPrice,
        compareAtPrice: round2(Number(prod.compareAtPrice) || 0),
        costPrice,
        unitProfit,
        marginPercent,
        hasCost: costPrice > 0,
        stock: Number(prod.stock) || 0,
        isActive: prod.isActive !== false,
      };
    });

    const resolveUnitCost = (
      productIdRaw: any,
      skuRaw?: string,
      snapshotCostRaw?: number
    ): { unitPurchaseCost: number; costMissing: boolean; productImage: string } => {
      const pid = productIdRaw ? String(productIdRaw) : '';
      const skuKey = skuRaw ? skuRaw.trim().toLowerCase() : '';
      const linkedProduct =
        (pid ? productById.get(pid) : undefined) || (skuKey ? productBySku.get(skuKey) : undefined);

      const snapshotCost = Number(snapshotCostRaw);
      const currentProductCost = linkedProduct ? Number(linkedProduct.costPrice) : 0;

      const resolvedCost =
        !Number.isNaN(snapshotCost) && snapshotCost > 0
          ? snapshotCost
          : !Number.isNaN(currentProductCost) && currentProductCost > 0
          ? currentProductCost
          : 0;

      return {
        unitPurchaseCost: round2(resolvedCost),
        costMissing: resolvedCost <= 0,
        productImage: linkedProduct?.images?.[0]?.url || '',
      };
    };

    const onlineSaleRows = allOrders.map((order: any) => {
      const isCancelled =
        order.orderStatus === 'Cancelled' ||
        order.orderStatus === 'Refunded' ||
        order.paymentStatus === 'Refunded';

      const itemsBreakdown = (order.items || []).map((item: any) => {
        const qty = Math.max(1, Number(item.quantity) || 1);
        const unitSalePrice = round2(Number(item.price) || 0);
        const { unitPurchaseCost, costMissing, productImage } = resolveUnitCost(
          item.product,
          item.sku,
          item.costPrice
        );
        const lineSaleTotal = round2(unitSalePrice * qty);
        const linePurchaseCost = round2(unitPurchaseCost * qty);
        const lineProfit = round2(lineSaleTotal - linePurchaseCost);
        const marginPercent =
          lineSaleTotal > 0 ? round2((lineProfit / lineSaleTotal) * 100) : 0;

        return {
          productId: item.product ? String(item.product) : undefined,
          itemType: 'product' as const,
          name: item.name,
          sku: item.sku || '',
          image: item.image || productImage,
          quantity: qty,
          unitSalePrice,
          unitPurchaseCost,
          lineSaleTotal,
          linePurchaseCost,
          lineProfit,
          marginPercent,
          costMissing,
        };
      });

      const grossSaleAmount = round2(
        itemsBreakdown.reduce((sum: number, it: any) => sum + it.lineSaleTotal, 0) ||
          Number(order.subtotal) ||
          0
      );
      const discountAmount = round2(Number(order.discount) || 0);
      const netSaleAmount = round2(Math.max(0, grossSaleAmount - discountAmount));
      const totalPurchaseCost = round2(
        itemsBreakdown.reduce((sum: number, it: any) => sum + it.linePurchaseCost, 0)
      );
      const profit = isCancelled ? 0 : round2(netSaleAmount - totalPurchaseCost);
      const marginPercent =
        !isCancelled && netSaleAmount > 0 ? round2((profit / netSaleAmount) * 100) : 0;

      const userObj = order.user && typeof order.user === 'object' ? order.user : null;
      const customerName =
        order.shippingAddress?.fullName ||
        (userObj ? `${userObj.firstName || ''} ${userObj.lastName || ''}`.trim() : '') ||
        'Customer';

      return {
        _id: order._id.toString(),
        channel: 'online' as const,
        orderNumber: order.orderNumber,
        customerName,
        customerPhone: order.shippingAddress?.phone || '',
        createdAt: order.createdAt,
        paymentMethod: order.paymentMethod || 'online',
        paymentStatus: order.paymentStatus || 'Pending',
        orderStatus: order.orderStatus || 'Pending',
        isCancelled,
        itemsCount: itemsBreakdown.reduce((sum: number, it: any) => sum + it.quantity, 0),
        items: itemsBreakdown,
        grossSaleAmount,
        discountAmount,
        netSaleAmount,
        taxAmount: round2(Number(order.tax) || 0),
        shippingFee: round2(Number(order.shippingFee) || 0),
        grandTotal: round2(Number(order.total) || netSaleAmount),
        totalPurchaseCost,
        profit,
        marginPercent,
        hasMissingCost: itemsBreakdown.some((it: any) => it.costMissing),
      };
    });

    const posSaleRows = allBills
      .map((bill: any) => {
        const isCancelled = bill.paymentStatus === 'Voided';
        const isStitchingLinkedBill = Boolean(
          bill.stitchingOrderId || bill.stitchingOrderNumber
        );

        const rawItems = Array.isArray(bill.items) ? bill.items : [];
        const readymadeItems = rawItems.filter((item: any) => {
          const type = item.itemType || 'product';
          if (type !== 'product' && type !== 'custom') return false;
          if (isStitchingLinkedBill && type === 'product' && !item.productId) return false;
          return true;
        });

        // Exclude stitching-only POS bills from Readymade Profit report
        if (readymadeItems.length === 0) {
          return null;
        }

        const itemsBreakdown = readymadeItems.map((item: any) => {
          const type = item.itemType === 'custom' ? ('custom' as const) : ('product' as const);
          const qty = Math.max(1, Number(item.quantity) || 1);
          const unitSalePrice = round2(Number(item.unitPrice) || 0);
          const resellerFallbackCost =
            item.resellerPurchaseId && item.resellerItemIndex !== undefined
              ? resellerCostMap.get(`${String(item.resellerPurchaseId)}::${item.resellerItemIndex}`)
              : undefined;
          const resolvedSnapshotCost =
            Number(item.costPrice) > 0 ? Number(item.costPrice) : resellerFallbackCost;
          const { unitPurchaseCost, costMissing, productImage } = resolveUnitCost(
            item.productId,
            item.sku || item.variantSku,
            resolvedSnapshotCost
          );
          const lineSaleTotal = round2(Number(item.lineTotal) || unitSalePrice * qty);
          const linePurchaseCost = round2(unitPurchaseCost * qty);
          const lineProfit = round2(lineSaleTotal - linePurchaseCost);
          const marginPercent =
            lineSaleTotal > 0 ? round2((lineProfit / lineSaleTotal) * 100) : 0;

          return {
            productId: item.productId ? String(item.productId) : undefined,
            itemType: type,
            name: item.name,
            sku: item.variantSku || item.sku || (type === 'custom' ? 'WALK-IN' : ''),
            image: productImage,
            quantity: qty,
            unitSalePrice,
            unitPurchaseCost,
            lineSaleTotal,
            linePurchaseCost,
            lineProfit,
            marginPercent,
            costMissing,
          };
        });

        const productGrossTotal = round2(
          itemsBreakdown.reduce((sum: number, it: any) => sum + it.lineSaleTotal, 0)
        );
        const fullBillSubtotal = round2(
          Number(bill.subtotal) ||
            rawItems.reduce(
              (sum: number, it: any) =>
                sum + (Number(it.lineTotal) || (Number(it.unitPrice) || 0) * Math.max(1, Number(it.quantity) || 1)),
              0
            )
        );
        const fullBillDiscount = round2(Number(bill.discountAmount) || 0);
        const isMixedBill = readymadeItems.length < rawItems.length;
        const grossSaleAmount = productGrossTotal;
        const discountAmount = isMixedBill
          ? fullBillSubtotal > 0
            ? round2(fullBillDiscount * (productGrossTotal / fullBillSubtotal))
            : 0
          : fullBillDiscount;
        const netSaleAmount = round2(Math.max(0, grossSaleAmount - discountAmount));
        const totalPurchaseCost = round2(
          itemsBreakdown.reduce((sum: number, it: any) => sum + it.linePurchaseCost, 0)
        );
        const profit = isCancelled ? 0 : round2(netSaleAmount - totalPurchaseCost);
        const marginPercent =
          !isCancelled && netSaleAmount > 0 ? round2((profit / netSaleAmount) * 100) : 0;

        return {
          _id: bill._id.toString(),
          channel: 'pos' as const,
          orderNumber: bill.invoiceNumber,
          customerName: bill.customerName || 'Walk-in Customer',
          customerPhone: bill.customerPhone || '',
          createdAt: bill.createdAt,
          paymentMethod: bill.paymentMethod || 'Cash',
          paymentStatus: bill.paymentStatus || 'Paid',
          orderStatus: bill.paymentStatus === 'Voided' ? 'Voided' : 'Completed',
          isCancelled,
          itemsCount: itemsBreakdown.reduce((sum: number, it: any) => sum + it.quantity, 0),
          items: itemsBreakdown,
          grossSaleAmount,
          discountAmount,
          netSaleAmount,
          taxAmount: isMixedBill ? 0 : round2(Number(bill.taxAmount) || 0),
          shippingFee: 0,
          grandTotal: isMixedBill ? netSaleAmount : round2(Number(bill.grandTotal) || netSaleAmount),
          totalPurchaseCost,
          profit,
          marginPercent,
          hasMissingCost: itemsBreakdown.some((it: any) => it.costMissing),
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    const saleOrders = [...onlineSaleRows, ...posSaleRows].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const activeOrders = saleOrders.filter((o) => !o.isCancelled);
    const totalSaleAmount = round2(activeOrders.reduce((s, o) => s + o.netSaleAmount, 0));
    const totalPurchaseCost = round2(activeOrders.reduce((s, o) => s + o.totalPurchaseCost, 0));
    const totalProfit = round2(totalSaleAmount - totalPurchaseCost);
    const overallMarginPercent =
      totalSaleAmount > 0 ? round2((totalProfit / totalSaleAmount) * 100) : 0;

    const productsWithCostCount = productsReport.filter((p) => p.hasCost).length;

    sendSuccess(res, 'Profit & product costing report retrieved successfully', {
      summary: {
        totalOrdersCount: saleOrders.length,
        activeOrdersCount: activeOrders.length,
        cancelledOrdersCount: saleOrders.length - activeOrders.length,
        onlineOrdersCount: onlineSaleRows.filter((o) => !o.isCancelled).length,
        posBillsCount: posSaleRows.filter((o) => !o.isCancelled).length,
        totalSaleAmount,
        totalPurchaseCost,
        totalProfit,
        overallMarginPercent,
        profitableOrdersCount: activeOrders.filter((o) => o.profit >= 0).length,
        lossOrdersCount: activeOrders.filter((o) => o.profit < 0).length,
        ordersMissingCostCount: activeOrders.filter((o) => o.hasMissingCost).length,
        productsTotalCount: productsReport.length,
        productsWithCostCount,
        productsMissingCostCount: productsReport.length - productsWithCostCount,
      },
      saleOrders,
      products: productsReport,
    });
  } catch (error) {
    next(error);
  }
};

export const bulkUpdateProductCosts = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const rawUpdates = Array.isArray(req.body?.updates) ? req.body.updates : [];
    if (rawUpdates.length === 0) {
      sendError(res, 'Please provide at least one product purchase cost update.', 400);
      return;
    }

    const bulkOps: any[] = [];
    for (const entry of rawUpdates) {
      const productId = typeof entry?.productId === 'string' ? entry.productId.trim() : '';
      const costPrice = Number(entry?.costPrice);

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        sendError(res, `Invalid product ID: ${productId || 'missing'}`, 400);
        return;
      }
      if (Number.isNaN(costPrice) || costPrice < 0) {
        sendError(res, 'Purchase cost must be a valid non-negative number.', 400);
        return;
      }

      bulkOps.push({
        updateOne: {
          filter: { _id: productId },
          update: { $set: { costPrice: round2(costPrice) } },
        },
      });
    }

    const result = await Product.bulkWrite(bulkOps);

    sendSuccess(res, `Updated purchase cost for ${bulkOps.length} product(s).`, {
      updatedCount: result.modifiedCount ?? bulkOps.length,
      requestedCount: bulkOps.length,
    });
  } catch (error) {
    next(error);
  }
};

