import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  ExternalLink,
  Users,
} from 'lucide-react';
import type {
  OrderRecord,
  RestaurantConfig,
  TableRecord,
  TableStatus,
  WaiterCallRecord,
} from '../../types';

interface FloorViewProps {
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  orders: OrderRecord[];
  waiterCalls: WaiterCallRecord[];
  onConfirmOrder: (order: OrderRecord) => Promise<void>;
  onMarkServed: (order: OrderRecord) => Promise<void>;
  onUpdateCall: (call: WaiterCallRecord, status: 'acknowledged' | 'resolved') => Promise<void>;
  onSetTableStatus: (tableId: string, status: TableStatus) => Promise<void>;
  onOpenGuestTable: (tableId: string) => void;
}

function formatAge(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

export const FloorView: React.FC<FloorViewProps> = ({
  restaurant,
  tables,
  orders,
  waiterCalls,
  onConfirmOrder,
  onMarkServed,
  onUpdateCall,
  onSetTableStatus,
  onOpenGuestTable,
}) => {
  const [selectedTableId, setSelectedTableId] = useState<string>('T07');

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending'),
    [orders]
  );

  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === 'ready'),
    [orders]
  );

  const inProgressOrders = useMemo(
    () => orders.filter((o) => o.status === 'confirmed' || o.status === 'preparing'),
    [orders]
  );

  const openCalls = useMemo(
    () => waiterCalls.filter((c) => c.status !== 'resolved'),
    [waiterCalls]
  );

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? tables[0],
    [tables, selectedTableId]
  );

  const selectedTableOrders = useMemo(
    () => orders.filter((o) => o.tableId === selectedTable.id && o.status !== 'paid'),
    [orders, selectedTable.id]
  );

  const statusMeta = (status: TableStatus) => {
    switch (status) {
      case 'free':
        return {
          label: 'Free',
          chipBg: 'bg-[#A8A29E] text-white',
          ring: 'border-[#E6E1DA]',
        };
      case 'occupied':
        return {
          label: 'Occupied',
          chipBg: 'bg-[#15803D] text-white',
          ring: 'border-[#E6E1DA]',
        };
      case 'needs_help':
        return {
          label: 'Needs Help',
          chipBg: 'bg-[#B91C1C] text-white',
          ring: 'border-[#B91C1C]',
        };
      case 'waiter_here':
        return {
          label: 'Waiter here',
          chipBg: 'bg-[#15803D] text-white',
          ring: 'border-[#171514]',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Floor Operations</h1>
          <p className="text-sm text-[#67625D]">
            Live table occupancy, instant self-order confirmation, and guest waiter calls.
          </p>
        </div>

        <div className="flex items-center gap-6 text-sm text-[#57524D] font-mono tabular-nums">
          <span>
            Pending: <strong className="text-[#7D1D34]">{pendingOrders.length}</strong>
          </span>
          <span>
            Waiter Calls: <strong className="text-[#B91C1C]">{openCalls.length}</strong>
          </span>
          <span>
            Ready: <strong className="text-[#15803D]">{readyOrders.length}</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Live Floor Map (T1-T8) + Selected Table Inspector */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#171514]">Floor map · Live</h2>
              <div className="flex items-center gap-3 text-xs text-[#67625D]">
                <span>{tables.filter((t) => t.status !== 'free').length} active</span>
                <span aria-hidden="true">·</span>
                <span>{tables.filter((t) => t.status === 'free').length} free</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {tables.map((t) => {
                const meta = statusMeta(t.status);
                const isSelected = t.id === selectedTable.id;
                const openCount = orders.filter(
                  (o) => o.tableId === t.id && o.status !== 'paid'
                ).length;

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTableId(t.id)}
                    className={`rounded-2xl border p-4 text-center flex flex-col items-center gap-3 transition-all ${
                      isSelected
                        ? 'bg-[#F6F5F3] border-[#7D1D34] ring-2 ring-[#7D1D34]/15'
                        : `bg-white hover:bg-[#FAF9F7] ${meta.ring}`
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-base font-bold font-display text-[#171514]">
                        {t.tableNumber.replace('T0', 'T')}
                      </span>
                      <span className="text-[11px] font-mono text-[#78716C] tabular-nums">
                        {t.seats}p
                      </span>
                    </div>

                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                        t.status === 'waiter_here'
                          ? 'bg-[#171514] text-white'
                          : t.status === 'needs_help'
                            ? 'bg-[#B91C1C] text-white'
                            : t.status === 'occupied'
                              ? 'bg-[#F1EFEA] text-[#171514]'
                              : 'bg-[#F6F5F3] text-[#A8A29E] border border-[#E6E1DA]'
                      }`}
                    >
                      {t.status === 'needs_help' ? (
                        <BellRing className="w-5 h-5" />
                      ) : (
                        <Users className="w-5 h-5" />
                      )}
                    </div>

                    <span
                      className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap ${meta.chipBg}`}
                    >
                      {meta.label}
                    </span>

                    <span className="text-[11px] text-[#78716C] font-mono tabular-nums">
                      {openCount > 0 ? `${openCount} active ticket${openCount > 1 ? 's' : ''}` : 'No open bill'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Table Control Strip */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-[#171514]">
                  {selectedTable.label}
                </h3>
                <span className="text-xs font-mono text-[#78716C]">
                  · {selectedTable.seats} seats · {selectedTableOrders.length} open orders
                </span>
              </div>
              <p className="text-xs text-[#67625D]">
                Update floor availability or open this table&apos;s Guest QR menu directly.
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-2">
              {(['free', 'occupied', 'waiter_here'] as TableStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onSetTableStatus(selectedTable.id, st)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
                    selectedTable.status === st
                      ? 'bg-[#171514] text-white'
                      : 'bg-[#F6F5F3] text-[#57524D] hover:text-[#171514]'
                  }`}
                >
                  {st === 'waiter_here' ? 'Waiter here' : st === 'free' ? 'Set Free' : 'Occupied'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onOpenGuestTable(selectedTable.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6E1DA] text-xs font-semibold text-[#7D1D34] hover:border-[#7D1D34] whitespace-nowrap min-h-[38px]"
              >
                Open Guest View
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </div>

        {/* Right 5 cols: Call Waiter Alerts + Order Confirmation Queue */}
        <div className="lg:col-span-5 space-y-5">
          {/* Waiter Call Requests */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#171514]">Call Waiter Alerts</h2>
              <span className="text-xs font-mono text-[#78716C] tabular-nums">
                {openCalls.length} active
              </span>
            </div>

            {openCalls.length === 0 ? (
              <p className="text-sm text-[#78716C] py-3">
                All tables are attended. Incoming bell taps appear here instantly.
              </p>
            ) : (
              <div className="space-y-3">
                {openCalls.map((call) => (
                  <div
                    key={call.id}
                    className={`p-4 rounded-xl border space-y-3 ${
                      call.status === 'active'
                        ? 'bg-[#FEF2F2]/60 border-[#FECACA]'
                        : 'bg-[#F6F5F3] border-[#E6E1DA]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#171514]">
                          Table {call.tableNumber.replace('T', '')} ·{' '}
                          <span
                            className={
                              call.status === 'active' ? 'text-[#B91C1C]' : 'text-[#15803D]'
                            }
                          >
                            {call.status === 'active' ? 'Needs Help' : 'Waiter Arrived'}
                          </span>
                        </p>
                        <p className="text-xs text-[#57524D] mt-0.5">{call.reason}</p>
                      </div>
                      <span className="text-xs font-mono text-[#78716C] shrink-0">
                        {formatAge(call.createdAtMs)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {call.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => onUpdateCall(call, 'acknowledged')}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-[#7D1D34] text-white text-xs font-semibold hover:bg-[#631528] transition-colors min-h-[40px]"
                        >
                          Mark Waiter Arrived
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onUpdateCall(call, 'resolved')}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#171514] text-white text-xs font-semibold hover:bg-[#2E2A27] transition-colors min-h-[40px]"
                      >
                        Resolve Request
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Staff Floor Self-Order Confirmation Queue */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#171514]">Order Routing Queue</h2>
              <span className="text-xs font-mono text-[#7D1D34] font-semibold">
                {pendingOrders.length} awaiting tap
              </span>
            </div>

            {pendingOrders.length === 0 && readyOrders.length === 0 && inProgressOrders.length === 0 ? (
              <p className="text-sm text-[#78716C] py-4">
                No active orders yet. Submit a Guest self-order to see it route here live.
              </p>
            ) : (
              <div className="space-y-3">
                {/* Pending orders waiting for Staff Tap -> Kitchen */}
                {pendingOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 rounded-xl bg-[#FAF8F5] border border-[#7D1D34]/30 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#171514]">
                          Table {ord.tableNumber.replace('T', '')} ·{' '}
                          {ord.items.reduce((s, i) => s + i.quantity, 0)} items
                        </p>
                        <p className="text-xs text-[#57524D] mt-0.5 leading-relaxed">
                          {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-semibold text-[#7D1D34] shrink-0">
                        NEW
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onConfirmOrder(ord)}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#15803D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#166534] transition-colors min-h-[42px]"
                    >
                      <Check className="w-4 h-4" />
                      Confirm &amp; Send to Kitchen
                    </button>
                  </div>
                ))}

                {/* Ready orders waiting for Runner to Serve */}
                {readyOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#171514]">
                          {ord.orderNumber} · Table {ord.tableNumber.replace('T', '')} · Ready at Pass
                        </p>
                        <p className="text-xs text-[#57524D] mt-0.5">
                          {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                        </p>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                    </div>
                    <button
                      type="button"
                      onClick={() => onMarkServed(ord)}
                      className="w-full py-2 px-4 rounded-xl bg-[#171514] text-white text-xs font-semibold hover:bg-[#2E2A27] transition-colors min-h-[40px]"
                    >
                      Mark Served to Table
                    </button>
                  </div>
                ))}

                {/* Recently sent to kitchen */}
                {inProgressOrders.slice(0, 3).map((ord) => (
                  <div
                    key={ord.id}
                    className="p-3.5 rounded-xl bg-[#F6F5F3] border border-[#EAE5DF] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[#171514]">
                        <ChefHat className="w-4 h-4 text-[#15803D] shrink-0" />
                        <span className="font-mono">{ord.orderNumber}</span>
                        <span>· Table {ord.tableNumber.replace('T', '')}</span>
                      </div>
                      <p className="text-xs text-[#67625D] truncate mt-0.5">
                        Sent to kitchen · {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-mono font-semibold text-[#171514] tabular-nums block">
                        {restaurant.currencySymbol}
                        {ord.subtotal.toLocaleString('en-IN')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#78716C] font-mono">
                        <Clock className="w-3 h-3" />
                        {formatAge(ord.createdAtMs)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
