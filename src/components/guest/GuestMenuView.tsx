import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  ChefHat,
  Flame,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Utensils,
} from 'lucide-react';
import type {
  CartItem,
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
  menuItems: MenuItemRecord[];
  cart: CartItem[];
  activeOrders: OrderRecord[];
  activeCall: WaiterCallRecord | undefined;
  onAddToCart: (item: MenuItemRecord, size: PortionSize) => void;
  onUpdateCartQty: (key: string, delta: number) => void;
  onSubmitOrder: () => Promise<void>;
  onCallWaiter: (reason: string) => Promise<void>;
  onNavigateTab: (tab: 'menu' | 'order' | 'zone' | 'pay') => void;
}

const CATEGORIES: ('All' | MenuCategory)[] = ['All', 'Starters', 'Mains', 'Desserts', 'Drinks'];

const WAITER_REASONS = [
  'Assistance requested',
  'Water & ice refill',
  'Extra plates & cutlery',
  'Ask about allergens',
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
  const [selectedCategory, setSelectedCategory] = useState<'All' | MenuCategory>('All');
  const [vegOnly, setVegOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSizes, setSelectedSizes] = useState<Record<string, PortionSize>>({});
  const [submitting, setSubmitting] = useState(false);
  const [callingWaiter, setCallingWaiter] = useState(false);
  const [waiterReason, setWaiterReason] = useState(WAITER_REASONS[0]);

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (!item.available) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (vegOnly && !item.isVeg) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.allergens.some((a) => a.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [menuItems, selectedCategory, vegOnly, searchQuery]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0),
    [cart]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const handleSendOrder = async () => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      await onSubmitOrder();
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left 8 cols: QR Menu Catalog */}
      <div className="lg:col-span-8 space-y-6">
        {/* Category & Search Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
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
                  {category}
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
              Veg only
            </button>
            <div className="relative flex-1 sm:w-52">
              <Search className="w-4 h-4 text-[#8B857E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes..."
                aria-label="Search menu dishes"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E6E1DA] rounded-lg focus:outline-none focus:border-[#7D1D34] min-h-[40px]"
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
              const size = getSelectedSize(item.id);
              const price = getSizePrice(item, size);
              const cartKey = `${item.id}::${size}`;
              const cartEntry = cart.find((c) => c.key === cartKey);

              return (
                <article
                  key={item.id}
                  className="bg-white border border-[#E6E1DA] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 hover:border-[#D5CEC5] transition-colors"
                >
                  {/* Dish Photo */}
                  <div className="w-full sm:w-32 h-40 sm:h-28 rounded-xl overflow-hidden shrink-0 bg-[#EFECE7]">
                    <DishImage src={item.imageUrl} alt={item.name} />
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
                            {item.name}
                          </h3>
                          {item.promoBadge && (
                            <span className="text-xs font-semibold text-[#7D1D34]">
                              · {item.promoBadge}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-[#67625D] leading-relaxed line-clamp-2">
                          {item.description}
                        </p>
                        {/* Clean unboxed metadata row */}
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-[#78716C] pt-0.5">
                          <span className="capitalize">{item.station} station</span>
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

                    {/* Interactive Portion Selector & Cart Stepper */}
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F0ECE6]">
                      <div className="flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-lg">
                        {(['S', 'M', 'L'] as PortionSize[]).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() =>
                              setSelectedSizes((prev) => ({ ...prev, [item.id]: sz }))
                            }
                            className={`w-9 h-8 rounded-md text-xs font-semibold transition-colors ${
                              size === sz
                                ? 'bg-[#171514] text-white'
                                : 'text-[#67625D] hover:text-[#171514]'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>

                      {cartEntry ? (
                        <div className="inline-flex items-center gap-1 bg-[#7D1D34] text-white rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(cartKey, -1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white/15 transition-colors"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold font-mono tabular-nums">
                            {cartEntry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(cartKey, 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-white/15 transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddToCart(item, size)}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7D1D34] text-white text-sm font-medium hover:bg-[#631528] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 min-h-[42px]"
                        >
                          <Plus className="w-4 h-4" />
                          Add
                        </button>
                      )}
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
              <h2 className="text-base font-semibold text-[#171514]">Your order</h2>
              <p className="text-xs text-[#67625D]">{table.label} · Self-order to kitchen</p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#7D1D34] tabular-nums">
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
                  <li key={entry.key} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#171514] truncate">
                        {entry.menuItem.name}{' '}
                        <span className="text-xs text-[#78716C]">({entry.size})</span>
                      </p>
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
                className="w-full py-3 px-4 rounded-xl bg-[#7D1D34] text-white text-sm font-semibold hover:bg-[#631528] active:scale-[0.99] transition-all disabled:opacity-60 min-h-[46px]"
              >
                {submitting ? 'Sending order...' : 'Send order to kitchen'}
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
                <button
                  type="button"
                  onClick={() => onNavigateTab('pay')}
                  className="text-xs font-semibold text-[#7D1D34] hover:underline"
                >
                  Split &amp; Pay →
                </button>
              </div>
              {activeOrders.slice(0, 2).map((ord) => (
                <div
                  key={ord.id}
                  className="p-3 rounded-xl bg-[#F6F5F3] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[#171514]">
                      <ChefHat className="w-4 h-4 text-[#7D1D34] shrink-0" />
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
            <p className="text-xs font-mono text-[#78716C]">{table.label}</p>
            <h3 className="text-base font-semibold text-[#171514]">Need a waiter?</h3>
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
                    : 'bg-[#7D1D34] text-white hover:bg-[#631528] ring-8 ring-[#7D1D34]/10'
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
                Floor team alerted · {activeCall.reason}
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
                className="w-full text-xs bg-[#F6F5F3] border border-[#E6E1DA] rounded-lg px-3 py-2 text-[#171514] focus:outline-none focus:border-[#7D1D34]"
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
    </div>
  );
};
