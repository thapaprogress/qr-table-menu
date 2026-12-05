import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Gamepad2,
  Receipt,
  Utensils,
  UtensilsCrossed,
  Wine,
} from 'lucide-react';
import type { OrderRecord, RestaurantConfig, TableRecord } from '../../types';

interface GuestOrderTrackerViewProps {
  restaurant: RestaurantConfig;
  table: TableRecord;
  orders: OrderRecord[];
  onNavigateTab: (tab: 'menu' | 'track' | 'zone' | 'pay') => void;
}

const STAGES: { key: OrderRecord['status']; label: string; caption: string }[] = [
  { key: 'pending', label: 'Order Placed', caption: 'Received from table' },
  { key: 'confirmed', label: 'Confirmed', caption: 'Routed to stations' },
  { key: 'preparing', label: 'Cooking', caption: 'Chefs firing dishes' },
  { key: 'ready', label: 'Ready', caption: 'Plating at kitchen pass' },
  { key: 'served', label: 'Served', caption: 'Delivered to table' },
];

function getStageIndex(status: OrderRecord['status']): number {
  switch (status) {
    case 'pending':
      return 0;
    case 'confirmed':
      return 1;
    case 'preparing':
      return 2;
    case 'ready':
      return 3;
    case 'served':
    case 'paid':
      return 4;
  }
}

export const GuestOrderTrackerView: React.FC<GuestOrderTrackerViewProps> = ({
  restaurant,
  table,
  orders,
  onNavigateTab,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  const tableOrders = orders.filter((o) => o.tableId === table.id);

  if (tableOrders.length === 0) {
    return (
      <div className="bg-white border border-[#E6E1DA] rounded-2xl p-10 text-center space-y-4 max-w-xl mx-auto">
        <ChefHat className="w-8 h-8 mx-auto text-[var(--brand-accent)]" />
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-[#171514]">No active orders for {table.label}</h2>
          <p className="text-sm text-[#67625D]">
            Place an order from the QR menu and follow every dish live from Grill, Fry, and Bar to your table.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('menu')}
          className="px-5 py-2.5 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-90 transition-opacity"
        >
          Browse QR Menu
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#171514]">Live Order Tracking</h2>
          <p className="text-sm text-[#67625D]">
            Real-time kitchen progress for {table.label} · Updates automatically as chefs complete each dish.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('zone')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E1DA] text-xs font-semibold text-[#171514] hover:border-[#CFC8BE] min-h-[38px]"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            Play while waiting
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('pay')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--brand-accent)] text-white text-xs font-semibold hover:opacity-90 min-h-[38px]"
          >
            <Receipt className="w-3.5 h-3.5" />
            Split &amp; Pay
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {tableOrders.map((order) => {
          const stageIdx = getStageIndex(order.status);
          const doneCount = order.items.filter((i) => i.stationStatus === 'done').length;
          const totalItems = order.items.length;
          const elapsedMin = Math.max(0, Math.floor((nowMs - order.createdAtMs) / 60000));
          const remainingMin = Math.max(1, order.estimatedMinutes - elapsedMin);

          const progressPct =
            order.status === 'served' || order.status === 'paid'
              ? 100
              : order.status === 'ready'
                ? 92
                : Math.min(86, Math.round(20 + (stageIdx / 4) * 50 + (doneCount / Math.max(1, totalItems)) * 20));

          const StationIcon = (station: 'grill' | 'fry' | 'bar') => {
            if (station === 'grill') return Flame;
            if (station === 'bar') return Wine;
            return Utensils;
          };

          return (
            <section
              key={order.id}
              className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-6"
            >
              {/* Top Row: Ticket ID + Live ETA */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F0ECE6] pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-lg font-bold font-mono text-[#171514]">
                      Ticket {order.orderNumber}
                    </h3>
                    {order.isRush && (
                      <span className="text-xs font-semibold text-[#B91C1C]">
                        · Priority Rush
                      </span>
                    )}
                    <span className="text-xs text-[#67625D]">
                      · {order.items.reduce((s, i) => s + i.quantity, 0)} items ·{' '}
                      {restaurant.currencySymbol}
                      {order.subtotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-xs text-[#67625D]">
                    {order.status === 'paid'
                      ? 'Bill settled — thank you for dining with us'
                      : order.status === 'served'
                        ? 'All dishes served to your table'
                        : order.status === 'ready'
                          ? 'Plated and ready at the pass — server on the way'
                          : order.status === 'pending'
                            ? 'Sent to floor staff for quick confirmation'
                            : `${doneCount} of ${totalItems} dish lines completed across kitchen stations`}
                  </p>
                </div>

                {/* Live ETA Display */}
                <div className="bg-[#F6F5F3] border border-[#EAE5DF] rounded-xl px-4 py-2.5 flex items-center gap-3 shrink-0">
                  {order.status === 'served' || order.status === 'paid' ? (
                    <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                  ) : (
                    <Clock className="w-5 h-5 text-[var(--brand-accent)]" />
                  )}
                  <div>
                    <p className="text-[11px] font-medium text-[#67625D]">
                      {order.status === 'served' || order.status === 'paid'
                        ? 'Completed'
                        : order.status === 'ready'
                          ? 'Kitchen Status'
                          : 'Estimated Arrival'}
                    </p>
                    <p className="text-sm font-bold font-mono tabular-nums text-[#171514]">
                      {order.status === 'served' || order.status === 'paid'
                        ? 'Delivered'
                        : order.status === 'ready'
                          ? 'Serving now'
                          : `~${remainingMin} min`}
                    </p>
                  </div>
                </div>
              </div>

              {/* ETA Progress Bar + 5-Stage Timeline */}
              <div className="space-y-4">
                <div className="h-2 w-full bg-[#EFECE7] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor:
                        order.status === 'ready' || order.status === 'served' || order.status === 'paid'
                          ? '#15803D'
                          : 'var(--brand-accent)',
                    }}
                  />
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {STAGES.map((stage, idx) => {
                    const reached = idx <= stageIdx;
                    const current = idx === stageIdx && order.status !== 'paid';
                    return (
                      <div key={stage.key} className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                              reached
                                ? 'bg-[var(--brand-accent)] text-white'
                                : 'bg-[#EFECE7] text-[#8B857E]'
                            }`}
                          >
                            {idx < stageIdx || order.status === 'paid' ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              idx + 1
                            )}
                          </span>
                          <span
                            className={`text-xs font-semibold truncate ${
                              current
                                ? 'text-[var(--brand-accent)]'
                                : reached
                                  ? 'text-[#171514]'
                                  : 'text-[#8B857E]'
                            }`}
                          >
                            {stage.label}
                          </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-[#78716C] pl-6">
                          {stage.caption}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Kitchen Note & Course Hold Notices */}
              {(order.notes || order.courseHold) && (
                <div className="flex flex-col sm:flex-row gap-2.5 text-xs">
                  {order.notes && (
                    <div className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FEF9EC] border border-[#F5E1B2] text-[#92400E]">
                      <span className="font-semibold">Kitchen note:</span> {order.notes}
                    </div>
                  )}
                  {order.courseHold && (
                    <div className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] text-[#24346B]">
                      <span className="font-semibold">Course 2 held:</span> Mains will fire when
                      you finish starters.
                    </div>
                  )}
                </div>
              )}

              {/* Per-Dish Kitchen Station Progress */}
              <div className="pt-4 border-t border-[#F0ECE6] space-y-2.5">
                <p className="text-xs font-semibold text-[#57524D]">Live dish status by station</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {order.items.map((item) => {
                    const Icon = StationIcon(item.station);
                    const isDone = item.stationStatus === 'done';
                    const isCooking = item.stationStatus === 'cooking';
                    return (
                      <div
                        key={item.lineId}
                        className="px-3.5 py-2.5 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 text-[#78716C] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#171514] truncate">
                              {item.name}{' '}
                              <span className="font-mono text-xs text-[#67625D]">
                                ×{item.quantity}
                              </span>
                            </p>
                            <p className="text-[11px] text-[#78716C] capitalize">
                              {item.station} station · Size {item.size}
                            </p>
                            {item.modifiers && item.modifiers.length > 0 && (
                              <p className="text-[11px] text-[#57524D] truncate">
                                + {item.modifiers.join(', ')}
                              </p>
                            )}
                            {item.note && (
                              <p className="text-[11px] text-[#9A5B13] truncate">
                                Note: {item.note}
                              </p>
                            )}
                          </div>
                        </div>

                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            item.held
                              ? 'text-[#24346B]'
                              : isDone
                                ? 'text-[#15803D]'
                                : isCooking
                                  ? 'text-[#B45309]'
                                  : 'text-[#78716C]'
                          }`}
                        >
                          {item.held
                            ? 'Hold C2'
                            : isDone
                              ? 'Ready'
                              : isCooking
                                ? 'Cooking'
                                : 'Queued'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick Footer CTA */}
              {order.status !== 'paid' && (
                <div className="flex items-center justify-between pt-3 border-t border-[#F0ECE6] gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('menu')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#57524D] hover:text-[#171514]"
                  >
                    <UtensilsCrossed className="w-3.5 h-3.5" />
                    Add more items
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('pay')}
                    className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    Ready to Split &amp; Pay →
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
