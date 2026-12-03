import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  LogIn,
  LogOut,
  QrCode,
  ShieldCheck,
  Star,
  Wifi,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  MenuItemRecord,
  OrderRecord,
  PaymentRecord,
  RestaurantConfig,
  ReviewRecord,
  TableRecord,
} from '../../types';

interface ManagerDashboardProps {
  user: User | null;
  isAdmin: boolean;
  isSyncing: boolean;
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  menuItems: MenuItemRecord[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  reviews: ReviewRecord[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onSaveSettings: (next: Omit<RestaurantConfig, 'id'>) => Promise<void>;
  onToggleItemAvailability: (item: MenuItemRecord) => Promise<void>;
  onOpenGuestTable: (tableId: string) => void;
  onToast: (msg: string) => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  user,
  isAdmin,
  isSyncing,
  restaurant,
  tables,
  menuItems,
  orders,
  payments,
  reviews,
  onSignIn,
  onSignOut,
  onSeedCatalog,
  onSaveSettings,
  onToggleItemAvailability,
  onOpenGuestTable,
  onToast,
}) => {
  const [section, setSection] = useState<'analytics' | 'qr' | 'menu'>('analytics');
  const [copiedTable, setCopiedTable] = useState<string | null>(null);

  // Settings form state
  const [wifiSsid, setWifiSsid] = useState(restaurant.wifiSsid);
  const [wifiPassword, setWifiPassword] = useState(restaurant.wifiPassword);
  const [loyaltyGoal, setLoyaltyGoal] = useState(restaurant.loyaltyGoal);
  const [loyaltyRewardText, setLoyaltyRewardText] = useState(restaurant.loyaltyRewardText);

  const totalRevenue = useMemo(() => {
    const paidSum = payments.reduce((sum, p) => sum + p.amount, 0);
    const activeSum = orders
      .filter((o) => o.status !== 'paid')
      .reduce((sum, o) => sum + o.subtotal, 0);
    return paidSum + activeSum;
  }, [payments, orders]);

  const totalTips = useMemo(
    () => payments.reduce((sum, p) => sum + p.tipAmount, 0),
    [payments]
  );

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 5.0;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews]);

  const stationChartData = useMemo(() => {
    const counts = { Grill: 0, Fry: 0, Bar: 0 };
    const revenue = { Grill: 0, Fry: 0, Bar: 0 };
    orders.forEach((order) => {
      order.items.forEach((item) => {
        const key =
          item.station === 'grill' ? 'Grill' : item.station === 'fry' ? 'Fry' : 'Bar';
        counts[key] += item.quantity;
        revenue[key] += item.unitPrice * item.quantity;
      });
    });
    return [
      { station: 'Grill', items: counts.Grill, revenue: revenue.Grill },
      { station: 'Fry', items: counts.Fry, revenue: revenue.Fry },
      { station: 'Bar', items: counts.Bar, revenue: revenue.Bar },
    ];
  }, [orders]);

  const paymentBreakdown = useMemo(() => {
    const map: Record<string, number> = { upi: 0, card: 0, cash: 0, bank: 0 };
    payments.forEach((p) => {
      map[p.method] = (map[p.method] ?? 0) + p.amount;
    });
    return [
      { label: 'Google Pay / UPI', amount: map.upi },
      { label: 'Card', amount: map.card },
      { label: 'Cash', amount: map.cash },
      { label: 'Bank transfer', amount: map.bank },
    ];
  }, [payments]);

  const buildTableUrl = (t: TableRecord) => {
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    return `${base}/?view=guest&table=${t.id}&token=${t.qrToken}`;
  };

  const handleCopyQrLink = async (t: TableRecord) => {
    const url = buildTableUrl(t);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard fallback
    }
    setCopiedTable(t.id);
    onToast(`QR menu link copied for ${t.label}`);
    window.setTimeout(() => setCopiedTable(null), 2000);
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      name: restaurant.name,
      wifiSsid: wifiSsid.trim() || restaurant.wifiSsid,
      wifiPassword: wifiPassword.trim() || restaurant.wifiPassword,
      currency: restaurant.currency,
      currencySymbol: restaurant.currencySymbol,
      taxRate: restaurant.taxRate,
      loyaltyGoal: Math.max(50, Number(loyaltyGoal) || 500),
      loyaltyRewardText: loyaltyRewardText.trim() || restaurant.loyaltyRewardText,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Manager Auth Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Manager Dashboard &amp; QR Codes</h1>
          <p className="text-sm text-[#67625D]">
            Live revenue analytics, table QR generator, guest reviews, and catalog controls.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          {user ? (
            <>
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#E6E1DA] text-xs text-[#171514]">
                <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                <span className="truncate max-w-[180px]">{user.email}</span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={onSeedCatalog}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7D1D34] text-white text-xs font-semibold hover:bg-[#631528] transition-colors min-h-[38px] whitespace-nowrap"
                >
                  <Database className="w-3.5 h-3.5" />
                  {isSyncing ? 'Syncing...' : 'Sync Catalog to DB'}
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E1DA] text-xs font-semibold text-[#57524D] hover:text-[#171514] min-h-[38px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#171514] text-white text-xs font-semibold hover:bg-[#2F2B28] transition-colors min-h-[40px]"
            >
              <LogIn className="w-4 h-4" />
              Manager Sign In (Google)
            </button>
          )}
        </div>
      </div>

      {/* Sub-Section Switcher */}
      <div className="flex items-center gap-1.5 bg-white border border-[#E6E1DA] p-1 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSection('analytics')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            section === 'analytics'
              ? 'bg-[#171514] text-white'
              : 'text-[#67625D] hover:text-[#171514]'
          }`}
        >
          Analytics &amp; Reviews
        </button>
        <button
          type="button"
          onClick={() => setSection('qr')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            section === 'qr'
              ? 'bg-[#171514] text-white'
              : 'text-[#67625D] hover:text-[#171514]'
          }`}
        >
          <QrCode className="w-4 h-4" />
          Table QR Codes
        </button>
        <button
          type="button"
          onClick={() => setSection('menu')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            section === 'menu'
              ? 'bg-[#171514] text-white'
              : 'text-[#67625D] hover:text-[#171514]'
          }`}
        >
          Menu &amp; Wi-Fi
        </button>
      </div>

      {/* TAB 1: ANALYTICS & REVIEWS */}
      {section === 'analytics' && (
        <div className="space-y-6">
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-1">
              <p className="text-xs font-medium text-[#67625D]">Today&apos;s Gross Volume</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
                {restaurant.currencySymbol}
                {totalRevenue.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-[#15803D] font-mono tabular-nums">
                +{restaurant.currencySymbol}
                {totalTips.toLocaleString('en-IN')} staff tips
              </p>
            </div>

            <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-1">
              <p className="text-xs font-medium text-[#67625D]">Active Dining Tables</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
                {tables.filter((t) => t.status !== 'free').length} / {tables.length}
              </p>
              <p className="text-xs text-[#67625D]">
                {orders.filter((o) => o.status !== 'paid').length} open kitchen tickets
              </p>
            </div>

            <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-1">
              <p className="text-xs font-medium text-[#67625D]">Settled Table Bills</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
                {payments.length}
              </p>
              <p className="text-xs text-[#67625D]">
                Avg split{' '}
                {payments.length > 0
                  ? (
                      payments.reduce((s, p) => s + p.splitCount, 0) / payments.length
                    ).toFixed(1)
                  : '2.0'}{' '}
                ways
              </p>
            </div>

            <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-1">
              <p className="text-xs font-medium text-[#67625D]">Guest Meal Rating</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
                {avgRating} / 5.0
              </p>
              <p className="text-xs text-[#67625D]">
                From {reviews.length} verified table reviews
              </p>
            </div>
          </div>

          {/* Charts + Payment Mix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <section className="lg:col-span-7 bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#171514]">
                    Revenue by Kitchen Station
                  </h2>
                  <p className="text-xs text-[#67625D]">
                    Live ticket sales across Grill, Fry, and Bar
                  </p>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stationChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFECE7" vertical={false} />
                    <XAxis
                      dataKey="station"
                      tick={{ fill: '#57524D', fontSize: 12 }}
                      axisLine={{ stroke: '#E6E1DA' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#57524D', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${restaurant.currencySymbol}${v}`}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [
                        `${restaurant.currencySymbol}${Number(val).toLocaleString('en-IN')}`,
                        'Revenue',
                      ]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E6E1DA',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="revenue" fill="#7D1D34" radius={[8, 8, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="lg:col-span-5 bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div>
                <h2 className="text-base font-semibold text-[#171514]">Payment Method Mix</h2>
                <p className="text-xs text-[#67625D]">Split &amp; Pay settlements by tender</p>
              </div>

              <div className="space-y-4">
                {paymentBreakdown.map((row) => {
                  const paidTotal = Math.max(
                    1,
                    payments.reduce((s, p) => s + p.amount, 0)
                  );
                  const pct = Math.round((row.amount / paidTotal) * 100);
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-[#171514]">{row.label}</span>
                        <span className="font-mono tabular-nums text-[#57524D]">
                          {restaurant.currencySymbol}
                          {row.amount.toLocaleString('en-IN')} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#F1EFEA] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#171514] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[#78716C] border-t border-[#F0ECE6] pt-3">
                Receipt emails are stored in an isolated admin-only collection for guest privacy.
              </p>
            </section>
          </div>

          {/* Live Guest Reviews */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#171514]">Recent Guest Meal Reviews</h2>
              <span className="text-xs font-mono text-[#78716C] tabular-nums">
                {reviews.length} total
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {reviews.slice(0, 6).map((rev) => (
                <article
                  key={rev.id}
                  className="p-4 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-semibold text-[#171514]">
                      Table {rev.tableNumber.replace('T', '')}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= rev.rating
                              ? 'text-[#EAB308] fill-[#EAB308]'
                              : 'text-[#D6D1CA]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-[#44403C] leading-relaxed">
                    {rev.comment || 'Rated meal without additional comment.'}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: TABLE QR CODE GENERATOR */}
      {section === 'qr' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-sm text-[#67625D]">
              Each table has a unique QR token. Scan or open any table link to launch its no-login mobile menu.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {tables.map((t) => {
              const url = buildTableUrl(t);
              const isCopied = copiedTable === t.id;
              return (
                <article
                  key={t.id}
                  className="bg-white border border-[#E6E1DA] rounded-2xl p-5 flex flex-col items-center text-center gap-4"
                >
                  <div>
                    <p className="text-xs font-mono text-[#78716C]">{t.tableNumber}</p>
                    <h3 className="text-base font-bold text-[#171514]">{t.label}</h3>
                  </div>

                  <div className="p-3 bg-white border border-[#EAE5DF] rounded-xl">
                    <QRCodeSVG
                      value={url}
                      size={136}
                      bgColor="#FFFFFF"
                      fgColor="#171514"
                      level="M"
                    />
                  </div>

                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-[#171514]">Scan &amp; order</p>
                    <p className="text-[11px] text-[#78716C]">no app · no login</p>
                  </div>

                  <div className="w-full flex items-center gap-2 pt-2 border-t border-[#F0ECE6]">
                    <button
                      type="button"
                      onClick={() => handleCopyQrLink(t)}
                      className="flex-1 py-2 px-2.5 rounded-lg bg-[#F6F5F3] text-xs font-semibold text-[#171514] inline-flex items-center justify-center gap-1 hover:bg-[#EAE5DF] transition-colors min-h-[38px]"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                      {isCopied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenGuestTable(t.id)}
                      className="flex-1 py-2 px-2.5 rounded-lg bg-[#7D1D34] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#631528] transition-colors min-h-[38px]"
                    >
                      Open
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: MENU CATALOG & GUEST WI-FI CONFIG */}
      {section === 'menu' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Wi-Fi & Loyalty Settings */}
          <section className="lg:col-span-4 bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Wifi className="w-5 h-5 text-[#7D1D34]" />
              <div>
                <h2 className="text-base font-semibold text-[#171514]">Guest Zone Settings</h2>
                <p className="text-xs text-[#67625D]">Wi-Fi credentials &amp; loyalty reward goal</p>
              </div>
            </div>

            <form onSubmit={handleSettingsSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#57524D]">Wi-Fi Network (SSID)</label>
                <input
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  maxLength={64}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[#7D1D34]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#57524D]">Wi-Fi Password</label>
                <input
                  type="text"
                  value={wifiPassword}
                  onChange={(e) => setWifiPassword(e.target.value)}
                  maxLength={64}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[#7D1D34]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#57524D]">Loyalty Reward Goal (pts)</label>
                <input
                  type="number"
                  min={50}
                  max={10000}
                  value={loyaltyGoal}
                  onChange={(e) => setLoyaltyGoal(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[#7D1D34]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#57524D]">Reward Caption</label>
                <input
                  type="text"
                  value={loyaltyRewardText}
                  onChange={(e) => setLoyaltyRewardText(e.target.value)}
                  maxLength={80}
                  className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[#7D1D34]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-[#7D1D34] text-white text-sm font-semibold hover:bg-[#631528] transition-colors min-h-[42px]"
              >
                Save Guest Zone Settings
              </button>
              {!isAdmin && (
                <p className="text-[11px] text-[#78716C]">
                  Sign in with your Manager Google account above to save changes to Firestore.
                </p>
              )}
            </form>
          </section>

          {/* Menu Availability Matrix */}
          <section className="lg:col-span-8 bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4 overflow-x-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#171514]">Menu Catalog &amp; Station Routing</h2>
                <p className="text-xs text-[#67625D]">
                  Toggle live dish availability across all guest QR menus
                </p>
              </div>
              <span className="text-xs font-mono text-[#78716C]">{menuItems.length} dishes</span>
            </div>

            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E1DA] text-xs font-semibold text-[#67625D]">
                  <th className="py-2.5 pr-4">Dish</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Station</th>
                  <th className="py-2.5 px-3 text-right">Base Price</th>
                  <th className="py-2.5 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE6] text-sm">
                {menuItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F7]">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#171514]">{item.name}</p>
                      <p className="text-xs text-[#78716C]">
                        {item.promoBadge ? `${item.promoBadge} · ` : ''}
                        {item.allergens.length > 0 ? item.allergens.join(', ') : 'No major allergens'}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-[#57524D] whitespace-nowrap">{item.category}</td>
                    <td className="py-3 px-3 text-[#57524D] capitalize whitespace-nowrap">
                      {item.station}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-[#171514]">
                      {restaurant.currencySymbol}
                      {item.price}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleItemAvailability(item)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          item.available
                            ? 'bg-[#E9F5EE] text-[#15803D] hover:bg-[#DCF0E4]'
                            : 'bg-[#F3F2F0] text-[#78716C] hover:bg-[#E6E1DA]'
                        }`}
                      >
                        {item.available ? 'Available' : 'Sold out'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
};
