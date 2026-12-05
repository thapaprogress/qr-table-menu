import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCheck,
  Flame,
  History,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sun,
  Utensils,
  Volume2,
  VolumeX,
  Wine,
} from 'lucide-react';
import { useWakeLock } from '../../hooks/useWakeLock';
import { printThermalKot } from '../../lib/print';
import { playKitchenChime } from '../../lib/sound';
import type {
  KitchenStation,
  MenuItemRecord,
  OrderRecord,
  RestaurantConfig,
} from '../../types';

interface KdsViewProps {
  restaurant: RestaurantConfig;
  orders: OrderRecord[];
  menuItems: MenuItemRecord[];
  onToggleItem: (order: OrderRecord, lineId: string) => Promise<void>;
  onBumpStation: (order: OrderRecord, station: KitchenStation) => Promise<void>;
  onFireHeldCourses: (order: OrderRecord) => Promise<void>;
  onToggle86Dish: (item: MenuItemRecord) => Promise<void>;
  onToggleRush: (order: OrderRecord) => Promise<void>;
  onRecallOrder: (order: OrderRecord) => Promise<void>;
  onAddEta: (order: OrderRecord, deltaMins: number) => Promise<void>;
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

function getUrgencyStyle(minutes: number, isRush: boolean) {
  if (isRush || minutes >= 5) {
    return {
      label: isRush ? 'RUSH' : 'Overdue',
      timerBg: 'bg-[#B91C1C] text-white',
      textAccent: 'text-[#B91C1C]',
      border: 'border-[#F87171]',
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
  restaurant,
  orders,
  menuItems,
  onToggleItem,
  onBumpStation,
  onFireHeldCourses,
  onToggle86Dish,
  onToggleRush,
  onRecallOrder,
  onAddEta,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [stationFilter, setStationFilter] = useState<'all' | KitchenStation>('all');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showRecallDrawer, setShowRecallDrawer] = useState(false);
  const [show86Drawer, setShow86Drawer] = useState(false);
  const [search86, setSearch86] = useState('');

  const { isSupported: wakeSupported, isLocked: wakeLocked, toggleWakeLock } = useWakeLock();
  const seenOrderIdsRef = useRef<Set<string> | null>(null);

  // Live 1-second timer tick
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Active tickets in kitchen (confirmed/preparing) — Rush tickets pinned first, then FIFO
  const activeKitchenOrders = useMemo(() => {
    return orders
      .filter((o) => o.status === 'confirmed' || o.status === 'preparing')
      .sort((a, b) => {
        if (a.isRush !== b.isRush) return a.isRush ? -1 : 1;
        return a.createdAtMs - b.createdAtMs;
      });
  }, [orders]);

  // All-Day Prep Summary: total remaining active dish quantities across open kitchen tickets
  const allDayCounts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; station: KitchenStation }>();
    for (const ord of activeKitchenOrders) {
      for (const line of ord.items) {
        if (line.stationStatus === 'done' || line.held) continue;
        if (stationFilter !== 'all' && line.station !== stationFilter) continue;
        const key = `${line.name}::${line.station}`;
        const prev = map.get(key);
        if (prev) {
          prev.qty += line.quantity;
        } else {
          map.set(key, { name: line.name, qty: line.quantity, station: line.station });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [activeKitchenOrders, stationFilter]);

  const outOfStockCount = useMemo(
    () => menuItems.filter((m) => !m.available || m.stockCount === 0).length,
    [menuItems]
  );

  const filtered86Menu = useMemo(() => {
    if (!search86.trim()) return menuItems;
    const q = search86.toLowerCase();
    return menuItems.filter(
      (m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
    );
  }, [menuItems, search86]);

  // Bumped/completed tickets eligible for Recall
  const bumpedOrders = useMemo(() => {
    return orders
      .filter((o) => o.status === 'ready' || o.status === 'served')
      .sort((a, b) => (b.bumpedAtMs || b.updatedAtMs) - (a.bumpedAtMs || a.updatedAtMs));
  }, [orders]);

  // Audio chime alert when new ticket enters KDS
  useEffect(() => {
    const currentIds = new Set(activeKitchenOrders.map((o) => o.id));
    if (seenOrderIdsRef.current === null) {
      seenOrderIdsRef.current = currentIds;
      return;
    }

    let hasNew = false;
    let hasRush = false;
    for (const o of activeKitchenOrders) {
      if (!seenOrderIdsRef.current.has(o.id)) {
        hasNew = true;
        if (o.isRush) hasRush = true;
      }
    }
    seenOrderIdsRef.current = currentIds;

    if (hasNew && soundEnabled) {
      playKitchenChime(hasRush ? 'rush' : 'new');
    }
  }, [activeKitchenOrders, soundEnabled]);

  const visibleStations = useMemo(
    () =>
      stationFilter === 'all'
        ? STATIONS
        : STATIONS.filter((s) => s.id === stationFilter),
    [stationFilter]
  );

  return (
    <div className="space-y-6">
      {/* Top KDS Control Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Kitchen Display System</h1>
          <p className="text-sm text-[#67625D]">
            All-day batch prep, course firing, 86 quick stock-out, thermal KOT print, and audio alerts.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {/* Station Filter */}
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

          {/* Screen Wake Lock Toggle */}
          {wakeSupported && (
            <button
              type="button"
              onClick={() => void toggleWakeLock()}
              title="Prevent kitchen tablet screen from sleeping"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap min-h-[38px] ${
                wakeLocked
                  ? 'bg-[#15803D] text-white border-[#15803D]'
                  : 'bg-white text-[#57524D] border-[#E6E1DA] hover:text-[#171514]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              {wakeLocked ? 'Awake On' : 'Keep Awake'}
            </button>
          )}

          {/* Audio Chime Toggle & Test */}
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playKitchenChime('new');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap min-h-[38px] ${
              soundEnabled
                ? 'bg-[#171514] text-white border-[#171514]'
                : 'bg-white text-[#57524D] border-[#E6E1DA]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {soundEnabled ? 'Chime On' : 'Muted'}
          </button>

          {/* 86 Quick Out-of-Stock Drawer Toggle */}
          <button
            type="button"
            onClick={() => {
              setShow86Drawer((prev) => !prev);
              setShowRecallDrawer(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap min-h-[38px] ${
              show86Drawer
                ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                : 'bg-white text-[#171514] border-[#E6E1DA] hover:border-[#B91C1C]'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            86 Menu {outOfStockCount > 0 ? `(${outOfStockCount})` : ''}
          </button>

          {/* Recall Bumped Drawer Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowRecallDrawer((prev) => !prev);
              setShow86Drawer(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap min-h-[38px] ${
              showRecallDrawer
                ? 'bg-[var(--brand-accent)] text-white border-[var(--brand-accent)]'
                : 'bg-white text-[#171514] border-[#E6E1DA] hover:border-[#CFC8BE]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Recall ({bumpedOrders.length})
          </button>
        </div>
      </div>

      {/* All-Day Prep Summary Bar */}
      <section className="bg-white border border-[#E6E1DA] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="shrink-0 pr-3 sm:border-r border-[#EAE5DF]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
            All-Day Prep
          </p>
          <p className="text-xs font-mono font-bold text-[#171514]">
            {allDayCounts.reduce((s, d) => s + d.qty, 0)} active portions
          </p>
        </div>

        {allDayCounts.length === 0 ? (
          <p className="text-xs text-[#78716C]">
            No active items on the line right now. Incoming tickets aggregate here automatically.
          </p>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            {allDayCounts.map((entry) => (
              <div
                key={`${entry.name}-${entry.station}`}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#EAE5DF] shrink-0"
              >
                <span className="text-xs font-semibold text-[#171514]">{entry.name}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-[#171514] text-white text-xs font-mono font-bold tabular-nums">
                  ×{entry.qty}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 86 Quick Out-of-Stock Kitchen Drawer */}
      {show86Drawer && (
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#171514]">
                86 Quick Out-of-Stock Toggle
              </h2>
              <p className="text-xs text-[#67625D]">
                Instantly mark a dish Sold Out across all Guest QR menus when ingredients run low.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8B857E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search86}
                  onChange={(e) => setSearch86(e.target.value)}
                  placeholder="Find dish..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-[#F6F5F3] border border-[#E6E1DA] rounded-lg focus:outline-none focus:border-[var(--brand-accent)]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShow86Drawer(false)}
                className="text-xs font-semibold text-[#67625D] hover:text-[#171514] px-2"
              >
                Close
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto pr-1">
            {filtered86Menu.map((item) => {
              const isOut = !item.available || item.stockCount === 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void onToggle86Dish(item)}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                    isOut
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                      : 'bg-[#FAF9F7] border-[#EAE5DF] text-[#171514] hover:border-[#171514]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{item.name}</p>
                    <p className="text-[11px] opacity-75">
                      {item.stockCount >= 0 ? `${item.stockCount} left` : 'Unlimited'} · {item.station}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-1 rounded-md shrink-0 ${
                      isOut ? 'bg-[#B91C1C] text-white' : 'bg-[#15803D]/15 text-[#15803D]'
                    }`}
                  >
                    {isOut ? '86 OUT' : 'LIVE'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Recall Bumped Tickets Panel */}
      {showRecallDrawer && (
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#171514]">Recently Bumped Tickets</h2>
              <p className="text-xs text-[#67625D]">
                Recall any completed ticket back to active kitchen screens for refire or adjustment.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRecallDrawer(false)}
              className="text-xs font-semibold text-[#67625D] hover:text-[#171514]"
            >
              Close
            </button>
          </div>

          {bumpedOrders.length === 0 ? (
            <p className="text-sm text-[#78716C] py-2">
              No bumped tickets yet in this service shift.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {bumpedOrders.slice(0, 9).map((ord) => (
                <div
                  key={ord.id}
                  className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#171514] font-mono">
                      {ord.orderNumber} · {ord.tableNumber}
                    </p>
                    <p className="text-xs text-[#67625D] truncate">
                      {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRecallOrder(ord)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#171514] text-white text-xs font-semibold hover:bg-[var(--brand-accent)] transition-colors shrink-0 min-h-[36px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Recall
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Urgency Legend */}
      <div className="flex items-center flex-wrap gap-x-5 gap-y-2 text-xs text-[#67625D]">
        <span>Priority states:</span>
        <span className="font-semibold text-[#15803D]">On time (&lt; 3m)</span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-[#B45309]">Hurry (3–5m)</span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-[#B91C1C]">Overdue (5m+) / RUSH Pinned</span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-[#24346B]">Hold C2 (Course 2 Waiting)</span>
      </div>

      {/* 3-Column Station Grid */}
      <div
        className={`grid grid-cols-1 gap-6 items-start ${
          visibleStations.length === 1 ? 'max-w-xl' : 'lg:grid-cols-3'
        }`}
      >
        {visibleStations.map((station) => {
          const Icon = station.icon;
          const stationTickets = activeKitchenOrders
            .map((order) => ({
              order,
              stationItems: order.items.filter((item) => item.station === station.id),
            }))
            .filter((entry) => entry.stationItems.length > 0)
            .filter((entry) => entry.stationItems.some((item) => item.stationStatus !== 'done'));

          return (
            <section
              key={station.id}
              className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4"
            >
              {/* Station Header */}
              <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#F6F5F3] text-[var(--brand-accent)] flex items-center justify-center">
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

              {stationTickets.length === 0 ? (
                <div className="py-10 text-center space-y-1">
                  <p className="text-sm font-medium text-[#171514]">All clear</p>
                  <p className="text-xs text-[#78716C]">
                    No active tickets at {station.label}.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {stationTickets.map(({ order, stationItems }) => {
                    const elapsed = formatElapsed(order.createdAtMs, nowMs);
                    const urgency = getUrgencyStyle(elapsed.minutes, order.isRush);
                    const hasHeldInStation = stationItems.some((i) => i.held);

                    return (
                      <article
                        key={`${station.id}-${order.id}`}
                        className={`rounded-xl border p-4 space-y-3.5 transition-colors ${
                          order.isRush ? 'bg-[#FEF2F2]/60' : 'bg-[#FAF9F7]'
                        } ${urgency.border}`}
                      >
                        {/* Ticket Meta Row */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs flex-wrap">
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
                              {urgency.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => printThermalKot(restaurant, order, station.id)}
                              title="Print 80mm KOT slip"
                              className="p-1.5 rounded-lg bg-white border border-[#E6E1DA] text-[#57524D] hover:text-[#171514]"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <span
                              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold tabular-nums ${urgency.timerBg}`}
                            >
                              {elapsed.text}
                            </span>
                          </div>
                        </div>

                        {/* Order Kitchen Note */}
                        {order.notes && (
                          <div className="px-3 py-2 rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/40 text-xs font-semibold text-[#92400E]">
                            NOTE: {order.notes}
                          </div>
                        )}

                        {/* Interactive Dish Lines */}
                        <ul className="space-y-1.5">
                          {stationItems.map((item) => {
                            const done = item.stationStatus === 'done';
                            return (
                              <li key={item.lineId}>
                                <button
                                  type="button"
                                  disabled={Boolean(item.held)}
                                  onClick={() => onToggleItem(order, item.lineId)}
                                  className={`w-full px-3 py-2.5 rounded-lg text-left flex items-start justify-between gap-2 transition-colors min-h-[42px] ${
                                    item.held
                                      ? 'bg-[#EEF2FF] border border-[#C7D2FE] text-[#24346B] cursor-not-allowed'
                                      : done
                                        ? 'bg-[#E9F5EE] text-[#15803D]'
                                        : 'bg-white border border-[#EAE5DF] text-[#171514] hover:border-[var(--brand-accent)]'
                                  }`}
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <span
                                      className={`block text-sm font-semibold ${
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
                                    {item.modifiers && item.modifiers.length > 0 && (
                                      <span className="block text-[11px] font-medium text-[#57524D]">
                                        + {item.modifiers.join(', ')}
                                      </span>
                                    )}
                                    {item.note && (
                                      <span className="block text-[11px] font-semibold text-[#B45309]">
                                        NOTE: {item.note}
                                      </span>
                                    )}
                                  </div>

                                  <span className="shrink-0 mt-0.5">
                                    {item.held ? (
                                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#24346B] text-white">
                                        HOLD C2
                                      </span>
                                    ) : done ? (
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

                        {/* Fire Held Course 2 Button if applicable */}
                        {(hasHeldInStation || order.courseHold) && (
                          <button
                            type="button"
                            onClick={() => void onFireHeldCourses(order)}
                            className="w-full py-2 px-3 rounded-lg bg-[#24346B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 min-h-[36px]"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Fire Held Course 2 Now
                          </button>
                        )}

                        {/* Quick Controls: Rush Flag, +5m ETA, Bump Station */}
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onToggleRush(order)}
                            className={`px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition-colors min-h-[38px] ${
                              order.isRush
                                ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                : 'bg-white text-[#57524D] border-[#E6E1DA] hover:text-[#B91C1C]'
                            }`}
                            title="Pin ticket to top as Rush Priority"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Rush
                          </button>

                          <button
                            type="button"
                            onClick={() => onAddEta(order, 5)}
                            className="px-2.5 py-2 rounded-lg text-xs font-semibold font-mono bg-white text-[#57524D] border border-[#E6E1DA] hover:text-[#171514] inline-flex items-center gap-0.5 min-h-[38px]"
                            title="Add 5 minutes to guest ETA"
                          >
                            <Plus className="w-3 h-3" />
                            5m
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (soundEnabled) playKitchenChime('ready');
                              void onBumpStation(order, station.id);
                            }}
                            className="flex-1 py-2 px-3 rounded-lg bg-[#171514] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[var(--brand-accent)] transition-colors min-h-[38px]"
                          >
                            <CheckCheck className="w-4 h-4" />
                            Bump {station.label}
                          </button>
                        </div>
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
