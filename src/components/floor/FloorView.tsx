import React, { useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  ExternalLink,
  Grid2X2,
  Map as MapIcon,
  Move,
  Play,
  Users,
} from 'lucide-react';
import { FLOOR_WAITERS } from '../../data/seedData';
import type {
  FloorZone,
  OrderRecord,
  RestaurantConfig,
  TableRecord,
  TableShape,
  TableStatus,
  WaiterCallRecord,
  WaitlistEntryRecord,
  WaitlistStatus,
} from '../../types';

interface FloorViewProps {
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  orders: OrderRecord[];
  waiterCalls: WaiterCallRecord[];
  waitlist: WaitlistEntryRecord[];
  onConfirmOrder: (order: OrderRecord) => Promise<void>;
  onFireHeldCourses: (order: OrderRecord) => Promise<void>;
  onMarkServed: (order: OrderRecord) => Promise<void>;
  onUpdateCall: (call: WaiterCallRecord, status: 'acknowledged' | 'resolved') => Promise<void>;
  onSetTableStatus: (tableId: string, status: TableStatus) => Promise<void>;
  onSaveTable: (
    input: Partial<TableRecord> & {
      id?: string;
      tableNumber: string;
      label: string;
      seats: number;
    }
  ) => Promise<void>;
  onUpdateWaitlistStatus: (entry: WaitlistEntryRecord, status: WaitlistStatus) => Promise<void>;
  onOpenGuestTable: (tableId: string) => void;
}

const ZONES: ('All' | FloorZone)[] = ['All', 'Main Hall', 'Patio', 'VIP'];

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
  waitlist,
  onConfirmOrder,
  onFireHeldCourses,
  onMarkServed,
  onUpdateCall,
  onSetTableStatus,
  onSaveTable,
  onUpdateWaitlistStatus,
  onOpenGuestTable,
}) => {
  const [selectedTableId, setSelectedTableId] = useState<string>('T07');
  const [zoneFilter, setZoneFilter] = useState<'All' | FloorZone>('All');
  const [viewMode, setViewMode] = useState<'grid' | 'canvas'>('grid');
  const [editLayout, setEditLayout] = useState(false);

  // Dragging state for Visual Floor Plan
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);

  const visibleTables = useMemo(
    () =>
      zoneFilter === 'All'
        ? tables
        : tables.filter((t) => t.zone === zoneFilter),
    [tables, zoneFilter]
  );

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

  const activeWaitlist = useMemo(
    () => waitlist.filter((w) => w.status === 'waiting' || w.status === 'notified'),
    [waitlist]
  );

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? visibleTables[0] ?? tables[0],
    [tables, visibleTables, selectedTableId]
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

  const handleCanvasPointerDown = (e: React.PointerEvent, table: TableRecord) => {
    setSelectedTableId(table.id);
    if (!editLayout) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(table.id);
    setDragPos({ x: table.posX, y: table.posY });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (!draggingId || !editLayout || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.round(Math.min(90, Math.max(10, ((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.round(Math.min(88, Math.max(12, ((e.clientY - rect.top) / rect.height) * 100)));
    setDragPos({ x, y });
  };

  const handleCanvasPointerUp = async () => {
    if (!draggingId || !dragPos) {
      setDraggingId(null);
      setDragPos(null);
      return;
    }
    const target = tables.find((t) => t.id === draggingId);
    const finalPos = dragPos;
    setDraggingId(null);
    setDragPos(null);
    if (target) {
      await onSaveTable({
        ...target,
        posX: finalPos.x,
        posY: finalPos.y,
      });
    }
  };

  const getWaiterForTable = (tableId: string) =>
    tables.find((t) => t.id === tableId)?.assignedWaiter || 'Floor Team';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Floor Operations</h1>
          <p className="text-sm text-[#67625D]">
            Zones, waiter assignments, visual drag-and-drop floor plan, Course 2 firing, and live waitlist.
          </p>
        </div>

        <div className="flex items-center gap-5 text-sm text-[#57524D] font-mono tabular-nums">
          <span>
            Pending: <strong className="text-[var(--brand-accent)]">{pendingOrders.length}</strong>
          </span>
          <span>
            Calls: <strong className="text-[#B91C1C]">{openCalls.length}</strong>
          </span>
          <span>
            Ready: <strong className="text-[#15803D]">{readyOrders.length}</strong>
          </span>
          <span>
            Waitlist: <strong className="text-[#24346B]">{activeWaitlist.length}</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Zone Filter + Floor Grid / Interactive Visual Floor Plan */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Zone Filter Pills */}
              <div className="flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-xl overflow-x-auto">
                {ZONES.map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoneFilter(z)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      zoneFilter === z
                        ? 'bg-[#171514] text-white'
                        : 'text-[#67625D] hover:text-[#171514]'
                    }`}
                  >
                    {z}
                  </button>
                ))}
              </div>

              {/* Grid vs Visual Floor Plan + Edit Layout */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('grid');
                      setEditLayout(false);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-white text-[#171514] shadow-xs'
                        : 'text-[#67625D]'
                    }`}
                  >
                    <Grid2X2 className="w-3.5 h-3.5" />
                    Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('canvas')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      viewMode === 'canvas'
                        ? 'bg-white text-[#171514] shadow-xs'
                        : 'text-[#67625D]'
                    }`}
                  >
                    <MapIcon className="w-3.5 h-3.5" />
                    Floor Plan
                  </button>
                </div>

                {viewMode === 'canvas' && (
                  <button
                    type="button"
                    onClick={() => setEditLayout((p) => !p)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      editLayout
                        ? 'bg-[var(--brand-accent)] text-white border-[var(--brand-accent)]'
                        : 'bg-white text-[#171514] border-[#E6E1DA]'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    {editLayout ? 'Done Moving' : 'Edit Layout'}
                  </button>
                )}
              </div>
            </div>

            {viewMode === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {visibleTables.map((t) => {
                  const meta = statusMeta(t.status);
                  const isSelected = t.id === selectedTable.id;
                  const openOrders = orders.filter(
                    (o) => o.tableId === t.id && o.status !== 'paid'
                  );
                  const hasHold = openOrders.some((o) => o.courseHold);

                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTableId(t.id)}
                      className={`rounded-2xl border p-4 text-center flex flex-col items-center gap-2.5 transition-all ${
                        isSelected
                          ? 'bg-[#F6F5F3] border-[var(--brand-accent)] ring-2 ring-[var(--brand-accent)]/15'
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
                        className={`w-full py-1 px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap ${meta.chipBg}`}
                      >
                        {meta.label}
                      </span>

                      <div className="text-[11px] text-[#67625D] truncate w-full">
                        {t.assignedWaiter || 'Unassigned'} · {t.zone}
                      </div>

                      {hasHold ? (
                        <span className="text-[10px] font-bold text-[#24346B]">
                          Course 2 Held
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#78716C] font-mono tabular-nums">
                          {openOrders.length > 0
                            ? `${openOrders.length} ticket${openOrders.length > 1 ? 's' : ''}`
                            : 'No open bill'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Interactive Visual Floor Plan Canvas */
              <div className="space-y-2">
                {editLayout && (
                  <p className="text-xs font-medium text-[var(--brand-accent)]">
                    Drag any table on the room canvas to reposition it — changes save live to Firestore.
                  </p>
                )}
                <div
                  ref={canvasRef}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={() => void handleCanvasPointerUp()}
                  className="relative w-full h-[420px] rounded-2xl border border-[#E6E1DA] bg-[#FAF9F7] overflow-hidden select-none touch-none"
                  style={{
                    backgroundImage:
                      'radial-gradient(#D6D1CA 1px, transparent 1px)',
                    backgroundSize: '20px 20px',
                  }}
                >
                  {/* Subtle Zone Labels */}
                  <span className="absolute top-3 left-3 text-[10px] font-mono uppercase tracking-wider text-[#A8A29E] pointer-events-none">
                    Main Hall &amp; Entrance
                  </span>
                  <span className="absolute bottom-3 right-3 text-[10px] font-mono uppercase tracking-wider text-[#A8A29E] pointer-events-none">
                    Patio &amp; VIP Lounge
                  </span>

                  {visibleTables.map((t) => {
                    const isDragging = draggingId === t.id;
                    const x = isDragging && dragPos ? dragPos.x : t.posX;
                    const y = isDragging && dragPos ? dragPos.y : t.posY;
                    const isSelected = t.id === selectedTable.id;
                    const shapeCls =
                      t.shape === 'round'
                        ? 'rounded-full w-20 h-20'
                        : t.shape === 'rect'
                          ? 'rounded-2xl w-28 h-16'
                          : 'rounded-2xl w-20 h-20';
                    const statusBg =
                      t.status === 'needs_help'
                        ? 'bg-[#B91C1C] text-white border-[#991B1B]'
                        : t.status === 'occupied'
                          ? 'bg-[#15803D] text-white border-[#166534]'
                          : t.status === 'waiter_here'
                            ? 'bg-[#171514] text-white border-[#171514]'
                            : 'bg-white text-[#171514] border-[#CFC8BE]';

                    return (
                      <div
                        key={t.id}
                        role="button"
                        tabIndex={0}
                        onPointerDown={(e) => handleCanvasPointerDown(e, t)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setSelectedTableId(t.id);
                        }}
                        style={{
                          left: `${x}%`,
                          top: `${y}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className={`absolute border-2 flex flex-col items-center justify-center p-1.5 text-center transition-shadow ${shapeCls} ${statusBg} ${
                          editLayout ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                        } ${isSelected ? 'ring-4 ring-[var(--brand-accent)]/35 z-20' : 'z-10'}`}
                      >
                        <span className="text-xs font-bold font-mono leading-none">
                          {t.tableNumber.replace('T0', 'T')}
                        </span>
                        <span className="text-[10px] opacity-85 leading-tight mt-0.5 truncate max-w-full">
                          {t.assignedWaiter || `${t.seats}p`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Selected Table Control Strip (Status, Zone, Waiter, Shape, Fire Course 2) */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-semibold text-[#171514]">
                    {selectedTable.label}
                  </h3>
                  <span className="text-xs font-mono text-[#78716C]">
                    · {selectedTable.zone} · {selectedTable.seats} seats · {selectedTableOrders.length} open
                  </span>
                </div>
                <p className="text-xs text-[#67625D]">
                  Assign waiter, zone, shape, or update floor occupancy in real time.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenGuestTable(selectedTable.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6E1DA] text-xs font-semibold text-[var(--brand-accent)] hover:border-[var(--brand-accent)] whitespace-nowrap min-h-[38px]"
              >
                Open Guest View
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#F0ECE6]">
              <div>
                <label className="block text-[11px] font-semibold text-[#67625D] mb-1">
                  Assigned Waiter
                </label>
                <select
                  value={selectedTable.assignedWaiter}
                  onChange={(e) =>
                    void onSaveTable({ ...selectedTable, assignedWaiter: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs font-semibold bg-[#F6F5F3] border border-[#E6E1DA] rounded-lg"
                >
                  {FLOOR_WAITERS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#67625D] mb-1">
                  Floor Zone
                </label>
                <select
                  value={selectedTable.zone}
                  onChange={(e) =>
                    void onSaveTable({
                      ...selectedTable,
                      zone: e.target.value as FloorZone,
                    })
                  }
                  className="w-full px-3 py-2 text-xs font-semibold bg-[#F6F5F3] border border-[#E6E1DA] rounded-lg"
                >
                  <option value="Main Hall">Main Hall</option>
                  <option value="Patio">Patio</option>
                  <option value="VIP">VIP</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#67625D] mb-1">
                  Table Shape
                </label>
                <select
                  value={selectedTable.shape}
                  onChange={(e) =>
                    void onSaveTable({
                      ...selectedTable,
                      shape: e.target.value as TableShape,
                    })
                  }
                  className="w-full px-3 py-2 text-xs font-semibold bg-[#F6F5F3] border border-[#E6E1DA] rounded-lg"
                >
                  <option value="square">Square</option>
                  <option value="round">Round</option>
                  <option value="rect">Rectangle (Booth)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2 pt-1">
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

              {selectedTableOrders
                .filter((o) => o.courseHold)
                .map((heldOrd) => (
                  <button
                    key={heldOrd.id}
                    type="button"
                    onClick={() => void onFireHeldCourses(heldOrd)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#24346B] text-white text-xs font-semibold hover:opacity-95 min-h-[38px]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Fire Course 2 ({heldOrd.orderNumber})
                  </button>
                ))}
            </div>
          </section>
        </div>

        {/* Right 5 cols: Call Waiter Alerts, Order Routing & Live Waitlist */}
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
              <p className="text-sm text-[#78716C] py-2">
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
                        <p className="text-xs text-[#57524D] mt-0.5">
                          Server: <strong>{getWaiterForTable(call.tableId)}</strong> · {call.reason}
                        </p>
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
                          className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--brand-accent)] text-white text-xs font-semibold hover:opacity-95 transition-opacity min-h-[40px]"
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

          {/* Staff Floor Self-Order Confirmation & Course Firing Queue */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#171514]">Order Routing Queue</h2>
              <span className="text-xs font-mono text-[var(--brand-accent)] font-semibold">
                {pendingOrders.length} awaiting tap
              </span>
            </div>

            {pendingOrders.length === 0 && readyOrders.length === 0 && inProgressOrders.length === 0 ? (
              <p className="text-sm text-[#78716C] py-3">
                No active orders yet. Submit a Guest self-order to see it route here live.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 rounded-xl bg-[#FAF8F5] border border-[var(--brand-accent)]/30 space-y-3"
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
                        {ord.notes && (
                          <p className="text-[11px] font-semibold text-[#92400E] mt-1">
                            Note: {ord.notes}
                          </p>
                        )}
                      </div>
                      <span className="text-xs font-mono font-semibold text-[var(--brand-accent)] shrink-0">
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

                {inProgressOrders.slice(0, 4).map((ord) => (
                  <div
                    key={ord.id}
                    className="p-3.5 rounded-xl bg-[#F6F5F3] border border-[#EAE5DF] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-[#171514]">
                          <ChefHat className="w-4 h-4 text-[#15803D] shrink-0" />
                          <span className="font-mono">{ord.orderNumber}</span>
                          <span>· Table {ord.tableNumber.replace('T', '')}</span>
                        </div>
                        <p className="text-xs text-[#67625D] truncate mt-0.5">
                          {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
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

                    {ord.courseHold && (
                      <button
                        type="button"
                        onClick={() => void onFireHeldCourses(ord)}
                        className="w-full py-2 px-3 rounded-lg bg-[#24346B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Fire Mains (Course 2) to Kitchen
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Compact Live Waitlist Host Queue */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#171514]">Live Waitlist Queue</h2>
              <span className="text-xs font-mono text-[#24346B] font-semibold">
                {activeWaitlist.length} waiting
              </span>
            </div>

            {activeWaitlist.length === 0 ? (
              <p className="text-xs text-[#78716C]">No walk-in parties waiting right now.</p>
            ) : (
              <ul className="space-y-2.5">
                {activeWaitlist.slice(0, 4).map((entry) => (
                  <li
                    key={entry.id}
                    className="p-3 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#171514] truncate">
                        {entry.guestName} · {entry.partySize}p
                      </p>
                      <p className="text-[11px] text-[#67625D] truncate">
                        {entry.contactNote || 'Any zone'} ·{' '}
                        {entry.status === 'notified' ? 'Notified' : `~${entry.estimatedWaitMins}m`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {entry.status === 'waiting' && (
                        <button
                          type="button"
                          onClick={() => void onUpdateWaitlistStatus(entry, 'notified')}
                          className="px-2.5 py-1.5 rounded-lg bg-[#24346B] text-white text-[11px] font-semibold"
                        >
                          Notify
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onUpdateWaitlistStatus(entry, 'seated')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-[11px] font-semibold"
                      >
                        Seat
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
