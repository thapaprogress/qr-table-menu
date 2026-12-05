import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileText, Printer, Star } from 'lucide-react';
import { printZReport } from '../../lib/print';
import { TableOccupancyHeatmap } from './TableOccupancyHeatmap';
import type {
  OrderRecord,
  PaymentRecord,
  RestaurantConfig,
  ReviewRecord,
  TableRecord,
} from '../../types';

interface AdminAnalyticsViewProps {
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  reviews: ReviewRecord[];
  onExportCsv: (
    reportType: 'orders' | 'payments' | 'reviews' | 'zreport',
    customZRows?: { metric: string; value: string; notes: string }[]
  ) => Promise<void>;
  onNavigateFloor?: () => void;
}

export const AdminAnalyticsView: React.FC<AdminAnalyticsViewProps> = ({
  restaurant,
  tables,
  orders,
  payments,
  reviews,
  onExportCsv,
  onNavigateFloor,
}) => {
  const totalRevenue = useMemo(
    () => payments.reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );

  const totalTips = useMemo(
    () => payments.reduce((sum, p) => sum + p.tipAmount, 0),
    [payments]
  );

  const grossSales = useMemo(
    () => orders.reduce((sum, o) => sum + o.subtotal, 0),
    [orders]
  );

  const totalDiscounts = useMemo(
    () => orders.reduce((sum, o) => sum + (o.discountAmount || 0), 0),
    [orders]
  );

  const netSales = Math.max(0, grossSales - totalDiscounts);
  const taxCollected = Math.round(
    (netSales * restaurant.taxRate) / (100 + restaurant.taxRate)
  );

  const avgPrepMinutes = useMemo(() => {
    const bumped = orders.filter((o) => o.bumpedAtMs > o.createdAtMs);
    if (bumped.length === 0) return restaurant.estimatedPrepMinutes;
    const totalMins = bumped.reduce(
      (s, o) => s + Math.max(1, Math.round((o.bumpedAtMs - o.createdAtMs) / 60000)),
      0
    );
    return Math.round(totalMins / bumped.length);
  }, [orders, restaurant.estimatedPrepMinutes]);

  const avgTicket = useMemo(() => {
    if (orders.length === 0) return 0;
    const total = orders.reduce((sum, o) => sum + (o.totalAmount || o.subtotal), 0);
    return Math.round(total / orders.length);
  }, [orders]);

  const activeOrderCount = useMemo(
    () => orders.filter((o) => o.status !== 'paid').length,
    [orders]
  );

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 5.0;
    const sum = reviews.reduce((s, r) => s + r.rating, 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews]);

  const stationRevenueData = useMemo(() => {
    const totals = { grill: 0, fry: 0, bar: 0 };
    orders.forEach((ord) => {
      ord.items.forEach((line) => {
        totals[line.station] += line.unitPrice * line.quantity;
      });
    });
    return [
      { station: 'Grill', revenue: totals.grill },
      { station: 'Fry', revenue: totals.fry },
      { station: 'Bar', revenue: totals.bar },
    ];
  }, [orders]);

  const paymentMix = useMemo(() => {
    const counts: Record<'upi' | 'card' | 'cash' | 'bank', { amount: number; count: number }> = {
      upi: { amount: 0, count: 0 },
      card: { amount: 0, count: 0 },
      cash: { amount: 0, count: 0 },
      bank: { amount: 0, count: 0 },
    };
    payments.forEach((p) => {
      if (counts[p.method]) {
        counts[p.method].amount += p.amount;
        counts[p.method].count += 1;
      }
    });
    const grand = Math.max(
      1,
      Object.values(counts).reduce((a, b) => a + b.amount, 0)
    );
    return [
      { id: 'upi', label: 'Google Pay / UPI', ...counts.upi, pct: Math.round((counts.upi.amount / grand) * 100) },
      { id: 'card', label: 'Card', ...counts.card, pct: Math.round((counts.card.amount / grand) * 100) },
      { id: 'cash', label: 'Cash', ...counts.cash, pct: Math.round((counts.cash.amount / grand) * 100) },
      { id: 'bank', label: 'Bank Transfer', ...counts.bank, pct: Math.round((counts.bank.amount / grand) * 100) },
    ];
  }, [payments]);

  const shiftDate = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const handlePrintZReport = () => {
    printZReport({
      restaurant,
      shiftDate,
      grossSales,
      discounts: totalDiscounts,
      netSales,
      taxCollected,
      totalTips,
      totalCollected: totalRevenue,
      ordersCount: orders.length,
      avgPrepMinutes,
      byMethod: paymentMix.map((m) => ({ label: m.label, amount: m.amount, count: m.count })),
      byStation: stationRevenueData,
    });
  };

  const handleExportZReportCsv = () => {
    const sym = restaurant.currencySymbol;
    const rows = [
      { metric: 'Shift Date', value: shiftDate, notes: restaurant.name },
      { metric: 'Gross Order Sales', value: `${sym}${grossSales}`, notes: `${orders.length} orders` },
      { metric: 'Promo Discounts', value: `-${sym}${totalDiscounts}`, notes: 'Happy hour & coupons' },
      { metric: 'Net Food & Drink Sales', value: `${sym}${netSales}`, notes: 'After discounts' },
      { metric: `Tax Collected (${restaurant.taxRate}%)`, value: `${sym}${taxCollected}`, notes: 'Inclusive GST/Tax' },
      { metric: 'Total Staff Tips', value: `${sym}${totalTips}`, notes: `${payments.length} checkouts` },
      { metric: 'Total Settled Revenue', value: `${sym}${totalRevenue}`, notes: 'All payment methods' },
      { metric: 'Avg Kitchen Prep Time', value: `${avgPrepMinutes} min`, notes: 'Bumped KDS tickets' },
      ...paymentMix.map((m) => ({
        metric: `Payment: ${m.label}`,
        value: `${sym}${m.amount}`,
        notes: `${m.count} transactions (${m.pct}%)`,
      })),
    ];
    void onExportCsv('zreport', rows);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Analytics, Z-Report &amp; Reviews</h1>
          <p className="text-sm text-[#67625D]">
            Live table occupancy heatmap, station revenue, End-of-Day Z-Report, and verified dining ratings.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onExportCsv('orders')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E6E1DA] text-xs font-semibold text-[#171514] hover:border-[#171514] transition-colors min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            Orders CSV
          </button>
          <button
            type="button"
            onClick={() => onExportCsv('payments')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E6E1DA] text-xs font-semibold text-[#171514] hover:border-[#171514] transition-colors min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            Payments CSV
          </button>
          <button
            type="button"
            onClick={() => onExportCsv('reviews')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E6E1DA] text-xs font-semibold text-[#171514] hover:border-[#171514] transition-colors min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            Reviews CSV
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#78716C]">Settled Revenue</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
            {restaurant.currencySymbol}
            {totalRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-[#67625D]">{payments.length} completed checkouts</p>
        </div>

        <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#78716C]">Open Floor Orders</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
            {activeOrderCount}
          </p>
          <p className="text-xs text-[#67625D]">{orders.length} total tickets logged</p>
        </div>

        <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#78716C]">Average Ticket</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
            {restaurant.currencySymbol}
            {avgTicket.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-[#67625D]">Avg prep: {avgPrepMinutes} min</p>
        </div>

        <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#78716C]">Guest Meal Rating</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#171514] flex items-center gap-1.5">
            {avgRating}
            <Star className="w-5 h-5 fill-[#D97706] text-[#D97706]" />
          </p>
          <p className="text-xs text-[#67625D]">Based on {reviews.length} table reviews</p>
        </div>
      </div>

      {/* D3 Table Occupancy & Turnover Floor Heatmap */}
      <TableOccupancyHeatmap
        restaurant={restaurant}
        tables={tables}
        orders={orders}
        payments={payments}
        onNavigateFloor={onNavigateFloor}
      />

      {/* End-of-Day Shift Closeout (Z-Report) */}
      <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0ECE6] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FAF8F5] border border-[#EAE5DF] text-[var(--brand-accent)] flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#171514]">
                End-of-Day Shift Closeout (Z-Report)
              </h2>
              <p className="text-xs text-[#67625D]">
                {shiftDate} · Reconcile cash, card, UPI, taxes, discounts, and staff tip pool
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportZReportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E1DA] bg-white text-xs font-semibold text-[#171514] hover:border-[#171514] min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" />
              Export Z-Report CSV
            </button>
            <button
              type="button"
              onClick={handlePrintZReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#171514] text-white text-xs font-semibold hover:bg-[var(--brand-accent)] transition-colors min-h-[38px]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Z-Report
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EFECE7]">
            <p className="text-[11px] text-[#78716C]">Gross Sales</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#171514] mt-0.5">
              {restaurant.currencySymbol}
              {grossSales.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EFECE7]">
            <p className="text-[11px] text-[#78716C]">Promo Discounts</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#B91C1C] mt-0.5">
              -{restaurant.currencySymbol}
              {totalDiscounts.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EFECE7]">
            <p className="text-[11px] text-[#78716C]">Net Sales</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#171514] mt-0.5">
              {restaurant.currencySymbol}
              {netSales.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EFECE7]">
            <p className="text-[11px] text-[#78716C]">Tax ({restaurant.taxRate}%)</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#57524D] mt-0.5">
              {restaurant.currencySymbol}
              {taxCollected.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EFECE7]">
            <p className="text-[11px] text-[#78716C]">Staff Tip Pool</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#15803D] mt-0.5">
              {restaurant.currencySymbol}
              {totalTips.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EFECE7]">
            <p className="text-[11px] text-[#78716C]">Avg Kitchen Prep</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#171514] mt-0.5">
              {avgPrepMinutes} min
            </p>
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#171514]">Revenue by Kitchen Station</h2>
              <p className="text-xs text-[#78716C]">Order value routed to Grill, Fry, and Bar</p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stationRevenueData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE4" vertical={false} />
                <XAxis
                  dataKey="station"
                  tick={{ fill: '#57524D', fontSize: 12 }}
                  axisLine={{ stroke: '#E6E1DA' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#78716C', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${restaurant.currencySymbol}${v}`}
                />
                <Tooltip
                  formatter={(value) => [
                    `${restaurant.currencySymbol}${Number(value ?? 0).toLocaleString('en-IN')}`,
                    'Revenue',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E6E1DA',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="revenue"
                  fill={restaurant.accentColor}
                  radius={[8, 8, 0, 0]}
                  maxBarSize={64}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#171514]">Payment Method Mix</h2>
            <p className="text-xs text-[#78716C]">Share of completed Split &amp; Pay checkouts</p>
          </div>

          <div className="space-y-4">
            {paymentMix.map((row) => (
              <div key={row.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#171514]">
                    {row.label} ({row.count})
                  </span>
                  <span className="font-mono text-[#57524D] tabular-nums">
                    {restaurant.currencySymbol}
                    {row.amount.toLocaleString('en-IN')} · {row.pct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F1EFEA] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${row.pct}%`,
                      backgroundColor: restaurant.accentColor,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Live Guest Reviews */}
      <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#171514]">Recent Guest Reviews</h2>
          <span className="text-xs font-mono text-[#78716C] tabular-nums">
            {reviews.length} total
          </span>
        </div>

        {reviews.length === 0 ? (
          <p className="text-sm text-[#78716C] py-4">
            No table reviews submitted yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reviews.slice(0, 9).map((rev) => (
              <article
                key={rev.id}
                className="p-4 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#171514]">
                    Table {rev.tableNumber.replace('T', '')}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < rev.rating
                            ? 'fill-[#D97706] text-[#D97706]'
                            : 'text-[#D6D3D1]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-[#44403C] leading-relaxed">
                  {rev.comment || 'Rated meal with no additional note.'}
                </p>
                <p className="text-[11px] font-mono text-[#78716C]">
                  {new Date(rev.createdAtMs).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
