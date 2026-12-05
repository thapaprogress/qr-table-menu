import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  ChefHat,
  Clock,
  Flame,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Utensils,
  X,
} from 'lucide-react';
import { getLocalizedDish, UI_STRINGS } from '../../lib/i18n';
import type {
  CartItem,
  DishModifier,
  LanguageCode,
  MenuCategory,
  MenuItemRecord,
  OrderRecord,
  PortionSize,
  RestaurantConfig,
  TableRecord,
  WaiterCallRecord,
} from '../../types';

interface GuestMenuViewProps {
  restaurant: RestaurantConfig;
  table: TableRecord;
  lang: LanguageCode;
  menuItems: MenuItemRecord[];
  cart: CartItem[];
  activeOrders: OrderRecord[];
  activeCall: WaiterCallRecord | undefined;
  onAddToCart: (
    item: MenuItemRecord,
    size: PortionSize,
    modifiers?: DishModifier[],
    note?: string,
    holdCourse?: boolean
  ) => void;
  onUpdateCartQty: (key: string, delta: number) => void;
  onSubmitOrder: (options?: {
    orderNote?: string;
    mergeIntoOrderId?: string;
  }) => Promise<void>;
  onCallWaiter: (reason: string) => Promise<void>;
  onNavigateTab: (tab: 'menu' | 'order' | 'zone' | 'pay') => void;
}

const CATEGORIES: ('All' | MenuCategory)[] = ['All', 'Starters', 'Mains', 'Desserts', 'Drinks'];

const WAITER_REASONS = [
  'Assistance requested',
  'Water & ice refill',
  'Extra plates & cutlery',
  'Ask about allergens',
  'Ready for Course 2',
];

function DishImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-[#EFECE7] flex flex-col items-center justify-center text-[#7D1D34]/70 gap-1.5">
        <Utensils className="w-6 h-6" />
        <span className="text-[11px] font-medium text-[#67625D] px-2 text-center truncate max-w-full">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover"
    />
  );
}

export const GuestMenuView: React.FC<GuestMenuViewProps> = ({
  restaurant,
  table,
  lang,
  menuItems,
  cart,
  activeOrders,
  activeCall,
  onAddToCart,
  onUpdateCartQty,
  onSubmitOrder,
  onCallWaiter,
  onNavigateTab,
}) => {
  const t = UI_STRINGS[lang];
  const [selectedCategory, setSelectedCategory] = useState<'All' | MenuCategory>('All');
  const [vegOnly, setVegOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSizes, setSelectedSizes] = useState<Record<string, PortionSize>>({});
  const [submitting, setSubmitting] = useState(false);
  const [callingWaiter, setCallingWaiter] = useState(false);
  const [waiterReason, setWaiterReason] = useState(WAITER_REASONS[0]);

  // Order-level kitchen note & Running Tab merge toggle
  const [orderNote, setOrderNote] = useState('');
  const [mergeToRunningTab, setMergeToRunningTab] = useState(true);

  // Dish Customize Modal state
  const [customizingItem, setCustomizingItem] = useState<MenuItemRecord | null>(null);
  const [modalSize, setModalSize] = useState<PortionSize>('M');
  const [modalModifierIds, setModalModifierIds] = useState<string[]>([]);
  const [modalNote, setModalNote] = useState('');
  const [modalHoldCourse, setModalHoldCourse] = useState(false);

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (vegOnly && !item.isVeg) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const localized = getLocalizedDish(item, lang);
        return (
          item.name.toLowerCase().includes(q) ||
          localized.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          localized.description.toLowerCase().includes(q) ||
          item.allergens.some((a) => a.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [menuItems, selectedCategory, vegOnly, searchQuery, lang]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0),
    [cart]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const runningTabOrder = activeOrders[0] ?? null;

  const openCustomizeModal = (item: MenuItemRecord) => {
    setCustomizingItem(item);
    setModalSize(selectedSizes[item.id] ?? 'M');
    setModalModifierIds([]);
    setModalNote('');
    setModalHoldCourse(false);
  };

  const handleConfirmCustomize = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customizingItem) return;
    const chosenModifiers = customizingItem.modifiers.filter((m) =>
      modalModifierIds.includes(m.id)
    );
    onAddToCart(customizingItem, modalSize, chosenModifiers, modalNote, modalHoldCourse);
    setCustomizingItem(null);
  };

  const handleSendOrder = async () => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      await onSubmitOrder({
        orderNote,
        mergeIntoOrderId:
          runningTabOrder && mergeToRunningTab ? runningTabOrder.id : undefined,
      });
      setOrderNote('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBellClick = async () => {
    if (callingWaiter) return;
    setCallingWaiter(true);
    try {
      await onCallWaiter(waiterReason);
    } finally {
      setCallingWaiter(false);
    }
  };

  const getSelectedSize = (itemId: string): PortionSize => selectedSizes[itemId] ?? 'M';

  const getSizePrice = (item: MenuItemRecord, size: PortionSize) =>
    Math.max(20, item.price + (item.sizes[size] ?? 0));

  const statusLabel = (status: OrderRecord['status']) => {
    switch (status) {
      case 'pending':
        return 'Sent to floor staff';
      case 'confirmed':
        return 'Confirmed for kitchen';
      case 'preparing':
        return 'Preparing in kitchen';
      case 'ready':
        return 'Ready to serve';
      case 'served':
        return 'Served at table';
      case 'paid':
        return 'Paid';
    }
  };

  const modalPrice = useMemo(() => {
    if (!customizingItem) return 0;
    const base = getSizePrice(customizingItem, modalSize);
    const modSum = customizingItem.modifiers
      .filter((m) => modalModifierIds.includes(m.id))
      .reduce((s, m) => s + m.price, 0);
    return base + modSum;
  }, [customizingItem, modalSize, modalModifierIds]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left 8 cols: QR Menu Catalog */}
      <div className="lg:col-span-8 space-y-6">
        {/* Category & Search Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              const label = category === 'All' ? t.all : t.categories[category];
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors min-h-[40px] ${
                    active
                      ? 'bg-[#171514] text-white'
                      : 'bg-white text-[#57524D] border border-[#E6E1DA] hover:text-[#171514] hover:border-[#CFC8BE]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setVegOnly((prev) => !prev)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors min-h-[40px] ${
                vegOnly
                  ? 'bg-[#15803D] text-white border-[#15803D]'
                  : 'bg-white text-[#57524D] border-[#E6E1DA] hover:text-[#171514]'
              }`}
            >
              {t.vegOnly}
            </button>
            <div className="relative flex-1 sm:w-52">
              <Search className="w-4 h-4 text-[#8B857E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label="Search menu dishes"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E6E1DA] rounded-lg focus:outline-none focus:border-[var(--brand-accent)] min-h-[40px]"
              />
            </div>
          </div>
        </div>

        {/* Dish List */}
        {filteredItems.length === 0 ? (
          <div className="bg-white border border-[#E6E1DA] rounded-2xl p-10 text-center space-y-2">
            <p className="text-base font-semibold text-[#171514]">No matching dishes</p>
            <p className="text-sm text-[#67625D]">
              Try clearing your search or switching menu categories.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const localized = getLocalizedDish(item, lang);
              const size = getSelectedSize(item.id);
              const price = getSizePrice(item, size);
              const isSoldOut = !item.available || item.stockCount === 0;
              const isLowStock = !isSoldOut && item.stockCount > 0 && item.stockCount <= 6;
              const simpleCartKey = `${item.id}::${size}::::::now`;
              const simpleCartEntry = cart.find((c) => c.key === simpleCartKey);

              return (
                <article
                  key={item.id}
                  className={`bg-white border border-[#E6E1DA] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 transition-colors ${
                    isSoldOut ? 'opacity-65' : 'hover:border-[#D5CEC5]'
                  }`}
                >
                  {/* Dish Photo */}
                  <div className="relative w-full sm:w-32 h-40 sm:h-28 rounded-xl overflow-hidden shrink-0 bg-[#EFECE7]">
                    <DishImage src={item.imageUrl} alt={localized.name} />
                    {isSoldOut && (
                      <div className="absolute inset-0 bg-[#171514]/55 flex items-center justify-center">
                        <span className="text-xs font-bold uppercase tracking-wider text-white bg-[#171514]/90 px-2.5 py-1 rounded-md">
                          {t.soldOut}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Dish Details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-block w-2.5 h-2.5 rounded-xs border shrink-0 ${
                              item.isVeg
                                ? 'border-[#15803D] bg-[#15803D]/15'
                                : 'border-[#B91C1C] bg-[#B91C1C]/15'
                            }`}
                            title={item.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                          />
                          <h3 className="text-base font-semibold text-[#171514] leading-snug">
                            {localized.name}
                          </h3>
                          {item.promoBadge && !isSoldOut && (
                            <span className="text-xs font-semibold text-[var(--brand-accent)]">
                              · {item.promoBadge}
                            </span>
                          )}
                          {isLowStock && (
                            <span className="text-xs font-semibold text-[#B45309]">
                              · {item.stockCount} {t.onlyLeft}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-[#67625D] leading-relaxed line-clamp-2">
                          {localized.description}
                        </p>
                        {/* Clean unboxed metadata row */}
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-[#78716C] pt-0.5">
                          <span className="capitalize">{item.station} station</span>
                          {item.modifiers.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#57524D]">
                                {item.modifiers.length} add-ons
                              </span>
                            </>
                          )}
                          {item.allergens.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#9A5B13] font-medium">
                                {item.allergens.join(', ')}
                              </span>
                            </>
                          )}
                          {item.spiceLevel > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className="inline-flex items-center gap-0.5 text-[#B45309]"
                                aria-label={`Spice level ${item.spiceLevel} of 3`}
                              >
                                {[1, 2, 3].map((lvl) => (
                                  <Flame
                                    key={lvl}
                                    className={`w-3.5 h-3.5 ${
                                      lvl <= item.spiceLevel
                                        ? 'text-[#C2410C] fill-[#C2410C]/20'
                                        : 'text-[#D6D1CA]'
                                    }`}
                                  />
                                ))}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-lg font-bold text-[#171514] font-mono tabular-nums">
                          {restaurant.currencySymbol}
                          {price}
                        </div>
                      </div>
                    </div>

                    {/* Interactive Portion Selector, Customize & Cart Stepper */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0ECE6] flex-wrap">
                      <div className="flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-lg">
                        {(['S', 'M', 'L'] as PortionSize[]).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            disabled={isSoldOut}
                            onClick={() =>
                              setSelectedSizes((prev) => ({ ...prev, [item.id]: sz }))
                            }
                            className={`w-9 h-8 rounded-md text-xs font-semibold transition-colors disabled:opacity-50 ${
                              size === sz
                                ? 'bg-[#171514] text-white'
                                : 'text-[#67625D] hover:text-[#171514]'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        {!isSoldOut && (
                          <button
                            type="button"
                            onClick={() => openCustomizeModal(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E1DA] bg-white text-xs font-semibold text-[#57524D] hover:text-[#171514] hover:border-[#CFC8BE] transition-colors min-h-[42px]"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            {t.customize}
                          </button>
                        )}

                        {isSoldOut ? (
                          <span className="px-4 py-2.5 rounded-xl bg-[#F6F5F3] text-[#78716C] text-xs font-semibold">
                            {t.soldOut}
                          </span>
                        ) : simpleCartEntry ? (
                          <div className="inline-flex items-center gap-1 bg-[var(--brand-accent)] text-white rounded-xl p-1">
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(simpleCartKey, -1)}
                              aria-label={`Decrease quantity of ${localized.name}`}
                              className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white/15 transition-colors"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="w-7 text-center text-sm font-semibold font-mono tabular-nums">
                              {simpleCartEntry.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(simpleCartKey, 1)}
                              aria-label={`Increase quantity of ${localized.name}`}
                              className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white/15 transition-colors"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAddToCart(item, size)}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-medium hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 min-h-[42px]"
                          >
                            <Plus className="w-4 h-4" />
                            {t.add}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Right 4 cols: Self-Order Cart, Live Kitchen Progress & Call Waiter */}
      <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
        {/* Self-Order Cart Card */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#171514]">{t.yourOrder}</h2>
              <p className="text-xs text-[#67625D]">{table.label} · Self-order to kitchen</p>
            </div>
            <span className="text-xs font-mono font-semibold text-[var(--brand-accent)] tabular-nums">
              {cartCount} {cartCount === 1 ? 'item' : 'items'}
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <ShoppingBag className="w-6 h-6 text-[#A8A29E] mx-auto" />
              <p className="text-sm text-[#67625D]">
                Add dishes from the menu to send straight to staff &amp; kitchen.
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-[#F0ECE6]">
                {cart.map((entry) => (
                  <li key={entry.key} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-[#171514] leading-snug">
                        {getLocalizedDish(entry.menuItem, lang).name}{' '}
                        <span className="text-xs text-[#78716C]">({entry.size})</span>
                      </p>
                      {entry.modifiers.length > 0 && (
                        <p className="text-[11px] text-[#57524D]">
                          + {entry.modifiers.map((m) => m.label).join(', ')}
                        </p>
                      )}
                      {entry.note && (
                        <p className="text-[11px] text-[#9A5B13]">Note: {entry.note}</p>
                      )}
                      {entry.holdCourse && (
                        <p className="text-[11px] font-semibold text-[#24346B]">
                          Hold for Course 2
                        </p>
                      )}
                      <p className="text-xs text-[#78716C] font-mono tabular-nums">
                        {restaurant.currencySymbol}
                        {entry.unitPrice} × {entry.quantity}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(entry.key, -1)}
                        className="w-7 h-7 rounded-md border border-[#E6E1DA] flex items-center justify-center text-[#57524D] hover:border-[#171514]"
                        aria-label="Remove one"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-sm font-semibold font-mono tabular-nums w-14 text-right">
                        {restaurant.currencySymbol}
                        {entry.unitPrice * entry.quantity}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Overall Kitchen Note */}
              <div className="space-y-1.5 pt-2 border-t border-[#F0ECE6]">
                <label className="block text-[11px] font-semibold text-[#57524D]">
                  Kitchen note (allergies, spice preference)
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="e.g., Less oil, serve starters first..."
                  className="w-full px-3 py-2 text-xs bg-[#F6F5F3] border border-[#E6E1DA] rounded-lg focus:outline-none focus:border-[var(--brand-accent)]"
                />
              </div>

              {/* Running Tab Merge Selector when table already has an open order */}
              {runningTabOrder && (
                <div className="bg-[#FAF8F5] border border-[#EAE5DF] rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#171514]">
                      Running Tab {runningTabOrder.orderNumber}
                    </span>
                    <span className="font-mono text-[#67625D]">
                      {restaurant.currencySymbol}
                      {runningTabOrder.subtotal.toLocaleString('en-IN')} open
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMergeToRunningTab(true)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        mergeToRunningTab
                          ? 'bg-[#171514] text-white'
                          : 'bg-white border border-[#E6E1DA] text-[#57524D]'
                      }`}
                    >
                      Add to Tab
                    </button>
                    <button
                      type="button"
                      onClick={() => setMergeToRunningTab(false)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        !mergeToRunningTab
                          ? 'bg-[#171514] text-white'
                          : 'bg-white border border-[#E6E1DA] text-[#57524D]'
                      }`}
                    >
                      New Ticket
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-[#E6E1DA]">
                <span className="text-sm font-medium text-[#67625D]">Total</span>
                <span className="text-xl font-bold font-mono tabular-nums text-[#171514]">
                  {restaurant.currencySymbol}
                  {cartTotal.toLocaleString('en-IN')}
                </span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSendOrder}
                className="w-full py-3 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60 min-h-[46px]"
              >
                {submitting
                  ? 'Sending order...'
                  : runningTabOrder && mergeToRunningTab
                    ? `${t.addToTab} (${runningTabOrder.orderNumber})`
                    : t.sendOrder}
              </button>
            </>
          )}

          {/* Active Table Orders */}
          {activeOrders.length > 0 && (
            <div className="pt-4 border-t border-[#E6E1DA] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#67625D]">
                  Live table tickets ({activeOrders.length})
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('order')}
                    className="text-xs font-semibold text-[#171514] hover:underline"
                  >
                    Track live
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('pay')}
                    className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    {t.pay} →
                  </button>
                </div>
              </div>
              {activeOrders.slice(0, 2).map((ord) => (
                <div
                  key={ord.id}
                  className="p-3 rounded-xl bg-[#F6F5F3] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[#171514]">
                      <ChefHat className="w-4 h-4 text-[var(--brand-accent)] shrink-0" />
                      <span className="font-mono">{ord.orderNumber}</span>
                      <span className="text-xs font-normal text-[#67625D]">
                        · {ord.items.reduce((s, i) => s + i.quantity, 0)} items
                      </span>
                    </div>
                    <p className="text-xs text-[#57524D] mt-0.5">{statusLabel(ord.status)}</p>
                  </div>
                  <span className="text-sm font-mono font-semibold tabular-nums text-[#171514]">
                    {restaurant.currencySymbol}
                    {ord.subtotal.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* One-Tap Call Waiter Card */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 text-center space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-mono text-[#78716C]">
              {table.label} · Server: {table.assignedWaiter || 'Floor Team'}
            </p>
            <h3 className="text-base font-semibold text-[#171514]">{t.needWaiter}</h3>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              disabled={callingWaiter || activeCall?.status === 'active'}
              onClick={handleBellClick}
              aria-label="Call waiter"
              className={`w-24 h-24 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                activeCall?.status === 'active'
                  ? 'bg-[#B45309] text-white ring-8 ring-[#B45309]/15'
                  : activeCall?.status === 'acknowledged'
                    ? 'bg-[#15803D] text-white ring-8 ring-[#15803D]/15'
                    : 'bg-[var(--brand-accent)] text-white hover:opacity-95 ring-8 ring-black/5'
              }`}
            >
              {activeCall?.status === 'acknowledged' ? (
                <Check className="w-9 h-9" />
              ) : (
                <Bell className="w-9 h-9" />
              )}
            </button>
          </div>

          {activeCall?.status === 'active' ? (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#B45309]">Request sent to staff</p>
              <p className="text-xs text-[#67625D]">
                {table.assignedWaiter || 'Floor team'} alerted · {activeCall.reason}
              </p>
            </div>
          ) : activeCall?.status === 'acknowledged' ? (
            <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#171514] text-white text-xs font-semibold">
              <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
              Waiter arrived
            </div>
          ) : (
            <div className="space-y-2.5">
              <select
                value={waiterReason}
                onChange={(e) => setWaiterReason(e.target.value)}
                aria-label="Reason for calling waiter"
                className="w-full text-xs bg-[#F6F5F3] border border-[#E6E1DA] rounded-lg px-3 py-2 text-[#171514] focus:outline-none focus:border-[var(--brand-accent)]"
              >
                {WAITER_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <p className="text-xs text-[#67625D]">
                One tap alerts the live floor tablet immediately.
              </p>
            </div>
          )}
        </section>
      </aside>

      {/* Customize Dish / Add-ons Modal */}
      {customizingItem && (
        <div
          className="fixed inset-0 z-50 bg-[#171514]/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Customize ${customizingItem.name}`}
        >
          <form
            onSubmit={handleConfirmCustomize}
            className="bg-white border border-[#E6E1DA] rounded-2xl w-full max-w-md overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 p-5 border-b border-[#F0ECE6]">
              <div>
                <h3 className="text-lg font-bold text-[#171514]">
                  {getLocalizedDish(customizingItem, lang).name}
                </h3>
                <p className="text-xs text-[#67625D] mt-0.5">
                  Customize portion, add-ons, and kitchen instructions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                aria-label="Close customize modal"
                className="p-1.5 rounded-lg text-[#67625D] hover:text-[#171514] hover:bg-[#F6F5F3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
              {/* Portion Size */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#57524D]">Portion Size</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['S', 'M', 'L'] as PortionSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setModalSize(sz)}
                      className={`py-2.5 px-3 rounded-xl border text-center transition-colors ${
                        modalSize === sz
                          ? 'border-[var(--brand-accent)] bg-[#FAF8F5] text-[#171514]'
                          : 'border-[#E6E1DA] text-[#57524D]'
                      }`}
                    >
                      <div className="text-xs font-bold">{sz === 'S' ? 'Small' : sz === 'M' ? 'Regular' : 'Large'}</div>
                      <div className="text-xs font-mono text-[#67625D] mt-0.5">
                        {restaurant.currencySymbol}
                        {getSizePrice(customizingItem, sz)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Add-ons / Modifiers */}
              {customizingItem.modifiers.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#57524D]">
                    Optional Add-ons
                  </label>
                  <div className="space-y-2">
                    {customizingItem.modifiers.map((mod) => {
                      const checked = modalModifierIds.includes(mod.id);
                      return (
                        <label
                          key={mod.id}
                          className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                            checked
                              ? 'border-[var(--brand-accent)] bg-[#FAF8F5]'
                              : 'border-[#E6E1DA] hover:border-[#CFC8BE]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setModalModifierIds((prev) =>
                                  prev.includes(mod.id)
                                    ? prev.filter((id) => id !== mod.id)
                                    : [...prev, mod.id]
                                )
                              }
                              className="w-4 h-4 accent-[var(--brand-accent)]"
                            />
                            <span className="text-sm font-medium text-[#171514]">{mod.label}</span>
                          </div>
                          <span className="text-xs font-mono font-semibold text-[#57524D]">
                            {mod.price > 0
                              ? `+${restaurant.currencySymbol}${mod.price}`
                              : 'Free'}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Hold for Course 2 option for mains/desserts */}
              {(customizingItem.course === 'main' || customizingItem.course === 'dessert') && (
                <label className="flex items-start gap-3 p-3 rounded-xl bg-[#F6F5F3] border border-[#EAE5DF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={modalHoldCourse}
                    onChange={(e) => setModalHoldCourse(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[var(--brand-accent)]"
                  />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#171514]">
                      <Clock className="w-3.5 h-3.5 text-[#24346B]" />
                      Hold for Course 2
                    </div>
                    <p className="text-[11px] text-[#67625D]">
                      Kitchen holds this dish until your waiter fires Course 2 after starters.
                    </p>
                  </div>
                </label>
              )}

              {/* Dish Special Note */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#57524D]">
                  Special instructions for chef
                </label>
                <input
                  type="text"
                  maxLength={90}
                  value={modalNote}
                  onChange={(e) => setModalNote(e.target.value)}
                  placeholder="e.g., No onion, extra crispy, dressing on side..."
                  className="w-full px-3 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
            </div>

            <div className="p-5 border-t border-[#F0ECE6] flex items-center justify-between gap-3 bg-[#FAF9F7]">
              <div>
                <p className="text-[11px] text-[#67625D]">Item total</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#171514]">
                  {restaurant.currencySymbol}
                  {modalPrice}
                </p>
              </div>
              <button
                type="submit"
                className="px-5 py-3 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 min-h-[44px]"
              >
                Add to order
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
