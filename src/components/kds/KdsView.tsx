import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCheck, Flame, Utensils, Wine } from 'lucide-react';
import type { KitchenStation, OrderRecord } from '../../types';

interface KdsViewProps {
  orders: OrderRecord[];
  onToggleItem: (order: OrderRecord, lineId: string) => Promise<void>;
  onBumpStation: (order: OrderRecord, station: KitchenStation) => Promise<void>;
}

const STATIONS: {
  id: KitchenStation;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'grill', label: 'Grill', subtitle: 'Tandoor & Biryani', icon: Flame },
  { id: 'fry', label: 'Fry', subtitle: 'Starters & Warm Desserts', icon: Utensils },
  { id: 'bar', label: 'Bar', subtitle: 'Coolers, Lassi & Coffee', icon: Wine },
];

function formatElapsed(createdAtMs: number, nowMs: number): {
  text: string;
  minutes: number;
} {
  const totalSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return {
    text: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    minutes: mins,
  };
}

function getUrgencyStyle(minutes: number) {
  if (minutes >= 5) {
    return {
      label: 'Overdue',
      timerBg: 'bg-[#B91C1C] text-white',
      textAccent: 'text-[#B91C1C]',
      border: 'border-[#FCA5A5]',
    };
  }
  if (minutes >= 3) {
    return {
      label: 'Hurry',
      timerBg: 'bg-[#B45309] text-white',
      textAccent: 'text-[#B45309]',
      border: 'border-[#FCD34D]',
    };
  }
  return {
    label: 'On time',
    timerBg: 'bg-[#171514] text-white',
    textAccent: 'text-[#15803D]',
    border: 'border-[#E6E1DA]',
  };
}

export const KdsView: React.FC<KdsViewProps> = ({
  orders,
  onToggleItem,
  onBumpStation,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [stationFilter, setStationFilter] = useState<'all' | KitchenStation>('all');
  const [showReady, setShowReady] = useState(false);

  // Live 1-second timer tick for KDS tickets
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Orders active in kitchen (confirmed/preparing, or ready if toggled)
  const kitchenOrders = useMemo(() => {
    return orders
      .filter((o) => {
        if (o.status === 'confirmed' || o.status === 'preparing') return true;
        if (showReady && (o.status === 'ready' || o.status === 'served')) return true;
        return false;
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs); // Oldest tickets first (FIFO)
  }, [orders, showReady]);

  const visibleStations = useMemo(
    () =>
      stationFilter === 'all'
        ? STATIONS
        : STATIONS.filter((s) => s.id === stationFilter),
    [stationFilter]
  );

  return (
    <div className="space-y-6">
      {/* Header & Station Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Kitchen Display System</h1>
          <p className="text-sm text-[#67625D]">
            Live orders routed automatically by station · Tap items to complete or bump tickets.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center gap-1 bg-white border border-[#E6E1DA] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setStationFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                stationFilter === 'all'
                  ? 'bg-[#171514] text-white'
                  : 'text-[#67625D] hover:text-[#171514]'
              }`}
            >
              All Stations
            </button>
            {STATIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStationFilter(s.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  stationFilter === s.id
                    ? 'bg-[#171514] text-white'
                    : 'text-[#67625D] hover:text-[#171514]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowReady((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              showReady
                ? 'bg-[#15803D] text-white border-[#15803D]'
                : 'bg-white text-[#57524D] border-[#E6E1DA] hover:text-[#171514]'
            }`}
          >
            {showReady ? 'Showing completed' : 'Show completed'}
          </button>
        </div>
      </div>

      {/* Urgency Legend */}
      <div className="flex items-center flex-wrap gap-x-5 gap-y-2 text-xs text-[#67625D]">
        <span>Timer priority:</span>
        <span className="font-semibold text-[#15803D]">On time (&lt; 3m)</span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-[#B45309]">Hurry (3–5m)</span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-[#B91C1C]">Overdue (5m+)</span>
      </div>

      {/* 3-Column Station Grid */}
      <div
        className={`grid grid-cols-1 gap-6 items-start ${
          visibleStations.length === 1 ? 'max-w-xl' : 'lg:grid-cols-3'
        }`}
      >
        {visibleStations.map((station) => {
          const Icon = station.icon;
          const stationTickets = kitchenOrders
            .map((order) => ({
              order,
              stationItems: order.items.filter((item) => item.station === station.id),
            }))
            .filter((entry) => entry.stationItems.length > 0)
            .filter((entry) =>
              showReady ? true : entry.stationItems.some((item) => item.stationStatus !== 'done')
            );

          return (
            <section
              key={station.id}
              className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4"
            >
              {/* Station Column Header */}
              <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#F6F5F3] text-[#7D1D34] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#171514]">{station.label}</h2>
                    <p className="text-xs text-[#78716C]">{station.subtitle}</p>
                  </div>
                </div>
                <span className="w-7 h-7 rounded-full bg-[#171514] text-white text-xs font-mono font-bold tabular-nums flex items-center justify-center">
                  {stationTickets.length}
                </span>
              </div>

              {/* Station Tickets */}
              {stationTickets.length === 0 ? (
                <div className="py-10 text-center space-y-1">
                  <p className="text-sm font-medium text-[#171514]">All clear</p>
                  <p className="text-xs text-[#78716C]">
                    No pending tickets at the {station.label} station.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {stationTickets.map(({ order, stationItems }) => {
                    const elapsed = formatElapsed(order.createdAtMs, nowMs);
                    const urgency = getUrgencyStyle(elapsed.minutes);
                    const allStationDone = stationItems.every((i) => i.stationStatus === 'done');

                    return (
                      <article
                        key={`${station.id}-${order.id}`}
                        className={`rounded-xl border p-4 space-y-3.5 transition-colors ${
                          allStationDone
                            ? 'bg-[#F0FDF4]/60 border-[#BBF7D0]'
                            : `bg-[#FAF9F7] ${urgency.border}`
                        }`}
                      >
                        {/* Ticket Meta Header */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-[#171514]">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true" className="text-[#A8A29E]">
                              ·
                            </span>
                            <span className="font-mono font-semibold text-[#57524D]">
                              {order.tableNumber}
                            </span>
                            <span aria-hidden="true" className="text-[#A8A29E]">
                              ·
                            </span>
                            <span className={`font-semibold ${urgency.textAccent}`}>
                              {allStationDone ? 'Done' : urgency.label}
                            </span>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold tabular-nums ${
                              allStationDone ? 'bg-[#15803D] text-white' : urgency.timerBg
                            }`}
                          >
                            {elapsed.text}
                          </span>
                        </div>

                        {/* Interactive Item Lines */}
                        <ul className="space-y-1.5">
                          {stationItems.map((item) => {
                            const done = item.stationStatus === 'done';
                            return (
                              <li key={item.lineId}>
                                <button
                                  type="button"
                                  onClick={() => onToggleItem(order, item.lineId)}
                                  className={`w-full px-3 py-2.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors min-h-[42px] ${
                                    done
                                      ? 'bg-[#E9F5EE] text-[#15803D]'
                                      : 'bg-white border border-[#EAE5DF] text-[#171514] hover:border-[#7D1D34]'
                                  }`}
                                >
                                  <span
                                    className={`text-sm font-semibold ${
                                      done ? 'line-through opacity-75' : ''
                                    }`}
                                  >
                                    {item.name}{' '}
                                    <span className="font-mono text-xs">×{item.quantity}</span>
                                    {item.size !== 'M' && (
                                      <span className="text-xs font-normal text-[#78716C] ml-1">
                                        ({item.size})
                                      </span>
                                    )}
                                  </span>

                                  <span className="shrink-0">
                                    {done ? (
                                      <Check className="w-4 h-4 text-[#15803D]" />
                                    ) : (
                                      <span className="text-[11px] font-medium text-[#78716C] capitalize">
                                        {item.stationStatus}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>

                        {/* Bump Station Button */}
                        {!allStationDone && (
                          <button
                            type="button"
                            onClick={() => onBumpStation(order, station.id)}
                            className="w-full py-2.5 px-3 rounded-xl bg-[#171514] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#7D1D34] transition-colors min-h-[40px]"
                          >
                            <CheckCheck className="w-4 h-4" />
                            Complete {station.label} Ticket
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
