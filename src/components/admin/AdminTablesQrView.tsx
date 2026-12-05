import React, { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  ExternalLink,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { FLOOR_WAITERS } from '../../data/seedData';
import { printQrTentCards } from '../../lib/print';
import type {
  FloorZone,
  RestaurantConfig,
  TableRecord,
  TableShape,
  TableStatus,
} from '../../types';

interface AdminTablesQrViewProps {
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  onSaveTable: (input: {
    id?: string;
    tableNumber: string;
    label: string;
    seats: number;
    qrToken?: string;
    status?: TableStatus;
    loyaltyPoints?: number;
    zone?: FloorZone;
    assignedWaiter?: string;
    posX?: number;
    posY?: number;
    shape?: TableShape;
  }) => Promise<void>;
  onDeleteTable: (table: TableRecord) => Promise<void>;
  onOpenGuestTable: (tableId: string) => void;
  onToast: (msg: string) => void;
}

export const AdminTablesQrView: React.FC<AdminTablesQrViewProps> = ({
  restaurant,
  tables,
  onSaveTable,
  onDeleteTable,
  onOpenGuestTable,
  onToast,
}) => {
  const [newNumber, setNewNumber] = useState(`T${String(tables.length + 1).padStart(2, '0')}`);
  const [newLabel, setNewLabel] = useState(`Table ${String(tables.length + 1).padStart(2, '0')}`);
  const [newSeats, setNewSeats] = useState(4);
  const [newZone, setNewZone] = useState<FloorZone>('Main Hall');
  const [newWaiter, setNewWaiter] = useState<string>(FLOOR_WAITERS[0]);
  const [newShape, setNewShape] = useState<TableShape>('square');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const qrRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const buildTableUrl = (t: TableRecord) => {
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    return `${base}/?table=${t.id}&token=${t.qrToken}`;
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveTable({
      tableNumber: newNumber,
      label: newLabel,
      seats: newSeats,
      zone: newZone,
      assignedWaiter: newWaiter,
      shape: newShape,
    });
    const nextNum = tables.length + 2;
    setNewNumber(`T${String(nextNum).padStart(2, '0')}`);
    setNewLabel(`Table ${String(nextNum).padStart(2, '0')}`);
  };

  const handleCopy = async (t: TableRecord) => {
    try {
      await navigator.clipboard.writeText(buildTableUrl(t));
    } catch {
      // Clipboard fallback
    }
    setCopiedId(t.id);
    onToast(`QR link copied for ${t.label}`);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const handleRotateToken = async (t: TableRecord) => {
    const nextToken = `sg-${t.tableNumber.toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`;
    await onSaveTable({
      ...t,
      qrToken: nextToken,
    });
  };

  const handlePrintCards = (targetTables: TableRecord[]) => {
    const cards = targetTables
      .map((t) => {
        const container = qrRefs.current[t.id];
        const svg = container?.querySelector('svg');
        return {
          tableNumber: t.tableNumber,
          label: t.label,
          seats: t.seats,
          zone: t.zone,
          svgMarkup: svg ? svg.outerHTML : '',
        };
      })
      .filter((c) => Boolean(c.svgMarkup));

    if (cards.length === 0) {
      onToast('Could not prepare QR cards for print');
      return;
    }
    printQrTentCards(restaurant, cards);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Tables &amp; Scannable QR Codes</h1>
          <p className="text-sm text-[#67625D]">
            Configure dining zones, waiter assignments, security tokens, and print-ready A4 QR tent cards.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handlePrintCards(tables)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#171514] text-white text-xs font-semibold hover:bg-[var(--brand-accent)] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Printer className="w-4 h-4" />
          Print All A4 QR Tent Cards
        </button>
      </div>

      {/* Add Table Form */}
      <form
        onSubmit={handleAddTable}
        className="bg-white border border-[#E6E1DA] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end"
      >
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#57524D]">Code</label>
          <input
            type="text"
            required
            placeholder="T09"
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#57524D]">Label</label>
          <input
            type="text"
            required
            placeholder="Table 09"
            maxLength={24}
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#57524D]">Seats</label>
          <input
            type="number"
            min={1}
            max={24}
            value={newSeats}
            onChange={(e) => setNewSeats(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#57524D]">Zone</label>
          <select
            value={newZone}
            onChange={(e) => setNewZone(e.target.value as FloorZone)}
            className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
          >
            <option value="Main Hall">Main Hall</option>
            <option value="Patio">Patio</option>
            <option value="VIP">VIP</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#57524D]">Waiter</label>
          <select
            value={newWaiter}
            onChange={(e) => setNewWaiter(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
          >
            {FLOOR_WAITERS.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#57524D]">Shape</label>
          <select
            value={newShape}
            onChange={(e) => setNewShape(e.target.value as TableShape)}
            className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
          >
            <option value="square">Square</option>
            <option value="round">Round</option>
            <option value="rect">Rectangle</option>
          </select>
        </div>
        <button
          type="submit"
          className="py-2.5 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity min-h-[40px]"
        >
          <Plus className="w-4 h-4" />
          Add Table
        </button>
      </form>

      {/* QR Table Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {tables.map((t) => {
          const isCopied = copiedId === t.id;
          return (
            <article
              key={t.id}
              className="bg-white border border-[#E6E1DA] rounded-2xl p-5 flex flex-col items-center text-center gap-3.5"
            >
              <div className="w-full flex items-start justify-between">
                <div className="text-left">
                  <p className="text-xs font-mono text-[#78716C]">
                    {t.tableNumber} · {t.seats}p · {t.zone}
                  </p>
                  <h3 className="text-base font-bold text-[#171514]">{t.label}</h3>
                  <p className="text-[11px] text-[#67625D]">Server: {t.assignedWaiter}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handlePrintCards([t])}
                    title="Print A4 Tent Card"
                    className="p-1.5 rounded-lg text-[#67625D] hover:text-[#171514] hover:bg-[#F6F5F3]"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRotateToken(t)}
                    title="Regenerate QR token"
                    className="p-1.5 rounded-lg text-[#67625D] hover:text-[#171514] hover:bg-[#F6F5F3]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTable(t)}
                    title="Delete table"
                    className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div
                ref={(el) => {
                  qrRefs.current[t.id] = el;
                }}
                className="p-3 bg-white border border-[#EAE5DF] rounded-xl"
              >
                <QRCodeSVG
                  value={buildTableUrl(t)}
                  size={132}
                  bgColor="#FFFFFF"
                  fgColor="#171514"
                  level="M"
                />
              </div>

              <p className="text-[11px] font-mono text-[#78716C]">{t.qrToken}</p>

              <div className="w-full flex items-center gap-2 pt-2 border-t border-[#F0ECE6]">
                <button
                  type="button"
                  onClick={() => handleCopy(t)}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-[#F6F5F3] text-xs font-semibold text-[#171514] inline-flex items-center justify-center gap-1 hover:bg-[#EAE5DF] min-h-[38px]"
                >
                  {isCopied ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {isCopied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenGuestTable(t.id)}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-[#171514] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-[var(--brand-accent)] transition-colors min-h-[38px]"
                >
                  Preview
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
