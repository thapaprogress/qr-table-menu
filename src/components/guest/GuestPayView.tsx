import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  Check,
  CreditCard,
  Mail,
  Printer,
  Receipt,
  Smartphone,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { printThermalReceipt } from '../../lib/print';
import type {
  OrderItemLine,
  OrderRecord,
  PaymentMethod,
  PromoCodeRecord,
  RestaurantConfig,
  TableRecord,
} from '../../types';

interface GuestPayViewProps {
  restaurant: RestaurantConfig;
  table: TableRecord;
  unpaidOrders: OrderRecord[];
  promoCodes: PromoCodeRecord[];
  onCompletePayment: (params: {
    order: OrderRecord;
    splitCount: number;
    tipPercent: number;
    method: Exclude<PaymentMethod, 'none'>;
    selectedLineIds?: string[];
    promoCode?: string;
    discountAmount?: number;
  }) => Promise<{
    receiptNumber: string;
    subtotal: number;
    discountAmount: number;
    promoCode: string;
    tipAmount: number;
    totalAmount: number;
    method: Exclude<PaymentMethod, 'none'>;
    items: OrderItemLine[];
    isPartial: boolean;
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
  onNavigateMenu: () => void;
}

const DINER_INITIALS = ['A', 'R', 'S', 'M', 'K', 'P', 'V', 'N'];

const PAYMENT_OPTIONS: {
  id: Exclude<PaymentMethod, 'none'>;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'upi', label: 'Google Pay / UPI', subtitle: 'Instant QR or UPI ID', icon: Smartphone },
  { id: 'card', label: 'Card', subtitle: 'Credit or Debit tap', icon: CreditCard },
  { id: 'bank', label: 'Bank transfer', subtitle: 'IMPS / Netbanking', icon: Building2 },
  { id: 'cash', label: 'Cash', subtitle: 'Pay at the table', icon: Banknote },
];

function isPromoTimeValid(promo: PromoCodeRecord): boolean {
  if (!promo.active) return false;
  if (promo.happyHourStart < 0 || promo.happyHourEnd < 0) return true;
  const hr = new Date().getHours();
  return hr >= promo.happyHourStart && hr < promo.happyHourEnd;
}

export const GuestPayView: React.FC<GuestPayViewProps> = ({
  restaurant,
  table,
  unpaidOrders,
  promoCodes,
  onCompletePayment,
  onSendReceipt,
  onSubmitReview,
  onNavigateMenu,
}) => {
  const activeOrder = unpaidOrders[0] ?? null;

  const [splitMode, setSplitMode] = useState<'equal' | 'by_item'>('equal');
  const [selectedLineIds, setSelectedLineIds] = useState<string[]>([]);
  const [splitCount, setSplitCount] = useState(4);
  const [tipPercent, setTipPercent] = useState(10);
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'none'>>('upi');
  const [paying, setPaying] = useState(false);

  // Promo code state
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState('');
  const [promoError, setPromoError] = useState('');

  // Post-payment state
  const [receipt, setReceipt] = useState<{
    orderId: string;
    receiptNumber: string;
    subtotal: number;
    discountAmount: number;
    promoCode: string;
    tipAmount: number;
    totalAmount: number;
    method: Exclude<PaymentMethod, 'none'>;
    items: OrderItemLine[];
    isPartial: boolean;
  } | null>(null);
  const [guestEmail, setGuestEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const unpaidItems = useMemo(() => {
    if (!activeOrder) return [];
    return activeOrder.items.filter((i) => !activeOrder.paidLineIds.includes(i.lineId));
  }, [activeOrder]);

  const effectiveSelectedIds = useMemo(() => {
    if (splitMode !== 'by_item') return unpaidItems.map((i) => i.lineId);
    return selectedLineIds.filter((id) => unpaidItems.some((i) => i.lineId === id));
  }, [splitMode, selectedLineIds, unpaidItems]);

  const payableItems = useMemo(() => {
    if (splitMode !== 'by_item') return unpaidItems;
    return unpaidItems.filter((i) => effectiveSelectedIds.includes(i.lineId));
  }, [splitMode, unpaidItems, effectiveSelectedIds]);

  const subtotal = useMemo(
    () => payableItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [payableItems]
  );

  const activeAvailablePromos = useMemo(
    () => promoCodes.filter((p) => isPromoTimeValid(p)),
    [promoCodes]
  );

  const appliedPromo = useMemo(
    () =>
      appliedPromoCode
        ? promoCodes.find(
            (p) => p.code.toUpperCase() === appliedPromoCode.toUpperCase() && isPromoTimeValid(p)
          ) ?? null
        : null,
    [promoCodes, appliedPromoCode]
  );

  const discountAmount = useMemo(() => {
    if (!appliedPromo || subtotal < appliedPromo.minOrder) return 0;
    if (appliedPromo.type === 'percent') {
      return Math.min(subtotal, Math.round((subtotal * appliedPromo.value) / 100));
    }
    return Math.min(subtotal, Math.round(appliedPromo.value));
  }, [appliedPromo, subtotal]);

  const netSubtotal = Math.max(0, subtotal - discountAmount);
  const tipAmount = useMemo(
    () => Math.round((netSubtotal * tipPercent) / 100),
    [netSubtotal, tipPercent]
  );
  const grandTotal = netSubtotal + tipAmount;
  const perPerson = useMemo(
    () => Math.ceil(grandTotal / Math.max(1, splitCount)),
    [grandTotal, splitCount]
  );

  const handleToggleLine = (lineId: string) => {
    setSelectedLineIds((prev) =>
      prev.includes(lineId) ? prev.filter((id) => id !== lineId) : [...prev, lineId]
    );
  };

  const handleApplyPromo = (codeRaw: string) => {
    const cleaned = codeRaw.trim().toUpperCase();
    setPromoError('');
    if (!cleaned) {
      setAppliedPromoCode('');
      return;
    }
    const found = promoCodes.find((p) => p.code.toUpperCase() === cleaned);
    if (!found || !found.active) {
      setPromoError('Invalid or inactive promo code.');
      return;
    }
    if (!isPromoTimeValid(found)) {
      setPromoError(
        `Valid during Happy Hour (${found.happyHourStart}:00–${found.happyHourEnd}:00).`
      );
      return;
    }
    if (subtotal < found.minOrder) {
      setPromoError(
        `Minimum payable amount is ${restaurant.currencySymbol}${found.minOrder}.`
      );
      return;
    }
    setAppliedPromoCode(found.code);
    setPromoInput(found.code);
  };

  const handlePay = async () => {
    if (!activeOrder || paying) return;
    if (splitMode === 'by_item' && effectiveSelectedIds.length === 0) return;

    setPaying(true);
    try {
      const result = await onCompletePayment({
        order: activeOrder,
        splitCount: splitMode === 'by_item' ? 1 : splitCount,
        tipPercent,
        method,
        selectedLineIds: splitMode === 'by_item' ? effectiveSelectedIds : undefined,
        promoCode: discountAmount > 0 ? appliedPromo?.code : undefined,
        discountAmount,
      });
      if (result) {
        setReceipt({
          orderId: activeOrder.id,
          ...result,
        });
        setSelectedLineIds([]);
        setAppliedPromoCode('');
        setPromoInput('');
        setEmailSent(false);
        setReviewSubmitted(false);
      }
    } finally {
      setPaying(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receipt || !guestEmail.trim()) return;
    const ok = await onSendReceipt({
      orderId: receipt.orderId,
      receiptNumber: receipt.receiptNumber,
      tableNumber: table.tableNumber,
      guestEmail,
      subtotal: receipt.subtotal,
      tipAmount: receipt.tipAmount,
      totalAmount: receipt.totalAmount,
      method: receipt.method,
    });
    if (ok) setEmailSent(true);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receipt || reviewSubmitted) return;
    await onSubmitReview({
      orderId: receipt.orderId,
      tableNumber: table.tableNumber,
      rating,
      comment,
    });
    setReviewSubmitted(true);
  };

  const methodDisplay = (m: Exclude<PaymentMethod, 'none'>) =>
    PAYMENT_OPTIONS.find((opt) => opt.id === m)?.label ?? m;

  // Post-payment Receipt & 5-Star Review Screen
  if (receipt) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-[#171514]">Receipt &amp; Review</h2>
            <p className="text-sm text-[#67625D]">
              {receipt.isPartial
                ? `Partial item payment confirmed for ${table.label} · Remaining dishes are still open.`
                : `Payment confirmed for ${table.label} · Digital receipt & one-tap meal rating.`}
            </p>
          </div>
          {receipt.isPartial && (
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="px-4 py-2.5 rounded-xl bg-[var(--brand-accent)] text-white text-xs font-semibold hover:opacity-95 min-h-[40px]"
            >
              Pay Remaining Items →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Digital Email & Thermal Print Receipt Card */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--brand-accent)] text-white font-display font-bold flex items-center justify-center">
                  {restaurant.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#171514]">{restaurant.name}</h3>
                  <p className="text-xs text-[#67625D]">
                    {table.label} · {receipt.receiptNumber}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    printThermalReceipt({
                      restaurant,
                      tableLabel: table.label,
                      receiptNumber: receipt.receiptNumber,
                      items: receipt.items,
                      subtotal: receipt.subtotal,
                      discountAmount: receipt.discountAmount,
                      promoCode: receipt.promoCode,
                      tipAmount: receipt.tipAmount,
                      totalAmount: receipt.totalAmount,
                      method: methodDisplay(receipt.method),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E1DA] text-xs font-semibold text-[#171514] hover:border-[#171514]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print 80mm
                </button>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                  <Check className="w-4 h-4" />
                  Paid
                </span>
              </div>
            </div>

            {receipt.items.length > 0 && (
              <ul className="divide-y divide-[#F4F1EC] text-xs">
                {receipt.items.map((item) => (
                  <li key={item.lineId} className="py-1.5 flex items-center justify-between">
                    <span className="text-[#57524D]">
                      {item.quantity}× {item.name} ({item.size})
                    </span>
                    <span className="font-mono text-[#171514]">
                      {restaurant.currencySymbol}
                      {(item.unitPrice * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-2 text-sm pt-2 border-t border-[#F0ECE6]">
              <div className="flex items-center justify-between text-[#57524D]">
                <span>Food &amp; drinks</span>
                <span className="font-mono tabular-nums font-medium text-[#171514]">
                  {restaurant.currencySymbol}
                  {receipt.subtotal.toLocaleString('en-IN')}
                </span>
              </div>
              {receipt.discountAmount > 0 && (
                <div className="flex items-center justify-between text-[#15803D]">
                  <span>Promo ({receipt.promoCode})</span>
                  <span className="font-mono tabular-nums font-medium">
                    -{restaurant.currencySymbol}
                    {receipt.discountAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-[#57524D]">
                <span>Tip</span>
                <span className="font-mono tabular-nums font-medium text-[#171514]">
                  {restaurant.currencySymbol}
                  {receipt.tipAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#E6E1DA]">
                <span className="font-semibold text-[#171514]">Total</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
                  {restaurant.currencySymbol}
                  {receipt.totalAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <p className="text-xs text-[#15803D] font-medium pt-1">
                Paid via {methodDisplay(receipt.method)}
              </p>
            </div>

            <form onSubmit={handleEmailSubmit} className="pt-4 border-t border-[#F0ECE6] space-y-3">
              <label className="block text-xs font-semibold text-[#57524D]">
                Email copy of receipt
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Mail className="w-4 h-4 text-[#8B857E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="guest@example.com"
                    disabled={emailSent}
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)] disabled:opacity-60"
                  />
                </div>
                <button
                  type="submit"
                  disabled={emailSent}
                  className="px-4 py-2.5 rounded-xl bg-[#171514] text-white text-sm font-medium hover:bg-[#2F2B28] transition-colors whitespace-nowrap shrink-0 disabled:bg-[#15803D]"
                >
                  {emailSent ? 'Sent' : 'Email receipt'}
                </button>
              </div>
            </form>
          </section>

          {/* One-Tap 5-Star Meal Review */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 space-y-5">
            <div className="text-center space-y-1">
              <h3 className="text-xl font-bold text-[#171514]">How was your meal?</h3>
              <p className="text-xs text-[#67625D]">
                {restaurant.name} · {table.label}
              </p>
            </div>

            {reviewSubmitted ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#E9F5EE] text-[#15803D] flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <p className="text-base font-semibold text-[#171514]">
                  Thank you for rating us {rating} out of 5
                </p>
                <p className="text-sm text-[#67625D]">
                  Your feedback has been shared live with the {restaurant.name} team.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReceipt(null);
                    onNavigateMenu();
                  }}
                  className="mt-2 px-5 py-2.5 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
                >
                  Back to Menu
                </button>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="space-y-5">
                <div className="flex items-center justify-center gap-2 py-2">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= (hoverRating || rating);
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-1.5 transition-transform hover:scale-110"
                      >
                        <Star
                          className={`w-10 h-10 ${
                            active
                              ? 'text-[#EAB308] fill-[#EAB308]'
                              : 'text-[#D6D1CA]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={3}
                  maxLength={300}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share a quick note about the dishes or service (optional)..."
                  className="w-full p-3.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[var(--brand-accent)] resize-none"
                />

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 transition-opacity min-h-[46px]"
                >
                  Submit {rating}-Star Review
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    );
  }

  // Empty unpaid bill state
  if (!activeOrder) {
    return (
      <div className="bg-white border border-[#E6E1DA] rounded-2xl p-10 text-center space-y-4 max-w-xl mx-auto">
        <Receipt className="w-8 h-8 text-[var(--brand-accent)] mx-auto" />
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-[#171514]">No open bill for {table.label}</h2>
          <p className="text-sm text-[#67625D]">
            Order dishes from the QR menu first, and your itemized split bill will appear here automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateMenu}
          className="px-5 py-2.5 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
        >
          Explore QR Menu
        </button>
      </div>
    );
  }

  // Main 3-Column Split & Pay Layout with Pay-by-Item + Promo Codes
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-[#171514]">Split &amp; Pay</h2>
          <p className="text-sm text-[#67625D]">
            {table.label} · Ticket {activeOrder.orderNumber} · Split evenly or tap specific dishes to pay your share.
          </p>
        </div>

        {/* Equal vs Pay-by-Item Toggle */}
        <div className="inline-flex items-center gap-1 bg-[#F6F5F3] border border-[#E6E1DA] p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setSplitMode('equal')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors min-h-[36px] ${
              splitMode === 'equal'
                ? 'bg-[#171514] text-white'
                : 'text-[#67625D] hover:text-[#171514]'
            }`}
          >
            Split Evenly
          </button>
          <button
            type="button"
            onClick={() => {
              setSplitMode('by_item');
              if (selectedLineIds.length === 0 && unpaidItems.length > 0) {
                setSelectedLineIds([unpaidItems[0].lineId]);
              }
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors min-h-[36px] ${
              splitMode === 'by_item'
                ? 'bg-[#171514] text-white'
                : 'text-[#67625D] hover:text-[#171514]'
            }`}
          >
            Pay by Item
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Column 1: Itemized Table Bill */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3">
            <div>
              <h3 className="text-base font-semibold text-[#171514]">
                {splitMode === 'by_item' ? 'Select your dishes' : 'Bill'}
              </h3>
              {splitMode === 'by_item' && (
                <p className="text-[11px] text-[#67625D]">
                  Check items you want to settle now
                </p>
              )}
            </div>
            <span className="text-xs font-mono text-[#78716C]">{table.label}</span>
          </div>

          <ul className="divide-y divide-[#F4F1EC]">
            {activeOrder.items.map((item) => {
              const alreadyPaid = activeOrder.paidLineIds.includes(item.lineId);
              const checked =
                !alreadyPaid &&
                (splitMode === 'equal' || effectiveSelectedIds.includes(item.lineId));

              return (
                <li
                  key={item.lineId}
                  className={`py-2.5 flex items-center justify-between gap-2 text-sm ${
                    alreadyPaid ? 'opacity-50' : ''
                  }`}
                >
                  <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                    {splitMode === 'by_item' && (
                      <input
                        type="checkbox"
                        disabled={alreadyPaid}
                        checked={checked}
                        onChange={() => handleToggleLine(item.lineId)}
                        className="w-4 h-4 accent-[var(--brand-accent)] shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <span
                        className={`block truncate ${
                          alreadyPaid ? 'line-through text-[#78716C]' : 'text-[#3F3B37]'
                        }`}
                      >
                        {item.name} <span className="text-[#78716C]">×{item.quantity}</span>
                      </span>
                      {item.modifiers && item.modifiers.length > 0 && (
                        <span className="block text-[11px] text-[#78716C] truncate">
                          + {item.modifiers.join(', ')}
                        </span>
                      )}
                    </div>
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    {alreadyPaid && (
                      <span className="text-[10px] font-semibold text-[#15803D]">Paid</span>
                    )}
                    <span className="font-mono tabular-nums font-medium text-[#171514]">
                      {restaurant.currencySymbol}
                      {(item.unitPrice * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Promo Code & Happy Hour */}
          <div className="pt-3 border-t border-[#F0ECE6] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#57524D] inline-flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
                Promo &amp; Happy Hour
              </span>
              {appliedPromo && (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromoCode('');
                    setPromoInput('');
                    setPromoError('');
                  }}
                  className="text-[11px] font-semibold text-[#B91C1C] inline-flex items-center gap-0.5"
                >
                  <X className="w-3 h-3" />
                  Remove
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="Enter promo code"
                className="flex-1 px-3 py-2 text-xs font-mono uppercase bg-[#F6F5F3] border border-[#E6E1DA] rounded-lg focus:outline-none focus:border-[var(--brand-accent)]"
              />
              <button
                type="button"
                onClick={() => handleApplyPromo(promoInput)}
                className="px-3.5 py-2 rounded-lg bg-[#171514] text-white text-xs font-semibold hover:bg-[#2F2B28]"
              >
                Apply
              </button>
            </div>

            {promoError && <p className="text-[11px] text-[#B91C1C]">{promoError}</p>}

            {activeAvailablePromos.length > 0 && !appliedPromo && (
              <div className="flex flex-wrap gap-1.5">
                {activeAvailablePromos.slice(0, 3).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPromo(p.code)}
                    className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#EAE5DF] text-[var(--brand-accent)] hover:border-[var(--brand-accent)]"
                  >
                    {p.code} · {p.type === 'percent' ? `${p.value}% OFF` : `${restaurant.currencySymbol}${p.value} OFF`}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#E6E1DA] space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#67625D]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">
                {restaurant.currencySymbol}
                {subtotal.toLocaleString('en-IN')}
              </span>
            </div>
            {discountAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-[#15803D] font-medium">
                <span>Discount ({appliedPromo?.code})</span>
                <span className="font-mono tabular-nums">
                  -{restaurant.currencySymbol}
                  {discountAmount.toLocaleString('en-IN')}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-xs text-[#15803D]">
              <span>Tip ({tipPercent}%)</span>
              <span className="font-mono tabular-nums">
                +{restaurant.currencySymbol}
                {tipAmount.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="text-sm font-semibold text-[#171514]">Payable now</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
                {restaurant.currencySymbol}
                {grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </section>

        {/* Column 2: Split N Ways or Itemized Summary + Tip Selector */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-5">
          {splitMode === 'equal' ? (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#171514]">
                  Split {splitCount} {splitCount === 1 ? 'way' : 'ways'}
                </h3>
                <div className="flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-lg">
                  {[1, 2, 3, 4, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSplitCount(n)}
                      className={`w-8 h-8 rounded-md text-xs font-semibold font-mono transition-colors ${
                        splitCount === n
                          ? 'bg-[#171514] text-white'
                          : 'text-[#67625D] hover:text-[#171514]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: splitCount }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-[#F6F5F3] rounded-xl p-3.5 space-y-2 border border-[#EFECE7]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-6 h-6 rounded-full bg-white border border-[#E6E1DA] text-[11px] font-bold text-[var(--brand-accent)] flex items-center justify-center">
                        {DINER_INITIALS[idx % DINER_INITIALS.length]}
                      </span>
                      <Users className="w-3.5 h-3.5 text-[#A8A29E]" />
                    </div>
                    <div className="text-lg font-bold font-mono tabular-nums text-[#171514]">
                      {restaurant.currencySymbol}
                      {perPerson.toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#171514]">Your selected share</h3>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLineIds(
                      effectiveSelectedIds.length === unpaidItems.length
                        ? []
                        : unpaidItems.map((i) => i.lineId)
                    )
                  }
                  className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                >
                  {effectiveSelectedIds.length === unpaidItems.length
                    ? 'Clear all'
                    : 'Select all unpaid'}
                </button>
              </div>
              <div className="bg-[#F6F5F3] border border-[#EFECE7] rounded-xl p-4 space-y-2">
                <p className="text-xs text-[#67625D]">
                  {payableItems.length} of {unpaidItems.length} remaining dish line(s) selected
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
                  {restaurant.currencySymbol}
                  {grandTotal.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-[#78716C]">
                  Other diners at {table.label} can pay their own dishes right after you.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-2 border-t border-[#F0ECE6]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#57524D]">Add a tip</span>
              {tipAmount > 0 && (
                <span className="text-xs font-semibold text-[#15803D] font-mono tabular-nums">
                  +{restaurant.currencySymbol}
                  {tipAmount} tip added
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[0, 5, 10, 15].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setTipPercent(pct)}
                  className={`py-2.5 rounded-xl text-sm font-semibold font-mono transition-colors min-h-[42px] ${
                    tipPercent === pct
                      ? 'bg-[#171514] text-white'
                      : 'bg-[#F6F5F3] text-[#57524D] hover:text-[#171514]'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Column 3: Pay at Table Methods */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-[#171514]">Pay at table</h3>

          <div className="space-y-2.5">
            {PAYMENT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = method === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMethod(opt.id)}
                  className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors min-h-[56px] ${
                    selected
                      ? 'border-[var(--brand-accent)] bg-[#FAF8F5]'
                      : 'border-[#E6E1DA] bg-white hover:border-[#CFC8BE]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        selected ? 'text-[var(--brand-accent)]' : 'text-[#57524D]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#171514]">{opt.label}</p>
                      <p className="text-xs text-[#78716C]">{opt.subtitle}</p>
                    </div>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      selected
                        ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)] text-white'
                        : 'border-[#CFC8BE]'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={paying || (splitMode === 'by_item' && payableItems.length === 0)}
            onClick={handlePay}
            className="w-full py-3.5 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-50 min-h-[48px]"
          >
            {paying
              ? 'Processing payment...'
              : splitMode === 'by_item' && payableItems.length === 0
                ? 'Select at least 1 item'
                : `Pay ${restaurant.currencySymbol}${grandTotal.toLocaleString('en-IN')} now`}
          </button>
        </section>
      </div>
    </div>
  );
};
