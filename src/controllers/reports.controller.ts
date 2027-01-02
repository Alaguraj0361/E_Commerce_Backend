import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { Order } from '../models/Order.js';
import { Bill } from '../models/Bill.js';
import { Expense } from '../models/Expense.js';
import { SareePurchase } from '../models/SareePurchase.js';
import { TailorCost } from '../models/TailorCost.js';
import { StitchingOrder } from '../models/StitchingOrder.js';
import { Product } from '../models/Product.js';
import { User } from '../models/User.js';
import { ContactEnquiry } from '../models/ContactEnquiry.js';
import { sendSuccess } from '../utils/apiResponse.js';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function isStitchingBill(bill: any): boolean {
  if (bill.stitchingOrderId || bill.stitchingOrderNumber) return true;
  const inv = String(bill.invoiceNumber || '').toUpperCase();
  if (inv.startsWith('NF-') && !inv.startsWith('NFP-')) return true;
  const items = Array.isArray(bill.items) ? bill.items : [];
  return items.length > 0 && items.every((i: any) => i.itemType === 'stitching');
}

function resolveDateRange(range: string, fromParam?: string, toParam?: string) {
  const now = new Date();
  let start: Date | null = null;
  let end: Date | null = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (range === 'today') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  } else if (range === 'last_30d') {
    start = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
  } else if (range === 'this_year') {
    start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  } else if (range === 'all') {
    start = null;
    end = null;
  } else if (range === 'custom' && fromParam && toParam) {
    const f = new Date(`${fromParam}T00:00:00.000`);
    const t = new Date(`${toParam}T23:59:59.999`);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime())) {
      start = f;
      end = t;
    }
  } else {
    // Default: this_month
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  }

  const toIsoDate = (d: Date | null) =>
    d
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      : '';

  return {
    start,
    end,
    fromDateStr: toIsoDate(start),
    toDateStr: toIsoDate(end),
  };
}

function inDateRange(dateVal: Date | string | undefined, start: Date | null, end: Date | null): boolean {
  if (!start || !end) return true;
  if (!dateVal) return false;
  const d = typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal)
    ? new Date(`${dateVal}T12:00:00`)
    : new Date(dateVal);
  if (Number.isNaN(d.getTime())) return false;
  return d >= start && d <= end;
}

export const getExecutiveReports = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const range = String(req.query.range || 'this_month');
    const fromParam = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toParam = typeof req.query.to === 'string' ? req.query.to : undefined;
    const { start, end, fromDateStr, toDateStr } = resolveDateRange(range, fromParam, toParam);

    const [
      allOrders,
      allBills,
      allExpenses,
      allPurchases,
      allTailorCosts,
      allStitchingOrders,
      allProducts,
      allCustomers,
      allEnquiries,
    ] = await Promise.all([
      Order.find().sort({ createdAt: -1 }).lean(),
      Bill.find().sort({ createdAt: -1 }).lean(),
      Expense.find().sort({ expenseDate: -1 }).lean(),
      SareePurchase.find().sort({ purchaseDate: -1 }).lean(),
      TailorCost.find().sort({ entryDate: -1 }).lean(),
      StitchingOrder.find().sort({ createdAt: -1 }).lean(),
      Product.find({ isActive: { $ne: false } })
        .select('name slug sku price costPrice stock lowStockThreshold category')
        .populate('category', 'name')
        .lean(),
      User.find({ role: 'customer' }).select('firstName lastName email phone createdAt').lean(),
      ContactEnquiry.find().sort({ createdAt: -1 }).lean(),
    ]);

    // Filter datasets by selected date range
    const orders = allOrders.filter((o: any) => inDateRange(o.createdAt, start, end));
    const bills = allBills.filter((b: any) => inDateRange(b.createdAt, start, end));
    const expenses = allExpenses.filter((e: any) => inDateRange(e.expenseDate || e.createdAt, start, end));
    const purchases = allPurchases.filter((p: any) => inDateRange(p.purchaseDate || p.createdAt, start, end));
    const tailorCosts = allTailorCosts.filter((t: any) => inDateRange(t.entryDate || t.createdAt, start, end));
    const stitchingInPeriod = allStitchingOrders.filter((s: any) => inDateRange(s.date || s.createdAt, start, end));
    const enquiriesInPeriod = allEnquiries.filter((e: any) => inDateRange(e.createdAt, start, end));
    const newCustomersInPeriod = allCustomers.filter((u: any) => inDateRange(u.createdAt, start, end));

    // =========================================================================
    // 1. PROFIT & LOSS (P&L)
    // =========================================================================
    const validOrders = orders.filter((o: any) => o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Refunded');
    const activeBills = bills.filter((b: any) => b.paymentStatus !== 'Voided');
    const voidedBills = bills.filter((b: any) => b.paymentStatus === 'Voided');

    let onlineOrdersRevenue = 0;
    let onlineOrdersCollected = 0;
    let onlineGst = 0;
    for (const o of validOrders as any[]) {
      const amt = Number(o.total) || 0;
      onlineOrdersRevenue += amt;
      onlineGst += Number(o.tax) || 0;
      if (o.paymentStatus === 'Paid') onlineOrdersCollected += amt;
    }

    let posProductRevenue = 0;
    let posStitchingRevenue = 0;
    let posCollected = 0;
    let posPending = 0;
    let posGst = 0;

    for (const b of activeBills as any[]) {
      const amt = Number(b.grandTotal) || 0;
      posGst += Number(b.taxAmount) || 0;
      if (isStitchingBill(b)) {
        posStitchingRevenue += amt;
      } else {
        posProductRevenue += amt;
      }
      if (b.paymentStatus === 'Paid') posCollected += amt;
      else if (b.paymentStatus === 'Pending') posPending += amt;
    }

    let wholesalePurchaseTotal = 0;
    let resellerPurchaseTotal = 0;
    for (const p of purchases as any[]) {
      const amt = Number(p.totalAmount) || 0;
      if (p.purchaseType === 'Reseller') resellerPurchaseTotal += amt;
      else wholesalePurchaseTotal += amt;
    }
    const dressPurchaseExpense = wholesalePurchaseTotal + resellerPurchaseTotal;

    const tailorCostExpense = tailorCosts.reduce((s: number, t: any) => s + (Number(t.totalAmount) || 0), 0);

    const otherExpenseByCategoryMap = new Map<string, number>();
    let otherExpenseTotal = 0;
    for (const e of expenses as any[]) {
      const amt = Number(e.amount) || 0;
      otherExpenseTotal += amt;
      const cat = e.category || 'Other';
      otherExpenseByCategoryMap.set(cat, (otherExpenseByCategoryMap.get(cat) || 0) + amt);
    }

    const totalRevenue = round2(onlineOrdersRevenue + posProductRevenue + posStitchingRevenue);
    const totalExpenses = round2(dressPurchaseExpense + tailorCostExpense + otherExpenseTotal);
    const netProfit = round2(totalRevenue - totalExpenses);
    const profitMarginPct = totalRevenue > 0 ? round2((netProfit / totalRevenue) * 100) : 0;

    // 6-Month P&L Trend (always last 6 calendar months)
    const now = new Date();
    const monthlyTrend: Array<{
      month: string;
      revenue: number;
      expenses: number;
      profit: number;
    }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const mStart = new Date(now.getFullYear(), now.getMonth() - i, 1, 0, 0, 0, 0);
      const mEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const label = mStart.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

      const mOrd = allOrders
        .filter((o: any) => o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Refunded' && inDateRange(o.createdAt, mStart, mEnd))
        .reduce((s: number, o: any) => s + (Number(o.total) || 0), 0);
      const mBill = allBills
        .filter((b: any) => b.paymentStatus !== 'Voided' && inDateRange(b.createdAt, mStart, mEnd))
        .reduce((s: number, b: any) => s + (Number(b.grandTotal) || 0), 0);
      const mPur = allPurchases
        .filter((p: any) => inDateRange(p.purchaseDate || p.createdAt, mStart, mEnd))
        .reduce((s: number, p: any) => s + (Number(p.totalAmount) || 0), 0);
      const mTai = allTailorCosts
        .filter((t: any) => inDateRange(t.entryDate || t.createdAt, mStart, mEnd))
        .reduce((s: number, t: any) => s + (Number(t.totalAmount) || 0), 0);
      const mExp = allExpenses
        .filter((e: any) => inDateRange(e.expenseDate || e.createdAt, mStart, mEnd))
        .reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0);

      const rev = round2(mOrd + mBill);
      const exp = round2(mPur + mTai + mExp);
      monthlyTrend.push({ month: label, revenue: rev, expenses: exp, profit: round2(rev - exp) });
    }

    // =========================================================================
    // 2. CASH & PAYMENT MODE TALLY
    // =========================================================================
    const modeMap = new Map<string, { mode: string; count: number; amount: number }>();
    const addMode = (mode: string, amount: number) => {
      const existing = modeMap.get(mode) || { mode, count: 0, amount: 0 };
      existing.count += 1;
      existing.amount = round2(existing.amount + amount);
      modeMap.set(mode, existing);
    };

    for (const b of activeBills as any[]) {
      if (b.paymentStatus === 'Paid') {
        addMode(b.paymentMethod || 'Cash', Number(b.grandTotal) || 0);
      } else {
        addMode('Unpaid / Credit (POS)', Number(b.grandTotal) || 0);
      }
    }
    for (const o of validOrders as any[]) {
      const amt = Number(o.total) || 0;
      if (o.paymentMethod === 'cod') {
        addMode(o.paymentStatus === 'Paid' ? 'COD (Collected)' : 'COD (Pending)', amt);
      } else {
        addMode('Online / Razorpay', amt);
      }
    }

    const paymentModes = Array.from(modeMap.values()).sort((a, b) => b.amount - a.amount);

    // =========================================================================
    // 3. UNPAID DUES & CUSTOMER PENDING RECEIVABLES (Always All-Time Active Dues!)
    // =========================================================================
    const unpaidItems: Array<{
      id: string;
      refNumber: string;
      source: 'POS Product' | 'POS Stitching' | 'COD Order' | 'Stitching Balance';
      customerName: string;
      customerPhone: string;
      date: string;
      amountDue: number;
      summary: string;
    }> = [];

    for (const b of allBills as any[]) {
      if (b.paymentStatus === 'Pending') {
        unpaidItems.push({
          id: String(b._id),
          refNumber: b.invoiceNumber,
          source: isStitchingBill(b) ? 'POS Stitching' : 'POS Product',
          customerName: b.customerName || 'Walk-in Customer',
          customerPhone: b.customerPhone || '',
          date: new Date(b.createdAt).toISOString().split('T')[0],
          amountDue: round2(Number(b.grandTotal) || 0),
          summary: (b.items || []).map((i: any) => i.name).slice(0, 2).join(', '),
        });
      }
    }

    for (const o of allOrders as any[]) {
      if (
        o.paymentMethod === 'cod' &&
        o.paymentStatus !== 'Paid' &&
        o.orderStatus !== 'Cancelled' &&
        o.orderStatus !== 'Refunded'
      ) {
        unpaidItems.push({
          id: String(o._id),
          refNumber: o.orderNumber,
          source: 'COD Order',
          customerName: o.shippingAddress?.fullName || 'Online Customer',
          customerPhone: o.shippingAddress?.phone || '',
          date: new Date(o.createdAt).toISOString().split('T')[0],
          amountDue: round2(Number(o.total) || 0),
          summary: (o.items || []).map((i: any) => i.name).slice(0, 2).join(', '),
        });
      }
    }

    for (const s of allStitchingOrders as any[]) {
      const notBilled = !s.posInvoiceNumber;
      const isAccepted = !['Pending', 'Rejected'].includes(s.approvalStatus || 'Accepted');
      const due = Number(s.balanceDue) || 0;
      if (notBilled && isAccepted && due > 0) {
        unpaidItems.push({
          id: String(s._id),
          refNumber: s.stitchingOrderNumber,
          source: 'Stitching Balance',
          customerName: s.customerName || 'Atelier Client',
          customerPhone: s.customerPhone || '',
          date: s.date || new Date(s.createdAt).toISOString().split('T')[0],
          amountDue: round2(due),
          summary: s.categoryName || 'Bespoke Stitching',
        });
      }
    }

    unpaidItems.sort((a, b) => b.amountDue - a.amountDue);
    const totalUnpaidDues = round2(unpaidItems.reduce((s, x) => s + x.amountDue, 0));

    // =========================================================================
    // 4. STITCHING ATELIER & TAILOR PROFIT REPORT
    // =========================================================================
    const acceptedStitching = stitchingInPeriod.filter(
      (s: any) => !['Pending', 'Rejected'].includes(s.approvalStatus || 'Accepted')
    );
    const todayStr = now.toISOString().split('T')[0];

    const stitchCatMap = new Map<string, { category: string; orders: number; chargeTotal: number }>();
    const tailorMap = new Map<string, { tailor: string; orders: number; completed: number; pending: number; payout: number }>();

    let stitchCompleted = 0;
    let stitchInProgress = 0;
    let stitchOverdue = 0;

    for (const s of acceptedStitching as any[]) {
      const isDone = s.status === 'Dispatched' || s.status === 'Delivered';
      if (isDone) stitchCompleted += 1;
      else {
        stitchInProgress += 1;
        if (s.estimatedDispatchDate && s.estimatedDispatchDate < todayStr) {
          stitchOverdue += 1;
        }
      }

      const cat = s.categoryName || 'Custom Stitching';
      const catEntry = stitchCatMap.get(cat) || { category: cat, orders: 0, chargeTotal: 0 };
      catEntry.orders += 1;
      catEntry.chargeTotal = round2(catEntry.chargeTotal + (Number(s.stitchingCharge) || 0));
      stitchCatMap.set(cat, catEntry);

      const tailor = s.assignedTailor || 'Murugalakshmi';
      const tEntry = tailorMap.get(tailor) || { tailor, orders: 0, completed: 0, pending: 0, payout: 0 };
      tEntry.orders += 1;
      if (isDone) tEntry.completed += 1;
      else tEntry.pending += 1;
      tailorMap.set(tailor, tEntry);
    }

    for (const tc of tailorCosts as any[]) {
      const worker = tc.workerName || tc.workerType || 'Tailor';
      const tEntry = tailorMap.get(worker) || { tailor: worker, orders: 0, completed: 0, pending: 0, payout: 0 };
      tEntry.payout = round2(tEntry.payout + (Number(tc.totalAmount) || 0));
      tailorMap.set(worker, tEntry);
    }

    const websiteStitchingAll = allStitchingOrders.filter(
      (s: any) => s.source === 'website' || ['Pending', 'Rejected'].includes(s.approvalStatus || '')
    );
    const websiteStitchingCounts = {
      pending: websiteStitchingAll.filter((s: any) => s.approvalStatus === 'Pending').length,
      accepted: websiteStitchingAll.filter((s: any) => (s.approvalStatus || 'Accepted') === 'Accepted').length,
      rejected: websiteStitchingAll.filter((s: any) => s.approvalStatus === 'Rejected').length,
    };

    const stitchingNetProfit = round2(posStitchingRevenue - tailorCostExpense);

    // =========================================================================
    // 5. INVENTORY, BEST-SELLERS & RESELLER STOCK REPORT
    // =========================================================================
    let totalStockUnits = 0;
    let totalRetailValue = 0;
    let totalCostValue = 0;
    const lowStockProducts: Array<{
      id: string;
      name: string;
      sku: string;
      category: string;
      stock: number;
      threshold: number;
      price: number;
    }> = [];

    for (const p of allProducts as any[]) {
      if (String(p.slug || '').toLowerCase() === 'testing' || Number(p.price) <= 1) continue;
      const qty = Math.max(0, Number(p.stock) || 0);
      const price = Math.max(0, Number(p.price) || 0);
      const cost = Math.max(0, Number(p.costPrice) || 0);
      const threshold = Math.max(1, Number(p.lowStockThreshold) || 3);

      totalStockUnits += qty;
      totalRetailValue += qty * price;
      totalCostValue += qty * cost;

      if (qty <= threshold) {
        lowStockProducts.push({
          id: String(p._id),
          name: p.name,
          sku: p.sku || '',
          category: (p.category as any)?.name || 'Uncategorized',
          stock: qty,
          threshold,
          price,
        });
      }
    }
    lowStockProducts.sort((a, b) => a.stock - b.stock);

    // Top Selling Products (Online + POS Product Bills)
    const productSalesMap = new Map<string, { name: string; sku: string; unitsSold: number; revenue: number }>();
    for (const o of validOrders as any[]) {
      for (const item of o.items || []) {
        const key = String(item.name || '').trim().toLowerCase();
        if (!key || key === 'testing') continue;
        const entry = productSalesMap.get(key) || { name: item.name, sku: item.sku || '', unitsSold: 0, revenue: 0 };
        entry.unitsSold += Number(item.quantity) || 1;
        entry.revenue = round2(entry.revenue + (Number(item.price) || 0) * (Number(item.quantity) || 1));
        productSalesMap.set(key, entry);
      }
    }
    for (const b of activeBills as any[]) {
      if (isStitchingBill(b)) continue;
      for (const item of b.items || []) {
        if (item.itemType === 'stitching') continue;
        const key = String(item.name || '').trim().toLowerCase();
        if (!key) continue;
        const entry = productSalesMap.get(key) || { name: item.name, sku: item.sku || '', unitsSold: 0, revenue: 0 };
        entry.unitsSold += Number(item.quantity) || 1;
        entry.revenue = round2(entry.revenue + (Number(item.lineTotal) || 0));
        productSalesMap.set(key, entry);
      }
    }
    const topSellingProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 12);

    // Reseller Stock Report (all Reseller purchases)
    const resellerItems: Array<{
      purchaseId: string;
      purchaseDate: string;
      dealerName: string;
      itemName: string;
      purchasedQty: number;
      soldQty: number;
      remainingQty: number;
      unitCost: number;
      totalCost: number;
    }> = [];
    for (const p of allPurchases as any[]) {
      if (p.purchaseType !== 'Reseller') continue;
      for (const item of p.items || []) {
        const purchasedQty = Number(item.quantity) || 0;
        const soldQty = Number(item.soldQuantity) || 0;
        resellerItems.push({
          purchaseId: String(p._id),
          purchaseDate: p.purchaseDate || '',
          dealerName: p.dealerName || 'Reseller',
          itemName: item.sareeName || 'Item',
          purchasedQty,
          soldQty,
          remainingQty: Math.max(0, purchasedQty - soldQty),
          unitCost: round2(Number(item.unitPrice) || 0),
          totalCost: round2(Number(item.lineTotal) || 0),
        });
      }
    }

    // =========================================================================
    // 6. GST / INVOICE REGISTER + CUSTOMER & LEAD CONVERSION
    // =========================================================================
    const invoiceRegister: Array<{
      date: string;
      refNumber: string;
      channel: 'Online Order' | 'POS Product' | 'POS Stitching';
      customerName: string;
      customerPhone: string;
      subtotal: number;
      tax: number;
      total: number;
      paymentMethod: string;
      status: string;
    }> = [];

    for (const o of validOrders as any[]) {
      invoiceRegister.push({
        date: new Date(o.createdAt).toISOString().split('T')[0],
        refNumber: o.orderNumber,
        channel: 'Online Order',
        customerName: o.shippingAddress?.fullName || 'Customer',
        customerPhone: o.shippingAddress?.phone || '',
        subtotal: round2(Number(o.subtotal) || 0),
        tax: round2(Number(o.tax) || 0),
        total: round2(Number(o.total) || 0),
        paymentMethod: o.paymentMethod === 'cod' ? 'COD' : 'Online',
        status: o.paymentStatus || 'Pending',
      });
    }
    for (const b of activeBills as any[]) {
      invoiceRegister.push({
        date: new Date(b.createdAt).toISOString().split('T')[0],
        refNumber: b.invoiceNumber,
        channel: isStitchingBill(b) ? 'POS Stitching' : 'POS Product',
        customerName: b.customerName || 'Walk-in',
        customerPhone: b.customerPhone || '',
        subtotal: round2(Number(b.subtotal) || 0),
        tax: round2(Number(b.taxAmount) || 0),
        total: round2(Number(b.grandTotal) || 0),
        paymentMethod: b.paymentMethod || 'Cash',
        status: b.paymentStatus || 'Paid',
      });
    }
    invoiceRegister.sort((a, b) => (a.date < b.date ? 1 : -1));

    // Top Repeat Customers (across Online + POS in selected period)
    const customerSpendMap = new Map<string, { name: string; phone: string; orders: number; totalSpend: number }>();
    const addCustomerSpend = (name: string, phone: string, amount: number) => {
      const key = (phone ? phone.replace(/\D/g, '').slice(-10) : '') || name.trim().toLowerCase();
      if (!key) return;
      const existing = customerSpendMap.get(key) || { name: name || 'Customer', phone: phone || '', orders: 0, totalSpend: 0 };
      existing.orders += 1;
      existing.totalSpend = round2(existing.totalSpend + amount);
      if (!existing.phone && phone) existing.phone = phone;
      customerSpendMap.set(key, existing);
    };
    for (const o of validOrders as any[]) {
      addCustomerSpend(o.shippingAddress?.fullName || 'Online Customer', o.shippingAddress?.phone || '', Number(o.total) || 0);
    }
    for (const b of activeBills as any[]) {
      addCustomerSpend(b.customerName || 'Walk-in Customer', b.customerPhone || '', Number(b.grandTotal) || 0);
    }
    const topCustomers = Array.from(customerSpendMap.values())
      .sort((a, b) => b.totalSpend - a.totalSpend)
      .slice(0, 10);

    const enquiryStatusCounts = {
      total: enquiriesInPeriod.length,
      New: enquiriesInPeriod.filter((e: any) => e.status === 'New').length,
      'In Progress': enquiriesInPeriod.filter((e: any) => e.status === 'In Progress').length,
      Contacted: enquiriesInPeriod.filter((e: any) => e.status === 'Contacted').length,
      Converted: enquiriesInPeriod.filter((e: any) => e.status === 'Converted').length,
      Closed: enquiriesInPeriod.filter((e: any) => e.status === 'Closed').length,
    };

    sendSuccess(res, 'Executive reports generated successfully', {
      period: {
        range,
        from: fromDateStr,
        to: toDateStr,
      },
      pnl: {
        totalRevenue,
        onlineOrdersRevenue: round2(onlineOrdersRevenue),
        posProductRevenue: round2(posProductRevenue),
        posStitchingRevenue: round2(posStitchingRevenue),
        collectedRevenue: round2(onlineOrdersCollected + posCollected),
        unpaidInPeriod: round2(posPending),
        totalExpenses,
        dressPurchaseExpense: round2(dressPurchaseExpense),
        wholesalePurchaseTotal: round2(wholesalePurchaseTotal),
        resellerPurchaseTotal: round2(resellerPurchaseTotal),
        tailorCostExpense: round2(tailorCostExpense),
        otherExpenseTotal: round2(otherExpenseTotal),
        otherExpenseByCategory: Array.from(otherExpenseByCategoryMap.entries())
          .map(([category, amount]) => ({ category, amount: round2(amount) }))
          .sort((a, b) => b.amount - a.amount),
        netProfit,
        profitMarginPct,
        monthlyTrend,
      },
      cashTally: {
        paymentModes,
        channels: [
          { channel: 'Website Online Orders', count: validOrders.length, amount: round2(onlineOrdersRevenue) },
          {
            channel: 'POS Product Bills',
            count: activeBills.filter((b: any) => !isStitchingBill(b)).length,
            amount: round2(posProductRevenue),
          },
          {
            channel: 'POS Stitching Bills',
            count: activeBills.filter((b: any) => isStitchingBill(b)).length,
            amount: round2(posStitchingRevenue),
          },
        ],
      },
      unpaidDues: {
        totalDue: totalUnpaidDues,
        count: unpaidItems.length,
        items: unpaidItems,
      },
      stitching: {
        stitchingRevenue: round2(posStitchingRevenue),
        tailorCostExpense: round2(tailorCostExpense),
        stitchingNetProfit,
        marginPct: posStitchingRevenue > 0 ? round2((stitchingNetProfit / posStitchingRevenue) * 100) : 0,
        totalOrders: acceptedStitching.length,
        completed: stitchCompleted,
        inProgress: stitchInProgress,
        overdue: stitchOverdue,
        websiteRequests: websiteStitchingCounts,
        byCategory: Array.from(stitchCatMap.values()).sort((a, b) => b.chargeTotal - a.chargeTotal),
        byTailor: Array.from(tailorMap.values()).sort((a, b) => b.orders - a.orders),
      },
      inventory: {
        totalActiveProducts: allProducts.filter((p: any) => String(p.slug || '').toLowerCase() !== 'testing' && Number(p.price) > 1).length,
        totalStockUnits,
        totalRetailValue: round2(totalRetailValue),
        totalCostValue: round2(totalCostValue),
        lowStockCount: lowStockProducts.length,
        lowStockProducts,
        topSellingProducts,
        resellerSummary: {
          totalPurchasedQty: resellerItems.reduce((s, r) => s + r.purchasedQty, 0),
          totalSoldQty: resellerItems.reduce((s, r) => s + r.soldQty, 0),
          totalRemainingQty: resellerItems.reduce((s, r) => s + r.remainingQty, 0),
          totalPurchaseCost: round2(resellerItems.reduce((s, r) => s + r.totalCost, 0)),
        },
        resellerItems,
      },
      gstAndLeads: {
        totalTaxableValue: round2(invoiceRegister.reduce((s, i) => s + i.subtotal, 0)),
        totalGstCollected: round2(onlineGst + posGst),
        totalInvoiceValue: round2(invoiceRegister.reduce((s, i) => s + i.total, 0)),
        voidedBillsCount: voidedBills.length,
        invoiceRegister,
        totalRegisteredCustomers: allCustomers.length,
        newSignupsInPeriod: newCustomersInPeriod.length,
        topCustomers,
        enquiryStatusCounts,
        enquiryConversionRate:
          enquiryStatusCounts.total > 0
            ? round2((enquiryStatusCounts.Converted / enquiryStatusCounts.total) * 100)
            : 0,
      },
    });
  } catch (error) {
    next(error);
  }
};
