import React, { useMemo, useState } from 'react';
import { Clock, Gamepad2, Globe, Receipt, UtensilsCrossed } from 'lucide-react';
import { GuestMenuView } from './GuestMenuView';
import { GuestOrderTrackerView } from './GuestOrderTrackerView';
import { GuestPayView } from './GuestPayView';
import { GuestZoneView } from './GuestZoneView';
import { LANGUAGE_OPTIONS, UI_STRINGS } from '../../lib/i18n';
import type {
  CartItem,
  DishModifier,
  GuestTab,
  LanguageCode,
  MenuItemRecord,
  OrderItemLine,
  OrderRecord,
  PaymentMethod,
  PortionSize,
  PromoCodeRecord,
  RestaurantConfig,
  TableRecord,
  WaiterCallRecord,
  WaitlistEntryRecord,
} from '../../types';

interface GuestExperienceProps {
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  activeTableId: string;
  activeTab: GuestTab;
  onChangeTab: (tab: GuestTab) => void;
  onSelectTable: (tableId: string) => void;
  menuItems: MenuItemRecord[];
  orders: OrderRecord[];
  waiterCalls: WaiterCallRecord[];
  promoCodes: PromoCodeRecord[];
  waitlist: WaitlistEntryRecord[];
  onSubmitOrder: (
    table: TableRecord,
    cart: CartItem[],
    options?: { orderNote?: string; mergeIntoOrderId?: string }
  ) => Promise<string | null>;
  onCallWaiter: (table: TableRecord, reason: string) => Promise<void>;
  onCompletePayment: (params: {
    order: OrderRecord;
    splitCount: number;
    tipPercent: number;
    method: Exclude<PaymentMethod, 'none'>;
    selectedLineIds?: string[];
    promoCode?: string;
    discountAmount?: number;
  }) => Promise<{
    receiptNumber: string;
    subtotal: number;
    discountAmount: number;
    promoCode: string;
    tipAmount: number;
    totalAmount: number;
    method: Exclude<PaymentMethod, 'none'>;
    items: OrderItemLine[];
    isPartial: boolean;
  } | null>;
  onSendReceipt: (params: {
    orderId: string;
    receiptNumber: string;
    tableNumber: string;
    guestEmail: string;
    subtotal: number;
    tipAmount: number;
    totalAmount: number;
    method: Exclude<PaymentMethod, 'none'>;
  }) => Promise<boolean>;
  onSubmitReview: (params: {
    orderId: string;
    tableNumber: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  onJoinWaitlist: (params: {
    guestName: string;
    partySize: number;
    contactNote: string;
  }) => Promise<string | null | undefined>;
  onClaimReward: (tableId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const GuestExperience: React.FC<GuestExperienceProps> = ({
  restaurant,
  tables,
  activeTableId,
  activeTab,
  onChangeTab,
  onSelectTable,
  menuItems,
  orders,
  waiterCalls,
  promoCodes,
  waitlist,
  onSubmitOrder,
  onCallWaiter,
  onCompletePayment,
  onSendReceipt,
  onSubmitReview,
  onJoinWaitlist,
  onClaimReward,
  onToast,
}) => {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [lang, setLang] = useState<LanguageCode>('en');

  const t = UI_STRINGS[lang];

  const table = useMemo(
    () => tables.find((tbl) => tbl.id === activeTableId) ?? tables[6] ?? tables[0],
    [tables, activeTableId]
  );

  const tableUnpaidOrders = useMemo(
    () => orders.filter((o) => o.tableId === table.id && o.status !== 'paid'),
    [orders, table.id]
  );

  const activeCall = useMemo(
    () => waiterCalls.find((c) => c.tableId === table.id && c.status !== 'resolved'),
    [waiterCalls, table.id]
  );

  const handleAddToCart = (
    menuItem: MenuItemRecord,
    size: PortionSize,
    modifiers: DishModifier[] = [],
    note = '',
    holdCourse = false
  ) => {
    const modSum = modifiers.reduce((s, m) => s + m.price, 0);
    const unitPrice = Math.max(20, menuItem.price + (menuItem.sizes[size] ?? 0) + modSum);
    const modSig = modifiers
      .map((m) => m.id)
      .sort()
      .join(',');
    const cleanNote = note.trim();
    const key = `${menuItem.id}::${size}::${modSig}::${cleanNote}::${holdCourse ? 'hold' : 'now'}`;

    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          key,
          menuItem,
          size,
          quantity: 1,
          unitPrice,
          modifiers,
          note: cleanNote,
          holdCourse,
        },
      ];
    });
  };

  const handleUpdateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const handleSubmitOrder = async (options?: {
    orderNote?: string;
    mergeIntoOrderId?: string;
  }) => {
    const createdId = await onSubmitOrder(table, cart, options);
    if (createdId) {
      setCart([]);
      onChangeTab('track');
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* Guest Storefront Hero Context Strip (CMS-driven) */}
      <div className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center flex-wrap gap-2 text-xs text-[#67625D]">
            <span className="font-semibold text-[var(--brand-accent)]">{table.label}</span>
            <span aria-hidden="true">·</span>
            <span>{table.zone}</span>
            <span aria-hidden="true">·</span>
            <span>{t.noAppNoLogin}</span>
            <span aria-hidden="true">·</span>
            <span>
              {table.seats} {t.seats}
            </span>
            {restaurant.autoConfirmOrders && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#15803D] font-medium">Instant kitchen routing</span>
              </>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#171514] leading-tight">
            {restaurant.heroTitle}
          </h1>
          {restaurant.tagline && (
            <p className="text-sm text-[#67625D] max-w-2xl">{restaurant.tagline}</p>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-2.5 shrink-0">
          {/* Multi-Language Switcher (EN | हिं | ने) */}
          <div
            className="inline-flex items-center gap-0.5 bg-[#F6F5F3] border border-[#E6E1DA] p-1 rounded-xl"
            role="group"
            aria-label="Menu language"
          >
            <Globe className="w-3.5 h-3.5 text-[#78716C] mx-1.5 shrink-0" />
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLang(opt.code)}
                title={opt.label}
                className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors min-h-[32px] ${
                  lang === opt.code
                    ? 'bg-[#171514] text-white'
                    : 'text-[#67625D] hover:text-[#171514]'
                }`}
              >
                {opt.native}
              </button>
            ))}
          </div>

          <select
            value={table.id}
            onChange={(e) => onSelectTable(e.target.value)}
            aria-label="Switch dining table"
            className="text-sm font-medium bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl px-3 py-2 text-[#171514] focus:outline-none focus:border-[var(--brand-accent)] min-h-[40px]"
          >
            {tables.map((tbl) => (
              <option key={tbl.id} value={tbl.id}>
                {tbl.label} ({tbl.zone} · {tbl.seats})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => onChangeTab('menu')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
                activeTab === 'menu'
                  ? 'bg-white text-[#171514] shadow-xs'
                  : 'text-[#67625D] hover:text-[#171514]'
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              {t.menu}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('track')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
                activeTab === 'track'
                  ? 'bg-white text-[#171514] shadow-xs'
                  : 'text-[#67625D] hover:text-[#171514]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {t.track}
              {tableUnpaidOrders.length > 0 && (
                <span className="font-mono text-[11px] text-[var(--brand-accent)]">
                  ({tableUnpaidOrders.length})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('zone')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
                activeTab === 'zone'
                  ? 'bg-white text-[#171514] shadow-xs'
                  : 'text-[#67625D] hover:text-[#171514]'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              {t.zone}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('pay')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
                activeTab === 'pay'
                  ? 'bg-white text-[#171514] shadow-xs'
                  : 'text-[#67625D] hover:text-[#171514]'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              {t.pay}
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'menu' && (
        <GuestMenuView
          restaurant={restaurant}
          table={table}
          lang={lang}
          menuItems={menuItems}
          cart={cart}
          activeOrders={tableUnpaidOrders}
          activeCall={activeCall}
          onAddToCart={handleAddToCart}
          onUpdateCartQty={handleUpdateCartQty}
          onSubmitOrder={handleSubmitOrder}
          onCallWaiter={(reason) => onCallWaiter(table, reason)}
          onNavigateTab={(tab) => onChangeTab(tab === 'order' ? 'track' : tab)}
        />
      )}

      {activeTab === 'track' && (
        <GuestOrderTrackerView
          restaurant={restaurant}
          table={table}
          orders={orders}
          onNavigateTab={onChangeTab}
        />
      )}

      {activeTab === 'zone' && (
        <GuestZoneView
          restaurant={restaurant}
          table={table}
          lang={lang}
          waitlist={waitlist}
          onJoinWaitlist={onJoinWaitlist}
          onClaimReward={() => onClaimReward(table.id)}
          onCopyToast={onToast}
        />
      )}

      {activeTab === 'pay' && (
        <GuestPayView
          restaurant={restaurant}
          table={table}
          unpaidOrders={tableUnpaidOrders}
          promoCodes={promoCodes}
          onCompletePayment={onCompletePayment}
          onSendReceipt={onSendReceipt}
          onSubmitReview={onSubmitReview}
          onNavigateMenu={() => onChangeTab('menu')}
        />
      )}
    </div>
  );
};
