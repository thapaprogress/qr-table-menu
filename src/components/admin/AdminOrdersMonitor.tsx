import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Download,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { OrderRecord, OrderStatus, RestaurantConfig } from '../../types';

interface AdminOrdersMonitorProps {
  restaurant: RestaurantConfig;
  orders: OrderRecord[];
  onConfirmOrder: (order: OrderRecord) => Promise<void>;
  onToggleRush: (order: OrderRecord) => Promise<void>;
  onAddEta: (order: OrderRecord, deltaMins: number) => Promise<void>;
  onMarkServed: (order: OrderRecord) => Promise<void>;
  onRecallOrder: (order: OrderRecord) => Promise<void>;
  onExportCsv: () => Promise<void>;
}

const STATUS_FILTERS: { id: 'all' | OrderStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready' },
  { id: 'served', label: 'Served' },
  { id: 'paid', label: 'Paid' },
];

function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function statusBadgeClasses(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'bg-[#FEF3C7] text-[#92400E]';
    case 'confirmed':
    case 'preparing':
      return 'bg-[#F3E8FF] text-[#6B21A8]';
    case 'ready':
      return 'bg-[#DCFCE7] text-[#166534]';
    case 'served':
      return 'bg-[#E0F2FE] text-[#075985]';
    case 'paid':
      return 'bg-[#F1EFEA] text-[#57524D]';
  }
}

export const AdminOrdersMonitor: React.FC<AdminOrdersMonitorProps> = ({
  restaurant,
  orders,
  onConfirmOrder,
  onToggleRush,
  onAddEta,
  onMarkServed,
  onRecallOrder,
  onExportCsv,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      const hay = `${o.orderNumber} ${o.tableNumber} ${o.items.map((i) => i.name).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [orders, statusFilter, query]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const o of orders) {
      map[o.status] = (map[o.status] ?? 0) + 1;
    }
    return map;
  }, [orders]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Live Orders Pipeline</h1>
          <p className="text-sm text-[#67625D]">
            Track every ticket from guest QR placement through kitchen firing, pass pickup, and settlement.
          </p>
        </div>

        <button
          type="button"
          onClick={onExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#171514] text-white text-xs font-semibold hover:bg-[#2E2A27] transition-colors shrink-0 min-h-[40px]"
        >
          <Download className="w-4 h-4" />
          Export Orders CSV
        </button>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.id;
            const c = counts[f.id] ?? 0;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors min-h-[38px] ${
                  active
                    ? 'bg-[var(--brand-accent)] text-white'
                    : 'bg-white border border-[#E6E1DA] text-[#57524D] hover:text-[#171514]'
                }`}
              >
                {f.label}{' '}
                <span className={`font-mono ml-1 ${active ? 'opacity-90' : 'text-[#78716C]'}`}>
                  {c}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order #, table, dish..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E6E1DA] text-sm text-[#171514] placeholder:text-[#A8A29E] focus:outline-none focus:border-[var(--brand-accent)] min-h-[40px]"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-[#E6E1DA] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C]">
            No orders match this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E1DA] bg-[#FAF9F7] text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Items &amp; Stations</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">ETA</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFEA] text-sm">
                {filtered.map((ord) => {
                  const totalQty = ord.items.reduce((s, i) => s + i.quantity, 0);
                  const isActiveKitchen =
                    ord.status === 'pending' ||
                    ord.status === 'confirmed' ||
                    ord.status === 'preparing';

                  return (
                    <tr
                      key={ord.id}
                      className={`hover:bg-[#FAF9F7]/70 transition-colors ${
                        ord.isRush && isActiveKitchen ? 'bg-[#FEF2F2]/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#171514]">
                            {ord.orderNumber}
                          </span>
                          {ord.isRush && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#B91C1C] text-white">
                              Rush
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#67625D] mt-0.5">
                          Table {ord.tableNumber.replace('T', '')} · {formatTime(ord.createdAtMs)}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top max-w-xs">
                        <p className="text-xs font-medium text-[#171514] leading-relaxed">
                          {ord.items.map((i) => `${i.name} (${i.size}) ×${i.quantity}`).join(', ')}
                        </p>
                        <p className="text-[11px] text-[#78716C] mt-0.5 font-mono">
                          {totalQty} item{totalQty === 1 ? '' : 's'} ·{' '}
                          {Array.from(new Set(ord.items.map((i) => i.station.toUpperCase()))).join(' · ')}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${statusBadgeClasses(
                            ord.status
                          )}`}
                        >
                          {ord.status}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap font-mono text-xs text-[#57524D] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#78716C]" />
                          {ord.estimatedMinutes}m
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap font-mono tabular-nums">
                        <p className="font-semibold text-[#171514]">
                          {restaurant.currencySymbol}
                          {(ord.totalAmount || ord.subtotal).toLocaleString('en-IN')}
                        </p>
                        {ord.paymentMethod !== 'none' && (
                          <p className="text-[11px] text-[#78716C] uppercase">
                            {ord.paymentMethod}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {ord.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => onConfirmOrder(ord)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Confirm
                            </button>
                          )}

                          {isActiveKitchen && (
                            <>
                              <button
                                type="button"
                                onClick={() => onToggleRush(ord)}
                                title="Toggle Rush priority"
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                  ord.isRush
                                    ? 'bg-[#B91C1C] border-[#B91C1C] text-white'
                                    : 'bg-white border-[#E6E1DA] text-[#57524D] hover:border-[#B91C1C] hover:text-[#B91C1C]'
                                }`}
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Rush
                              </button>

                              <button
                                type="button"
                                onClick={() => onAddEta(ord, 5)}
                                title="Add 5 minutes to guest ETA"
                                className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1DA] text-xs font-mono font-semibold text-[#57524D] hover:text-[#171514] transition-colors"
                              >
                                <Plus className="w-3 h-3" />
                                5m
                              </button>
                            </>
                          )}

                          {ord.status === 'ready' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onMarkServed(ord)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#171514] text-white text-xs font-semibold hover:bg-[#2E2A27] transition-colors"
                              >
                                Mark Served
                              </button>
                              <button
                                type="button"
                                onClick={() => onRecallOrder(ord)}
                                title="Recall ticket back to KDS"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1DA] text-xs font-semibold text-[#57524D] hover:text-[#171514] transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Recall
                              </button>
                            </>
                          )}

                          {ord.status === 'served' && (
                            <button
                              type="button"
                              onClick={() => onRecallOrder(ord)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E1DA] text-xs font-semibold text-[#57524D] hover:text-[#171514] transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Recall
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
