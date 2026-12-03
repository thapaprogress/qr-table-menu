import React, { useMemo, useState } from 'react';
import { Gamepad2, Receipt, UtensilsCrossed } from 'lucide-react';
import { GuestMenuView } from './GuestMenuView';
import { GuestPayView } from './GuestPayView';
import { GuestZoneView } from './GuestZoneView';
import type {
  CartItem,
  GuestTab,
  MenuItemRecord,
  OrderRecord,
  PaymentMethod,
  PortionSize,
  RestaurantConfig,
  TableRecord,
  WaiterCallRecord,
} from '../../types';

interface GuestExperienceProps {
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  activeTableId: string;
  onSelectTable: (tableId: string) => void;
  menuItems: MenuItemRecord[];
  orders: OrderRecord[];
  waiterCalls: WaiterCallRecord[];
  onSubmitOrder: (table: TableRecord, cart: CartItem[]) => Promise<string | null>;
  onCallWaiter: (table: TableRecord, reason: string) => Promise<void>;
  onCompletePayment: (params: {
    order: OrderRecord;
    splitCount: number;
    tipPercent: number;
    method: Exclude<PaymentMethod, 'none'>;
  }) => Promise<{
    receiptNumber: string;
    subtotal: number;
    tipAmount: number;
    totalAmount: number;
    method: Exclude<PaymentMethod, 'none'>;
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
  onClaimReward: (tableId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const GuestExperience: React.FC<GuestExperienceProps> = ({
  restaurant,
  tables,
  activeTableId,
  onSelectTable,
  menuItems,
  orders,
  waiterCalls,
  onSubmitOrder,
  onCallWaiter,
  onCompletePayment,
  onSendReceipt,
  onSubmitReview,
  onClaimReward,
  onToast,
}) => {
  const [guestTab, setGuestTab] = useState<GuestTab>('menu');
  const [cart, setCart] = useState<CartItem[]>([]);

  const table = useMemo(
    () => tables.find((t) => t.id === activeTableId) ?? tables[6] ?? tables[0],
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

  const handleAddToCart = (menuItem: MenuItemRecord, size: PortionSize) => {
    const unitPrice = Math.max(20, menuItem.price + (menuItem.sizes[size] ?? 0));
    const key = `${menuItem.id}::${size}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { key, menuItem, size, quantity: 1, unitPrice }];
    });
  };

  const handleUpdateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const handleSubmitOrder = async () => {
    const createdId = await onSubmitOrder(table, cart);
    if (createdId) {
      setCart([]);
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* Guest Context Bar: Table selector + Sub-navigation */}
      <div className="bg-white border border-[#E6E1DA] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center justify-between md:justify-start gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#67625D]">
              <span>QR Menu</span>
              <span aria-hidden="true">·</span>
              <span>No app, no login</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{table.qrToken}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#171514] mt-0.5">
              {restaurant.name} · {table.label}
            </h1>
          </div>

          <select
            value={table.id}
            onChange={(e) => onSelectTable(e.target.value)}
            aria-label="Switch dining table"
            className="text-sm font-medium bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl px-3 py-2 text-[#171514] focus:outline-none focus:border-[#7D1D34] min-h-[40px]"
          >
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} ({t.seats} seats)
              </option>
            ))}
          </select>
        </div>

        {/* Guest Pillar Tabs */}
        <div className="flex items-center gap-1.5 bg-[#F6F5F3] p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setGuestTab('menu')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors min-h-[40px] ${
              guestTab === 'menu'
                ? 'bg-white text-[#171514] shadow-xs'
                : 'text-[#67625D] hover:text-[#171514]'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            QR Menu
          </button>
          <button
            type="button"
            onClick={() => setGuestTab('zone')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors min-h-[40px] ${
              guestTab === 'zone'
                ? 'bg-white text-[#171514] shadow-xs'
                : 'text-[#67625D] hover:text-[#171514]'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            Guest Zone
          </button>
          <button
            type="button"
            onClick={() => setGuestTab('pay')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors min-h-[40px] ${
              guestTab === 'pay'
                ? 'bg-white text-[#171514] shadow-xs'
                : 'text-[#67625D] hover:text-[#171514]'
            }`}
          >
            <Receipt className="w-4 h-4" />
            Split &amp; Pay
            {tableUnpaidOrders.length > 0 && (
              <span className="font-mono text-xs text-[#7D1D34] font-bold">
                ({tableUnpaidOrders.length})
              </span>
            )}
          </button>
        </div>
      </div>

      {guestTab === 'menu' && (
        <GuestMenuView
          restaurant={restaurant}
          table={table}
          menuItems={menuItems}
          cart={cart}
          activeOrders={tableUnpaidOrders}
          activeCall={activeCall}
          onAddToCart={handleAddToCart}
          onUpdateCartQty={handleUpdateCartQty}
          onSubmitOrder={handleSubmitOrder}
          onCallWaiter={(reason) => onCallWaiter(table, reason)}
          onNavigateTab={setGuestTab}
        />
      )}

      {guestTab === 'zone' && (
        <GuestZoneView
          restaurant={restaurant}
          table={table}
          onClaimReward={() => onClaimReward(table.id)}
          onCopyToast={onToast}
        />
      )}

      {guestTab === 'pay' && (
        <GuestPayView
          restaurant={restaurant}
          table={table}
          unpaidOrders={tableUnpaidOrders}
          onCompletePayment={onCompletePayment}
          onSendReceipt={onSendReceipt}
          onSubmitReview={onSubmitReview}
          onNavigateMenu={() => setGuestTab('menu')}
        />
      )}
    </div>
  );
};
