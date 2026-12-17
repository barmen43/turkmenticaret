import React, { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { supabase, fetchAllActiveStocks } from '../lib/supabase';
import {
  BarChart3,
  Users,
  Activity,
  FileText,
  Clock,
  Package,
  Boxes,
  ArrowDownToLine,
  ArrowUpFromLine,
  TrendingUp,
  PieChart,
  Printer,
  Download,
  Search,
} from 'lucide-react';

const REPORT_TABS = [
  { id: 'musteri-listesi', label: 'Müşteri Listesi', icon: Users },
  { id: 'faaliyet-raporu', label: 'Faaliyet Raporu', icon: Activity },
  { id: 'ekstre-cari', label: 'Ekstre Cari', icon: FileText },
  { id: 'gecikme-raporu', label: 'Gecikme Raporu', icon: Clock },
  { id: 'stok-listesi', label: 'Stok Listesi', icon: Package },
  { id: 'envanter', label: 'Envanter', icon: Boxes },
  { id: 'stok-giris', label: 'Stok Giriş Raporu', icon: ArrowDownToLine },
  { id: 'stok-cikis', label: 'Stok Çıkış Raporu', icon: ArrowUpFromLine },
  { id: 'satis-kar', label: 'Satış Kâr', icon: TrendingUp },
  { id: 'envanter-durumu', label: 'Envanter Durumu', icon: PieChart },
];

const formatMoney = (val) =>
  `₺${(Number(val) || 0).toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const cleanDescription = (desc) => {
  if (!desc) return '-';
  const idx = desc.indexOf('||ITEMS:');
  return idx !== -1 ? desc.slice(0, idx).trim() : desc;
};

const parseItemsFromDesc = (desc) => {
  if (!desc) return [];
  const idx = desc.indexOf('||ITEMS:');
  if (idx === -1) return [];
  try {
    const parsed = JSON.parse(desc.slice(idx + 8));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const exportToCsv = (filename, headers, rows) => {
  const escapeCell = (cell) => {
    const str = String(cell ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvLines = [
    headers.map(escapeCell).join(';'),
    ...rows.map((r) => r.map(escapeCell).join(';')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}_${dayjs().format('YYYY-MM-DD')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export default function Reports() {
  const [activeTab, setActiveTab] = useState('musteri-listesi');
  const [startDate, setStartDate] = useState(dayjs().subtract(30, 'day').format('YYYY-MM-DD'));
  const [endDate, setEndDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [stockStatusFilter, setStockStatusFilter] = useState('all');
  const [overdueFilter, setOverdueFilter] = useState('all');
  const [customerBalanceFilter, setCustomerBalanceFilter] = useState('all');

  const { data: reportData, isLoading } = useQuery({
    queryKey: ['reports-all-data'],
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () => {
      const [accountsRes, txRes, stocksList, salesRes, saleItemsRes] = await Promise.all([
        supabase.from('accounts').select('*').order('name'),
        supabase.from('transactions').select('*').order('transaction_date', { ascending: true }),
        fetchAllActiveStocks({ orderBy: 'part_name', ascending: true }),
        supabase.from('sales').select('*').order('created_at', { ascending: false }),
        supabase.from('sale_items').select('*'),
      ]);

      if (accountsRes.error) throw accountsRes.error;
      if (txRes.error) throw txRes.error;
      if (salesRes.error) throw salesRes.error;
      if (saleItemsRes.error) throw saleItemsRes.error;

      return {
        accounts: accountsRes.data || [],
        transactions: txRes.data || [],
        stocks: stocksList || [],
        sales: salesRes.data || [],
        saleItems: saleItemsRes.data || [],
      };
    },
  });

  const accounts = useMemo(() => reportData?.accounts || [], [reportData]);
  const transactions = useMemo(() => reportData?.transactions || [], [reportData]);
  const stocks = useMemo(() => reportData?.stocks || [], [reportData]);
  const sales = useMemo(() => reportData?.sales || [], [reportData]);
  const saleItems = useMemo(() => reportData?.saleItems || [], [reportData]);

  const accountMap = useMemo(() => {
    const map = {};
    for (const a of accounts) map[a.id] = a;
    return map;
  }, [accounts]);

  const stockMap = useMemo(() => {
    const map = {};
    for (const s of stocks) map[s.id] = s;
    return map;
  }, [stocks]);

  const saleMap = useMemo(() => {
    const map = {};
    for (const s of sales) map[s.id] = s;
    return map;
  }, [sales]);

  const categories = useMemo(
    () => [...new Set(stocks.map((s) => s.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr')),
    [stocks]
  );

  const brands = useMemo(
    () => [...new Set(stocks.map((s) => s.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr')),
    [stocks]
  );

  const inDateRange = useCallback((dateStr) => {
    if (!dateStr) return false;
    const d = dayjs(dateStr);
    if (startDate && d.isBefore(dayjs(startDate).startOf('day'))) return false;
    if (endDate && d.isAfter(dayjs(endDate).endOf('day'))) return false;
    return true;
  }, [startDate, endDate]);

  // 1. Müşteri Listesi
  const customerListRows = useMemo(() => {
    const txByAcc = {};
    for (const tx of transactions) {
      if (!txByAcc[tx.account_id]) txByAcc[tx.account_id] = { debit: 0, credit: 0 };
      if (tx.transaction_type === 'Borç') txByAcc[tx.account_id].debit += Number(tx.amount) || 0;
      if (tx.transaction_type === 'Alacak') txByAcc[tx.account_id].credit += Number(tx.amount) || 0;
    }

    return accounts
      .filter((a) => a.account_type === 'Müşteri')
      .map((a) => {
        const totals = txByAcc[a.id] || { debit: 0, credit: 0 };
        const netDebt = totals.debit - totals.credit; // > 0 means customer owes us
        return {
          ...a,
          debit: totals.debit,
          credit: totals.credit,
          netDebt,
        };
      })
      .filter((a) => {
        if (customerBalanceFilter === 'debtors' && a.netDebt <= 0.01) return false;
        if (customerBalanceFilter === 'creditors' && a.netDebt >= -0.01) return false;
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          a.name?.toLowerCase().includes(q) ||
          a.phone?.toLowerCase().includes(q) ||
          a.tax_number?.toLowerCase().includes(q)
        );
      });
  }, [accounts, transactions, customerBalanceFilter, searchTerm]);

  // 2. Faaliyet Raporu
  const activitySummary = useMemo(() => {
    const rangeSales = sales.filter((s) => inDateRange(s.created_at));
    const rangeTx = transactions.filter((t) => inDateRange(t.transaction_date || t.created_at));

    let grossSales = 0;
    let totalReturns = 0;
    let cashSales = 0;
    let cardSales = 0;
    let bankSales = 0;
    let creditSales = 0;

    for (const s of rangeSales) {
      const amt = Number(s.total_amount) || 0;
      if (amt < 0) {
        totalReturns += Math.abs(amt);
      } else {
        grossSales += amt;
        if (s.payment_method === 'Nakit') cashSales += amt;
        else if (s.payment_method === 'Kredi Kartı') cardSales += amt;
        else if (s.payment_method === 'Havale') bankSales += amt;
        else if (s.payment_method === 'Cari Hesaba Yaz') creditSales += amt;
      }
    }

    let customerCollections = 0;
    let supplierPurchases = 0;
    let supplierPayments = 0;
    let directIncome = 0;
    let directExpense = 0;

    for (const tx of rangeTx) {
      const amt = Number(tx.amount) || 0;
      const acc = accountMap[tx.account_id];
      if (!tx.account_id) {
        if (tx.transaction_type === 'Alacak') directIncome += amt;
        else if (tx.transaction_type === 'Borç') directExpense += amt;
      } else if (acc?.account_type === 'Müşteri') {
        if (tx.transaction_type === 'Alacak') customerCollections += amt;
      } else if (acc?.account_type === 'Tedarikçi') {
        if (tx.transaction_type === 'Alacak') supplierPurchases += amt;
        else if (tx.transaction_type === 'Borç') supplierPayments += amt;
      }
    }

    return {
      salesCount: rangeSales.filter((s) => Number(s.total_amount) >= 0).length,
      returnsCount: rangeSales.filter((s) => Number(s.total_amount) < 0).length,
      grossSales,
      totalReturns,
      netSales: grossSales - totalReturns,
      cashSales,
      cardSales,
      bankSales,
      creditSales,
      customerCollections,
      supplierPurchases,
      supplierPayments,
      directIncome,
      directExpense,
      netCashFlow: cashSales + cardSales + bankSales + customerCollections + directIncome - supplierPayments - directExpense - totalReturns,
      recentSales: rangeSales.slice(0, 100),
    };
  }, [sales, transactions, accountMap, inDateRange]);

  // 3. Ekstre Cari
  const accountStatement = useMemo(() => {
    const targetId = selectedAccountId || accounts[0]?.id || '';
    if (!targetId) return { account: null, openingBalance: 0, rows: [], totalDebit: 0, totalCredit: 0, closingBalance: 0 };

    const account = accountMap[targetId];
    const accTx = transactions
      .filter((t) => t.account_id === targetId)
      .sort((a, b) => new Date(a.transaction_date || a.created_at) - new Date(b.transaction_date || b.created_at));

    let openingBalance = 0;
    const rows = [];
    let running = 0;
    let totalDebit = 0;
    let totalCredit = 0;

    const startD = startDate ? dayjs(startDate).startOf('day') : null;
    const endD = endDate ? dayjs(endDate).endOf('day') : null;

    for (const tx of accTx) {
      const txDate = dayjs(tx.transaction_date || tx.created_at);
      const amt = Number(tx.amount) || 0;
      const isDebit = tx.transaction_type === 'Borç';
      const delta = isDebit ? amt : -amt;

      if (startD && txDate.isBefore(startD)) {
        openingBalance += delta;
        running = openingBalance;
        continue;
      }
      if (endD && txDate.isAfter(endD)) {
        continue;
      }

      running += delta;
      if (isDebit) totalDebit += amt;
      else totalCredit += amt;

      rows.push({
        ...tx,
        debit: isDebit ? amt : 0,
        credit: !isDebit ? amt : 0,
        runningBalance: running,
      });
    }

    return {
      account,
      openingBalance,
      rows,
      totalDebit,
      totalCredit,
      closingBalance: running,
    };
  }, [selectedAccountId, accounts, accountMap, transactions, startDate, endDate]);

  // 4. Gecikme Raporu (FIFO vade analizi)
  const overdueRows = useMemo(() => {
    const today = dayjs().startOf('day');
    const customers = accounts.filter((a) => a.account_type === 'Müşteri');
    const list = [];

    for (const cust of customers) {
      let totalBorc = 0;
      let totalAlacak = 0;
      const borcList = [];

      const custTx = transactions.filter((t) => t.account_id === cust.id);
      for (const tx of custTx) {
        if (tx.transaction_type === 'Borç') {
          totalBorc += Number(tx.amount) || 0;
          const due = tx.due_date || dayjs(tx.transaction_date).add(cust.default_due_days || 0, 'day').format('YYYY-MM-DD');
          borcList.push({
            amount: Number(tx.amount) || 0,
            due_date: due,
            tx_date: tx.transaction_date,
          });
        } else if (tx.transaction_type === 'Alacak') {
          totalAlacak += Number(tx.amount) || 0;
        }
      }

      const balance = totalBorc - totalAlacak;
      if (balance <= 0.01) continue;

      let remainingPayment = totalAlacak;
      let maxOverdueDays = -9999;
      let oldestDueDate = null;
      let oldestTxDate = null;

      for (const b of borcList) {
        if (remainingPayment >= b.amount) {
          remainingPayment -= b.amount;
        } else {
          const unpaidPart = b.amount - remainingPayment;
          remainingPayment = 0;
          if (unpaidPart > 0.01) {
            const diff = today.diff(dayjs(b.due_date).startOf('day'), 'day');
            if (diff > maxOverdueDays) {
              maxOverdueDays = diff;
              oldestDueDate = b.due_date;
              oldestTxDate = b.tx_date;
            }
          }
        }
      }

      list.push({
        ...cust,
        balance,
        overdueDays: maxOverdueDays,
        oldestDueDate,
        oldestTxDate,
      });
    }

    return list
      .filter((r) => {
        if (overdueFilter === 'overdue1') return r.overdueDays >= 1;
        if (overdueFilter === 'critical15') return r.overdueDays >= 15;
        if (overdueFilter === 'upcoming') return r.overdueDays <= 0;
        return true;
      })
      .filter((r) => !searchTerm.trim() || r.name?.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => b.overdueDays - a.overdueDays);
  }, [accounts, transactions, overdueFilter, searchTerm]);

  // 5 & 6. Stok Listesi ve Envanter (ortak filtreli)
  const filteredStocks = useMemo(() => {
    return stocks.filter((s) => {
      const qty = Number(s.quantity) || 0;
      if (selectedCategory && s.category !== selectedCategory) return false;
      if (selectedBrand && s.brand !== selectedBrand) return false;
      if (stockStatusFilter === 'critical' && qty >= 5) return false;
      if (stockStatusFilter === 'out' && qty > 0) return false;
      if (stockStatusFilter === 'instock' && qty <= 0) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          s.part_code?.toLowerCase().includes(q) ||
          s.part_name?.toLowerCase().includes(q) ||
          s.brand?.toLowerCase().includes(q) ||
          s.shelf_location?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [stocks, selectedCategory, selectedBrand, stockStatusFilter, searchTerm]);

  const inventoryTotals = useMemo(() => {
    let totalQty = 0;
    let totalBuying = 0;
    let totalSelling = 0;
    for (const s of filteredStocks) {
      const qty = Math.max(0, Number(s.quantity) || 0);
      totalQty += qty;
      totalBuying += qty * (Number(s.buying_price) || 0);
      totalSelling += qty * (Number(s.price) || 0);
    }
    return {
      count: filteredStocks.length,
      totalQty,
      totalBuying,
      totalSelling,
      potentialProfit: totalSelling - totalBuying,
    };
  }, [filteredStocks]);

  // 7. Stok Giriş Raporu
  const stockEntryRows = useMemo(() => {
    const entries = [];

    // Tedarikçi alış işlemleri (||ITEMS: varsa kalem bazlı, yoksa özet satır)
    for (const tx of transactions) {
      const acc = accountMap[tx.account_id];
      if (acc?.account_type !== 'Tedarikçi' || tx.transaction_type !== 'Alacak') continue;
      const dt = tx.transaction_date || tx.created_at;
      if (!inDateRange(dt)) continue;

      const items = parseItemsFromDesc(tx.description);
      if (items.length > 0) {
        items.forEach((item, idx) => {
          entries.push({
            id: `${tx.id}-${item.part_code || 'item'}-${idx}`,
            date: dt,
            source: acc.name,
            type: 'Tedarikçi Alışı',
            part_code: item.part_code || '-',
            part_name: item.part_name || cleanDescription(tx.description),
            quantity: Number(item.quantity) || 0,
            unit_cost: Number(item.unit_price) || 0,
            total: (Number(item.quantity) || 0) * (Number(item.unit_price) || 0),
          });
        });
      } else {
        entries.push({
          id: tx.id,
          date: dt,
          source: acc.name,
          type: 'Fatura / Alış',
          part_code: '-',
          part_name: cleanDescription(tx.description),
          quantity: '-',
          unit_cost: Number(tx.amount) || 0,
          total: Number(tx.amount) || 0,
        });
      }
    }

    // Müşteri İadeleri (stoğa geri girenler)
    for (const item of saleItems) {
      const sale = saleMap[item.sale_id];
      if (!sale || Number(sale.total_amount) >= 0) continue;
      if (!inDateRange(sale.created_at)) continue;
      const st = stockMap[item.stock_id];
      entries.push({
        id: `ret-${item.id}`,
        date: sale.created_at,
        source: sale.account_id ? accountMap[sale.account_id]?.name || 'Müşteri İadesi' : 'Perakende İade',
        type: 'Müşteri İadesi',
        part_code: st?.part_code || '-',
        part_name: st?.part_name || 'Silinmiş Ürün',
        quantity: Number(item.quantity) || 0,
        unit_cost: Number(item.unit_price) || 0,
        total: Number(item.total_price) || 0,
      });
    }

    return entries
      .filter((e) => {
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          e.part_code?.toLowerCase().includes(q) ||
          e.part_name?.toLowerCase().includes(q) ||
          e.source?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [transactions, saleItems, saleMap, stockMap, accountMap, inDateRange, searchTerm]);

  // 8. Stok Çıkış Raporu & 9. Satış Kâr Raporu
  const stockExitAndProfit = useMemo(() => {
    const exitRows = [];
    const profitByProduct = {};

    let totalRevenue = 0;
    let totalCost = 0;
    let totalQtySold = 0;

    for (const item of saleItems) {
      const sale = saleMap[item.sale_id];
      if (!sale || Number(sale.total_amount) < 0) continue;
      if (!inDateRange(sale.created_at)) continue;

      const st = stockMap[item.stock_id];
      const qty = Number(item.quantity) || 0;
      const unitSale = Number(item.unit_price) || 0;
      const rev = Number(item.total_price) || qty * unitSale;
      const unitBuy = Number(st?.buying_price) || 0;
      const cost = qty * unitBuy;
      const profit = rev - cost;

      const row = {
        id: item.id,
        date: sale.created_at,
        saleId: sale.id,
        customerName: sale.account_id ? accountMap[sale.account_id]?.name || 'Cari Müşteri' : 'Perakende',
        paymentMethod: sale.payment_method,
        part_code: st?.part_code || '-',
        part_name: st?.part_name || 'Silinmiş Ürün',
        brand: st?.brand || '-',
        quantity: qty,
        unit_price: unitSale,
        total_price: rev,
      };

      if (
        !searchTerm.trim() ||
        row.part_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        row.part_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        row.customerName.toLowerCase().includes(searchTerm.toLowerCase())
      ) {
        exitRows.push(row);
      }

      const key = item.stock_id || row.part_name;
      if (!profitByProduct[key]) {
        profitByProduct[key] = {
          key,
          part_code: row.part_code,
          part_name: row.part_name,
          brand: row.brand,
          qty: 0,
          revenue: 0,
          cost: 0,
          profit: 0,
          hasBuyingPrice: unitBuy > 0,
        };
      }
      profitByProduct[key].qty += qty;
      profitByProduct[key].revenue += rev;
      profitByProduct[key].cost += cost;
      profitByProduct[key].profit += profit;

      totalQtySold += qty;
      totalRevenue += rev;
      totalCost += cost;
    }

    const profitRows = Object.values(profitByProduct)
      .filter((r) => {
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return r.part_code.toLowerCase().includes(q) || r.part_name.toLowerCase().includes(q);
      })
      .sort((a, b) => b.profit - a.profit);

    return {
      exitRows: exitRows.sort((a, b) => new Date(b.date) - new Date(a.date)),
      profitRows,
      totalQtySold,
      totalRevenue,
      totalCost,
      totalProfit: totalRevenue - totalCost,
      marginPct: totalRevenue > 0 ? ((totalRevenue - totalCost) / totalRevenue) * 100 : 0,
    };
  }, [saleItems, saleMap, stockMap, accountMap, inDateRange, searchTerm]);

  // 10. Envanter Durumu (Kategori & Marka Özeti)
  const inventoryStatus = useMemo(() => {
    let normalCount = 0;
    let criticalCount = 0;
    let outCount = 0;
    let totalQty = 0;
    let totalBuying = 0;
    let totalSelling = 0;

    const byCategory = {};
    const byBrand = {};

    for (const s of stocks) {
      const qty = Number(s.quantity) || 0;
      const posQty = Math.max(0, qty);
      const buyVal = posQty * (Number(s.buying_price) || 0);
      const sellVal = posQty * (Number(s.price) || 0);

      if (qty <= 0) outCount++;
      else if (qty < 5) criticalCount++;
      else normalCount++;

      totalQty += posQty;
      totalBuying += buyVal;
      totalSelling += sellVal;

      const cat = s.category || 'Kategorisiz';
      if (!byCategory[cat]) byCategory[cat] = { name: cat, items: 0, qty: 0, buyVal: 0, sellVal: 0 };
      byCategory[cat].items += 1;
      byCategory[cat].qty += posQty;
      byCategory[cat].buyVal += buyVal;
      byCategory[cat].sellVal += sellVal;

      const br = s.brand || 'Markasız';
      if (!byBrand[br]) byBrand[br] = { name: br, items: 0, qty: 0, buyVal: 0, sellVal: 0 };
      byBrand[br].items += 1;
      byBrand[br].qty += posQty;
      byBrand[br].buyVal += buyVal;
      byBrand[br].sellVal += sellVal;
    }

    return {
      totalItems: stocks.length,
      normalCount,
      criticalCount,
      outCount,
      totalQty,
      totalBuying,
      totalSelling,
      potentialProfit: totalSelling - totalBuying,
      categories: Object.values(byCategory).sort((a, b) => b.sellVal - a.sellVal),
      brands: Object.values(byBrand).sort((a, b) => b.sellVal - a.sellVal),
    };
  }, [stocks]);

  const handleExportCurrentCsv = () => {
    switch (activeTab) {
      case 'musteri-listesi':
        exportToCsv(
          'musteri_listesi',
          ['Müşteri Adı', 'Telefon', 'Vergi No', 'Toplam Borç', 'Toplam Alacak', 'Net Bakiye'],
          customerListRows.map((r) => [r.name, r.phone || '-', r.tax_number || '-', r.debit.toFixed(2), r.credit.toFixed(2), r.netDebt.toFixed(2)])
        );
        break;
      case 'ekstre-cari':
        exportToCsv(
          `ekstre_${accountStatement.account?.name || 'cari'}`,
          ['Tarih', 'Açıklama', 'Ödeme Yöntemi', 'Borç', 'Alacak', 'Bakiye'],
          accountStatement.rows.map((r) => [
            dayjs(r.transaction_date || r.created_at).format('DD.MM.YYYY'),
            cleanDescription(r.description),
            r.payment_method || '-',
            r.debit.toFixed(2),
            r.credit.toFixed(2),
            r.runningBalance.toFixed(2),
          ])
        );
        break;
      case 'gecikme-raporu':
        exportToCsv(
          'gecikme_raporu',
          ['Müşteri', 'Telefon', 'Vade Tarihi', 'Gecikme (Gün)', 'Risk Limiti', 'Kalan Bakiye'],
          overdueRows.map((r) => [
            r.name,
            r.phone || '-',
            r.oldestDueDate ? dayjs(r.oldestDueDate).format('DD.MM.YYYY') : '-',
            r.overdueDays,
            (Number(r.risk_limit) || 0).toFixed(2),
            r.balance.toFixed(2),
          ])
        );
        break;
      case 'stok-listesi':
        exportToCsv(
          'stok_listesi',
          ['Parça Kodu', 'Parça Adı', 'Marka', 'Kategori', 'Raf', 'Miktar', 'Alış Fiyatı', 'Satış Fiyatı'],
          filteredStocks.map((s) => [
            s.part_code,
            s.part_name,
            s.brand || '-',
            s.category || '-',
            s.shelf_location || '-',
            s.quantity,
            (Number(s.buying_price) || 0).toFixed(2),
            (Number(s.price) || 0).toFixed(2),
          ])
        );
        break;
      case 'envanter':
        exportToCsv(
          'envanter_raporu',
          ['Parça Kodu', 'Parça Adı', 'Miktar', 'Birim Alış', 'Birim Satış', 'Toplam Alış', 'Toplam Satış', 'Potansiyel Kâr'],
          filteredStocks.map((s) => {
            const q = Math.max(0, Number(s.quantity) || 0);
            const b = Number(s.buying_price) || 0;
            const p = Number(s.price) || 0;
            return [s.part_code, s.part_name, q, b.toFixed(2), p.toFixed(2), (q * b).toFixed(2), (q * p).toFixed(2), (q * (p - b)).toFixed(2)];
          })
        );
        break;
      case 'stok-giris':
        exportToCsv(
          'stok_giris_raporu',
          ['Tarih', 'Kaynak / Tedarikçi', 'Tür', 'Parça Kodu', 'Açıklama / Parça Adı', 'Miktar', 'Birim Tutar', 'Toplam'],
          stockEntryRows.map((e) => [
            dayjs(e.date).format('DD.MM.YYYY'),
            e.source,
            e.type,
            e.part_code,
            e.part_name,
            e.quantity,
            (Number(e.unit_cost) || 0).toFixed(2),
            (Number(e.total) || 0).toFixed(2),
          ])
        );
        break;
      case 'stok-cikis':
        exportToCsv(
          'stok_cikis_raporu',
          ['Tarih', 'Müşteri', 'Ödeme', 'Parça Kodu', 'Parça Adı', 'Miktar', 'Birim Fiyat', 'Toplam'],
          stockExitAndProfit.exitRows.map((r) => [
            dayjs(r.date).format('DD.MM.YYYY HH:mm'),
            r.customerName,
            r.paymentMethod,
            r.part_code,
            r.part_name,
            r.quantity,
            r.unit_price.toFixed(2),
            r.total_price.toFixed(2),
          ])
        );
        break;
      case 'satis-kar':
        exportToCsv(
          'satis_kar_raporu',
          ['Parça Kodu', 'Parça Adı', 'Marka', 'Satılan Adet', 'Ciro', 'Maliyet', 'Brüt Kâr'],
          stockExitAndProfit.profitRows.map((r) => [
            r.part_code,
            r.part_name,
            r.brand,
            r.qty,
            r.revenue.toFixed(2),
            r.cost.toFixed(2),
            r.profit.toFixed(2),
          ])
        );
        break;
      case 'envanter-durumu':
        exportToCsv(
          'envanter_durumu_kategori',
          ['Kategori', 'Çeşit Sayısı', 'Toplam Adet', 'Alış Değeri', 'Satış Değeri', 'Potansiyel Kâr'],
          inventoryStatus.categories.map((c) => [
            c.name,
            c.items,
            c.qty,
            c.buyVal.toFixed(2),
            c.sellVal.toFixed(2),
            (c.sellVal - c.buyVal).toFixed(2),
          ])
        );
        break;
      default:
        exportToCsv(
          'faaliyet_raporu',
          ['Kalem', 'Tutar'],
          [
            ['Brüt Satışlar', activitySummary.grossSales.toFixed(2)],
            ['İadeler', activitySummary.totalReturns.toFixed(2)],
            ['Net Satışlar', activitySummary.netSales.toFixed(2)],
            ['Müşteri Tahsilatları', activitySummary.customerCollections.toFixed(2)],
            ['Tedarikçi Alışları', activitySummary.supplierPurchases.toFixed(2)],
            ['Tedarikçi Ödemeleri', activitySummary.supplierPayments.toFixed(2)],
          ]
        );
    }
  };

  const activeTabInfo = REPORT_TABS.find((t) => t.id === activeTab);
  const needsDateFilter = ['faaliyet-raporu', 'ekstre-cari', 'stok-giris', 'stok-cikis', 'satis-kar'].includes(activeTab);

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6 no-print">
        <div>
          <h2 className="flex items-center gap-2" style={{ fontSize: '1.8rem', marginBottom: '0.25rem' }}>
            <BarChart3 className="text-primary" size={28} />
            Raporlar Merkezi
          </h2>
          <p className="text-muted">Müşteri, cari ekstre, gecikme, stok, envanter ve satış kârlılık raporları</p>
        </div>
        <div className="flex gap-2">
          <button onClick={handleExportCurrentCsv} className="btn btn-secondary">
            <Download size={18} /> Excel / CSV İndir
          </button>
          <button onClick={() => window.print()} className="btn btn-primary">
            <Printer size={18} /> Yazdır
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div
        className="glass-panel mb-6 no-print"
        style={{ padding: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
      >
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setSearchTerm('');
            }}
            className={`btn ${activeTab === tab.id ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '0.55rem 0.9rem', fontSize: '0.88rem' }}
          >
            <tab.icon size={16} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters Bar */}
      <div
        className="glass-panel mb-6 no-print"
        style={{ padding: '1rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end' }}
      >
        {needsDateFilter && (
          <>
            <div style={{ flex: '1 1 160px' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Başlangıç Tarihi</label>
              <input
                type="date"
                className="form-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div style={{ flex: '1 1 160px' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Bitiş Tarihi</label>
              <input
                type="date"
                className="form-input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '0.5rem 0.75rem', fontSize: '0.8rem' }}
                onClick={() => {
                  const today = dayjs().format('YYYY-MM-DD');
                  setStartDate(today);
                  setEndDate(today);
                }}
              >
                Bugün
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '0.5rem 0.75rem', fontSize: '0.8rem' }}
                onClick={() => {
                  setStartDate(dayjs().subtract(30, 'day').format('YYYY-MM-DD'));
                  setEndDate(dayjs().format('YYYY-MM-DD'));
                }}
              >
                Son 30 Gün
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '0.5rem 0.75rem', fontSize: '0.8rem' }}
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
              >
                Tüm Zamanlar
              </button>
            </div>
          </>
        )}

        {activeTab === 'ekstre-cari' && (
          <div style={{ flex: '2 1 260px' }}>
            <label className="form-label" style={{ fontSize: '0.8rem' }}>Cari Hesap Seçin</label>
            <select
              className="form-input"
              value={selectedAccountId || accounts[0]?.id || ''}
              onChange={(e) => setSelectedAccountId(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.account_type})
                </option>
              ))}
            </select>
          </div>
        )}

        {activeTab === 'musteri-listesi' && (
          <div style={{ flex: '1 1 200px' }}>
            <label className="form-label" style={{ fontSize: '0.8rem' }}>Bakiye Filtresi</label>
            <select
              className="form-input"
              value={customerBalanceFilter}
              onChange={(e) => setCustomerBalanceFilter(e.target.value)}
            >
              <option value="all">Tüm Müşteriler</option>
              <option value="debtors">Sadece Borçlu Müşteriler</option>
              <option value="creditors">Alacaklı / Sıfır Bakiye</option>
            </select>
          </div>
        )}

        {activeTab === 'gecikme-raporu' && (
          <div style={{ flex: '1 1 200px' }}>
            <label className="form-label" style={{ fontSize: '0.8rem' }}>Gecikme Filtresi</label>
            <select
              className="form-input"
              value={overdueFilter}
              onChange={(e) => setOverdueFilter(e.target.value)}
            >
              <option value="all">Tüm Bakiyeli Müşteriler</option>
              <option value="overdue1">Vadesi Geçenler (1+ Gün)</option>
              <option value="critical15">Kritik Gecikme (15+ Gün)</option>
              <option value="upcoming">Vadesi Gelmemiş / Bugün</option>
            </select>
          </div>
        )}

        {(activeTab === 'stok-listesi' || activeTab === 'envanter') && (
          <>
            <div style={{ flex: '1 1 170px' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Kategori</label>
              <select
                className="form-input"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                <option value="">Tüm Kategoriler</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div style={{ flex: '1 1 170px' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Marka</label>
              <select
                className="form-input"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
              >
                <option value="">Tüm Markalar</option>
                {brands.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div style={{ flex: '1 1 170px' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Stok Durumu</label>
              <select
                className="form-input"
                value={stockStatusFilter}
                onChange={(e) => setStockStatusFilter(e.target.value)}
              >
                <option value="all">Tümü</option>
                <option value="instock">Stokta Var (&gt;0)</option>
                <option value="critical">Kritik (&lt;5)</option>
                <option value="out">Tükenen (0)</option>
              </select>
            </div>
          </>
        )}

        {activeTab !== 'faaliyet-raporu' && activeTab !== 'ekstre-cari' && activeTab !== 'envanter-durumu' && (
          <div style={{ flex: '1 1 220px', position: 'relative' }}>
            <label className="form-label" style={{ fontSize: '0.8rem' }}>Arama</label>
            <div style={{ position: 'relative' }}>
              <Search
                size={16}
                style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }}
              />
              <input
                type="text"
                className="form-input"
                style={{ paddingLeft: '2.25rem' }}
                placeholder="Kod, ad veya isim ara..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Report Content */}
      <div className="glass-panel print-area" style={{ padding: '1.5rem' }}>
        <div className="flex justify-between items-center mb-4" style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: '0.75rem' }}>
          <div>
            <h3 style={{ margin: 0 }}>{activeTabInfo?.label}</h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              Rapor Tarihi: {dayjs().format('DD.MM.YYYY HH:mm')}
              {needsDateFilter && (startDate || endDate)
                ? ` | Dönem: ${startDate ? dayjs(startDate).format('DD.MM.YYYY') : 'Başlangıç'} - ${endDate ? dayjs(endDate).format('DD.MM.YYYY') : 'Bugün'}`
                : ''}
            </span>
          </div>
        </div>

        {isLoading ? (
          <p className="text-center text-muted" style={{ padding: '3rem 0' }}>Rapor verileri hazırlanıyor...</p>
        ) : (
          <>
            {/* 1. MÜŞTERİ LİSTESİ */}
            {activeTab === 'musteri-listesi' && (
              <>
                <div className="mb-4 flex flex-wrap gap-4">
                  <div className="badge badge-success" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Toplam Müşteri: {customerListRows.length}
                  </div>
                  <div className="badge badge-danger" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Toplam Alacak (Veresiye): {formatMoney(customerListRows.reduce((s, r) => s + Math.max(0, r.netDebt), 0))}
                  </div>
                </div>
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Müşteri Adı</th>
                        <th>Telefon</th>
                        <th>Vergi Dairesi / No</th>
                        <th style={{ textAlign: 'right' }}>Toplam Borç</th>
                        <th style={{ textAlign: 'right' }}>Toplam Ödeme</th>
                        <th style={{ textAlign: 'right' }}>Net Bakiye</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customerListRows.map((r) => (
                        <tr key={r.id}>
                          <td className="font-bold">{r.name}</td>
                          <td>{r.phone || '-'}</td>
                          <td>{r.tax_office || r.tax_number ? `${r.tax_office || ''} ${r.tax_number || ''}` : '-'}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(r.debit)}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(r.credit)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold', color: r.netDebt > 0.01 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                            {formatMoney(r.netDebt)}
                          </td>
                        </tr>
                      ))}
                      {customerListRows.length === 0 && (
                        <tr><td colSpan={6} className="text-center text-muted">Kayıt bulunamadı.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* 2. FAALİYET RAPORU */}
            {activeTab === 'faaliyet-raporu' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Brüt Satış ({activitySummary.salesCount} İşlem)</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--color-success)' }}>{formatMoney(activitySummary.grossSales)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>İadeler ({activitySummary.returnsCount} İşlem)</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--color-danger)' }}>{formatMoney(activitySummary.totalReturns)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Net Satış Cirosu</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--color-primary)' }}>{formatMoney(activitySummary.netSales)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Müşteri Tahsilatları</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: '#3b82f6' }}>{formatMoney(activitySummary.customerCollections)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Tedarikçi Alışları</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: '#eab308' }}>{formatMoney(activitySummary.supplierPurchases)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Tedarikçi Ödemeleri</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--color-danger)' }}>{formatMoney(activitySummary.supplierPayments)}</div>
                  </div>
                </div>

                <h4 className="mb-3">Ödeme Kanalı Dağılımı</h4>
                <div className="table-container mb-6">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Ödeme Yöntemi / Kalem</th>
                        <th style={{ textAlign: 'right' }}>Tutar</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td>Nakit Satışlar</td><td style={{ textAlign: 'right' }} className="font-bold">{formatMoney(activitySummary.cashSales)}</td></tr>
                      <tr><td>Kredi Kartı (POS) Satışlar</td><td style={{ textAlign: 'right' }} className="font-bold">{formatMoney(activitySummary.cardSales)}</td></tr>
                      <tr><td>Havale / EFT Satışlar</td><td style={{ textAlign: 'right' }} className="font-bold">{formatMoney(activitySummary.bankSales)}</td></tr>
                      <tr><td>Veresiye (Cari Hesaba) Satışlar</td><td style={{ textAlign: 'right' }} className="font-bold">{formatMoney(activitySummary.creditSales)}</td></tr>
                      <tr><td>Doğrudan Kasa Gelirleri</td><td style={{ textAlign: 'right' }} className="font-bold">{formatMoney(activitySummary.directIncome)}</td></tr>
                      <tr><td>Doğrudan Dükkan Giderleri</td><td style={{ textAlign: 'right' }} className="font-bold text-danger">-{formatMoney(activitySummary.directExpense)}</td></tr>
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* 3. EKSTRE CARİ */}
            {activeTab === 'ekstre-cari' && (
              <>
                {accountStatement.account && (
                  <div className="flex flex-wrap gap-4 mb-4">
                    <div className="badge badge-warning" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                      Cari: {accountStatement.account.name} ({accountStatement.account.account_type})
                    </div>
                    <div className="badge badge-success" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                      Devreden Bakiye: {formatMoney(accountStatement.openingBalance)}
                    </div>
                    <div className="badge badge-danger" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                      Dönem Sonu Bakiye: {formatMoney(accountStatement.closingBalance)}
                    </div>
                  </div>
                )}
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Tarih</th>
                        <th>Açıklama</th>
                        <th>Ödeme Yöntemi</th>
                        <th style={{ textAlign: 'right' }}>Borç</th>
                        <th style={{ textAlign: 'right' }}>Alacak</th>
                        <th style={{ textAlign: 'right' }}>Yürüyen Bakiye</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accountStatement.rows.map((r) => (
                        <tr key={r.id}>
                          <td>{dayjs(r.transaction_date || r.created_at).format('DD.MM.YYYY')}</td>
                          <td>{cleanDescription(r.description)}</td>
                          <td>{r.payment_method || '-'}</td>
                          <td style={{ textAlign: 'right', color: r.debit > 0 ? 'var(--color-danger)' : undefined }}>
                            {r.debit > 0 ? formatMoney(r.debit) : '-'}
                          </td>
                          <td style={{ textAlign: 'right', color: r.credit > 0 ? 'var(--color-success)' : undefined }}>
                            {r.credit > 0 ? formatMoney(r.credit) : '-'}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatMoney(r.runningBalance)}</td>
                        </tr>
                      ))}
                      {accountStatement.rows.length === 0 && (
                        <tr><td colSpan={6} className="text-center text-muted">Seçilen dönemde hareket bulunamadı.</td></tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={3} className="font-bold">DÖNEM TOPLAMI</td>
                        <td style={{ textAlign: 'right' }} className="font-bold">{formatMoney(accountStatement.totalDebit)}</td>
                        <td style={{ textAlign: 'right' }} className="font-bold">{formatMoney(accountStatement.totalCredit)}</td>
                        <td style={{ textAlign: 'right' }} className="font-bold text-primary">{formatMoney(accountStatement.closingBalance)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}

            {/* 4. GECİKME RAPORU */}
            {activeTab === 'gecikme-raporu' && (
              <>
                <div className="mb-4 flex flex-wrap gap-4">
                  <div className="badge badge-danger" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Toplam Geciken/Açık Alacak: {formatMoney(overdueRows.reduce((s, r) => s + r.balance, 0))}
                  </div>
                  <div className="badge badge-warning" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Müşteri Sayısı: {overdueRows.length}
                  </div>
                </div>
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Müşteri</th>
                        <th>Telefon</th>
                        <th>En Eski Açık Fatura</th>
                        <th>Vade Tarihi</th>
                        <th style={{ textAlign: 'center' }}>Gecikme</th>
                        <th style={{ textAlign: 'right' }}>Risk Limiti</th>
                        <th style={{ textAlign: 'right' }}>Kalan Bakiye</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overdueRows.map((r) => (
                        <tr key={r.id}>
                          <td className="font-bold">{r.name}</td>
                          <td>{r.phone || '-'}</td>
                          <td>{r.oldestTxDate ? dayjs(r.oldestTxDate).format('DD.MM.YYYY') : '-'}</td>
                          <td>{r.oldestDueDate ? dayjs(r.oldestDueDate).format('DD.MM.YYYY') : '-'}</td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`badge ${r.overdueDays >= 15 ? 'badge-danger' : r.overdueDays >= 1 ? 'badge-warning' : 'badge-success'}`}>
                              {r.overdueDays > 0 ? `${r.overdueDays} Gün Gecikmiş` : r.overdueDays === 0 ? 'Bugün' : `${Math.abs(r.overdueDays)} Gün Kaldı`}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(r.risk_limit)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold', color: 'var(--color-danger)' }}>{formatMoney(r.balance)}</td>
                        </tr>
                      ))}
                      {overdueRows.length === 0 && (
                        <tr><td colSpan={7} className="text-center text-muted">Gecikmiş veya açık bakiye bulunmuyor.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* 5. STOK LİSTESİ */}
            {activeTab === 'stok-listesi' && (
              <>
                <div className="mb-4 flex flex-wrap gap-4">
                  <div className="badge badge-success" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Listelenen Çeşit: {filteredStocks.length}
                  </div>
                  <div className="badge badge-warning" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Toplam Adet: {inventoryTotals.totalQty}
                  </div>
                </div>
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Parça Kodu</th>
                        <th>Parça Adı</th>
                        <th>Marka</th>
                        <th>Kategori</th>
                        <th>Raf</th>
                        <th style={{ textAlign: 'center' }}>Miktar</th>
                        <th style={{ textAlign: 'right' }}>Alış Fiyatı</th>
                        <th style={{ textAlign: 'right' }}>Satış Fiyatı</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStocks.map((s) => (
                        <tr key={s.id}>
                          <td className="font-bold">{s.part_code}</td>
                          <td>{s.part_name}</td>
                          <td>{s.brand || '-'}</td>
                          <td>{s.category || '-'}</td>
                          <td>{s.shelf_location || '-'}</td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`badge ${Number(s.quantity) < 5 ? 'badge-danger' : 'badge-success'}`}>
                              {s.quantity}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(s.buying_price)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatMoney(s.price)}</td>
                        </tr>
                      ))}
                      {filteredStocks.length === 0 && (
                        <tr><td colSpan={8} className="text-center text-muted">Ürün bulunamadı.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* 6. ENVANTER */}
            {activeTab === 'envanter' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Toplam Stok Adedi</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold' }}>{inventoryTotals.totalQty} Adet</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Toplam Envanter Alış Değeri</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: '#3b82f6' }}>{formatMoney(inventoryTotals.totalBuying)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Toplam Envanter Satış Değeri</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--color-success)' }}>{formatMoney(inventoryTotals.totalSelling)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Potansiyel Kâr</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--color-primary)' }}>{formatMoney(inventoryTotals.potentialProfit)}</div>
                  </div>
                </div>

                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Parça Kodu</th>
                        <th>Parça Adı</th>
                        <th style={{ textAlign: 'center' }}>Miktar</th>
                        <th style={{ textAlign: 'right' }}>Birim Alış</th>
                        <th style={{ textAlign: 'right' }}>Birim Satış</th>
                        <th style={{ textAlign: 'right' }}>Toplam Alış</th>
                        <th style={{ textAlign: 'right' }}>Toplam Satış</th>
                        <th style={{ textAlign: 'right' }}>Potansiyel Kâr</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStocks.map((s) => {
                        const qty = Math.max(0, Number(s.quantity) || 0);
                        const buy = Number(s.buying_price) || 0;
                        const sell = Number(s.price) || 0;
                        const totBuy = qty * buy;
                        const totSell = qty * sell;
                        return (
                          <tr key={s.id}>
                            <td className="font-bold">{s.part_code}</td>
                            <td>{s.part_name}</td>
                            <td style={{ textAlign: 'center' }}>{qty}</td>
                            <td style={{ textAlign: 'right' }}>{formatMoney(buy)}</td>
                            <td style={{ textAlign: 'right' }}>{formatMoney(sell)}</td>
                            <td style={{ textAlign: 'right', color: '#3b82f6' }}>{formatMoney(totBuy)}</td>
                            <td style={{ textAlign: 'right', color: 'var(--color-success)' }}>{formatMoney(totSell)}</td>
                            <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatMoney(totSell - totBuy)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* 7. STOK GİRİŞ RAPORU */}
            {activeTab === 'stok-giris' && (
              <>
                <div className="mb-4 flex flex-wrap gap-4">
                  <div className="badge badge-success" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Giriş Kalemi: {stockEntryRows.length}
                  </div>
                  <div className="badge badge-warning" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Toplam Tutar: {formatMoney(stockEntryRows.reduce((s, e) => s + (Number(e.total) || 0), 0))}
                  </div>
                </div>
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Tarih</th>
                        <th>Tedarikçi / Kaynak</th>
                        <th>İşlem Türü</th>
                        <th>Parça Kodu</th>
                        <th>Parça Adı / Açıklama</th>
                        <th style={{ textAlign: 'center' }}>Miktar</th>
                        <th style={{ textAlign: 'right' }}>Birim Tutar</th>
                        <th style={{ textAlign: 'right' }}>Toplam</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stockEntryRows.map((e) => (
                        <tr key={e.id}>
                          <td>{dayjs(e.date).format('DD.MM.YYYY')}</td>
                          <td className="font-bold">{e.source}</td>
                          <td><span className="badge badge-success">{e.type}</span></td>
                          <td>{e.part_code}</td>
                          <td>{e.part_name}</td>
                          <td style={{ textAlign: 'center' }}>{e.quantity}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(e.unit_cost)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatMoney(e.total)}</td>
                        </tr>
                      ))}
                      {stockEntryRows.length === 0 && (
                        <tr><td colSpan={8} className="text-center text-muted">Seçilen dönemde stok giriş kaydı bulunamadı.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* 8. STOK ÇIKIŞ RAPORU */}
            {activeTab === 'stok-cikis' && (
              <>
                <div className="mb-4 flex flex-wrap gap-4">
                  <div className="badge badge-success" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Çıkış Kalemi: {stockExitAndProfit.exitRows.length}
                  </div>
                  <div className="badge badge-warning" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Toplam Adet: {stockExitAndProfit.exitRows.reduce((s, r) => s + r.quantity, 0)}
                  </div>
                  <div className="badge badge-danger" style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}>
                    Toplam Satış Tutarı: {formatMoney(stockExitAndProfit.exitRows.reduce((s, r) => s + r.total_price, 0))}
                  </div>
                </div>
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Tarih</th>
                        <th>Müşteri</th>
                        <th>Ödeme</th>
                        <th>Parça Kodu</th>
                        <th>Parça Adı</th>
                        <th style={{ textAlign: 'center' }}>Miktar</th>
                        <th style={{ textAlign: 'right' }}>Birim Fiyat</th>
                        <th style={{ textAlign: 'right' }}>Toplam</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stockExitAndProfit.exitRows.map((r) => (
                        <tr key={r.id}>
                          <td>{dayjs(r.date).format('DD.MM.YYYY HH:mm')}</td>
                          <td>{r.customerName}</td>
                          <td>{r.paymentMethod}</td>
                          <td className="font-bold">{r.part_code}</td>
                          <td>{r.part_name}</td>
                          <td style={{ textAlign: 'center' }}>{r.quantity}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(r.unit_price)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatMoney(r.total_price)}</td>
                        </tr>
                      ))}
                      {stockExitAndProfit.exitRows.length === 0 && (
                        <tr><td colSpan={8} className="text-center text-muted">Seçilen dönemde stok çıkış kaydı bulunamadı.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* 9. SATIŞ KÂR */}
            {activeTab === 'satis-kar' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Toplam Satış Cirosu</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold' }}>{formatMoney(stockExitAndProfit.totalRevenue)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Toplam Maliyet (Alış)</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: '#eab308' }}>{formatMoney(stockExitAndProfit.totalCost)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Brüt Satış Kârı</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--color-success)' }}>{formatMoney(stockExitAndProfit.totalProfit)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Ortalama Kâr Marjı</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--color-primary)' }}>
                      %{stockExitAndProfit.marginPct.toFixed(1)}
                    </div>
                  </div>
                </div>

                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Parça Kodu</th>
                        <th>Parça Adı</th>
                        <th>Marka</th>
                        <th style={{ textAlign: 'center' }}>Satılan Adet</th>
                        <th style={{ textAlign: 'right' }}>Satış Cirosu</th>
                        <th style={{ textAlign: 'right' }}>Maliyet</th>
                        <th style={{ textAlign: 'right' }}>Brüt Kâr</th>
                        <th style={{ textAlign: 'right' }}>Marj %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stockExitAndProfit.profitRows.map((r) => {
                        const pct = r.revenue > 0 ? (r.profit / r.revenue) * 100 : 0;
                        return (
                          <tr key={r.key}>
                            <td className="font-bold">{r.part_code}</td>
                            <td>
                              {r.part_name}
                              {!r.hasBuyingPrice && (
                                <span className="badge badge-warning" style={{ marginLeft: '0.5rem', fontSize: '0.65rem' }}>
                                  Alış Fiyatı Yok
                                </span>
                              )}
                            </td>
                            <td>{r.brand}</td>
                            <td style={{ textAlign: 'center' }}>{r.qty}</td>
                            <td style={{ textAlign: 'right' }}>{formatMoney(r.revenue)}</td>
                            <td style={{ textAlign: 'right' }}>{formatMoney(r.cost)}</td>
                            <td style={{ textAlign: 'right', fontWeight: 'bold', color: r.profit >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                              {formatMoney(r.profit)}
                            </td>
                            <td style={{ textAlign: 'right' }}>%{pct.toFixed(1)}</td>
                          </tr>
                        );
                      })}
                      {stockExitAndProfit.profitRows.length === 0 && (
                        <tr><td colSpan={8} className="text-center text-muted">Seçilen dönemde satış kaydı bulunamadı.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* 10. ENVANTER DURUMU */}
            {activeTab === 'envanter-durumu' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Toplam Ürün Çeşidi</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 'bold' }}>{inventoryStatus.totalItems}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Normal Stoklu (5+)</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 'bold', color: 'var(--color-success)' }}>{inventoryStatus.normalCount}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Kritik Stok (1-4)</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 'bold', color: '#eab308' }}>{inventoryStatus.criticalCount}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Tükenen (0)</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 'bold', color: 'var(--color-danger)' }}>{inventoryStatus.outCount}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Toplam Alış Değeri</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 'bold', color: '#3b82f6' }}>{formatMoney(inventoryStatus.totalBuying)}</div>
                  </div>
                  <div className="glass-panel" style={{ padding: '1rem' }}>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>Toplam Satış Değeri</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 'bold', color: 'var(--color-success)' }}>{formatMoney(inventoryStatus.totalSelling)}</div>
                  </div>
                </div>

                <h4 className="mb-3">Kategori Bazlı Envanter Dağılımı</h4>
                <div className="table-container mb-6">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Kategori</th>
                        <th style={{ textAlign: 'center' }}>Çeşit</th>
                        <th style={{ textAlign: 'center' }}>Toplam Adet</th>
                        <th style={{ textAlign: 'right' }}>Alış Değeri</th>
                        <th style={{ textAlign: 'right' }}>Satış Değeri</th>
                        <th style={{ textAlign: 'right' }}>Potansiyel Kâr</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventoryStatus.categories.map((c) => (
                        <tr key={c.name}>
                          <td className="font-bold">{c.name}</td>
                          <td style={{ textAlign: 'center' }}>{c.items}</td>
                          <td style={{ textAlign: 'center' }}>{c.qty}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(c.buyVal)}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(c.sellVal)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold', color: 'var(--color-success)' }}>
                            {formatMoney(c.sellVal - c.buyVal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h4 className="mb-3">Marka Bazlı Envanter Dağılımı</h4>
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Marka</th>
                        <th style={{ textAlign: 'center' }}>Çeşit</th>
                        <th style={{ textAlign: 'center' }}>Toplam Adet</th>
                        <th style={{ textAlign: 'right' }}>Alış Değeri</th>
                        <th style={{ textAlign: 'right' }}>Satış Değeri</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventoryStatus.brands.map((b) => (
                        <tr key={b.name}>
                          <td className="font-bold">{b.name}</td>
                          <td style={{ textAlign: 'center' }}>{b.items}</td>
                          <td style={{ textAlign: 'center' }}>{b.qty}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(b.buyVal)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{formatMoney(b.sellVal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
