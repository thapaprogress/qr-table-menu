import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  Check,
  CreditCard,
  Mail,
  Receipt,
  Smartphone,
  Star,
  Users,
} from 'lucide-react';
import type {
  OrderRecord,
  PaymentMethod,
  RestaurantConfig,
  TableRecord,
} from '../../types';

interface GuestPayViewProps {
  restaurant: RestaurantConfig;
  table: TableRecord;
  unpaidOrders: OrderRecord[];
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

export const GuestPayView: React.FC<GuestPayViewProps> = ({
  restaurant,
  table,
  unpaidOrders,
  onCompletePayment,
  onSendReceipt,
  onSubmitReview,
  onNavigateMenu,
}) => {
  const activeOrder = unpaidOrders[0] ?? null;

  const [splitCount, setSplitCount] = useState(4);
  const [tipPercent, setTipPercent] = useState(10);
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'none'>>('upi');
  const [paying, setPaying] = useState(false);

  // Post-payment state
  const [receipt, setReceipt] = useState<{
    orderId: string;
    receiptNumber: string;
    subtotal: number;
    tipAmount: number;
    totalAmount: number;
    method: Exclude<PaymentMethod, 'none'>;
  } | null>(null);
  const [guestEmail, setGuestEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const subtotal = activeOrder?.subtotal ?? 0;
  const tipAmount = useMemo(() => Math.round((subtotal * tipPercent) / 100), [subtotal, tipPercent]);
  const grandTotal = subtotal + tipAmount;
  const perPerson = useMemo(
    () => Math.ceil(grandTotal / Math.max(1, splitCount)),
    [grandTotal, splitCount]
  );

  const handlePay = async () => {
    if (!activeOrder || paying) return;
    setPaying(true);
    try {
      const result = await onCompletePayment({
        order: activeOrder,
        splitCount,
        tipPercent,
        method,
      });
      if (result) {
        setReceipt({
          orderId: activeOrder.id,
          ...result,
        });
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
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-[#171514]">Receipt &amp; Review</h2>
          <p className="text-sm text-[#67625D]">
            Payment confirmed for {table.label} · Digital receipt &amp; one-tap meal rating.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Digital Email Receipt Card */}
          <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#7D1D34] text-white font-display font-bold flex items-center justify-center">
                  SG
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#171514]">{restaurant.name}</h3>
                  <p className="text-xs text-[#67625D]">
                    Your receipt · {table.label} · {receipt.receiptNumber}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                <Check className="w-4 h-4" />
                Paid
              </span>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-[#57524D]">
                <span>Food &amp; drinks</span>
                <span className="font-mono tabular-nums font-medium text-[#171514]">
                  {restaurant.currencySymbol}
                  {receipt.subtotal.toLocaleString('en-IN')}
                </span>
              </div>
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
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[#7D1D34] disabled:opacity-60"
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
                  Your feedback has been shared live with the Spice Garden team.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReceipt(null);
                    onNavigateMenu();
                  }}
                  className="mt-2 px-5 py-2.5 rounded-xl bg-[#7D1D34] text-white text-sm font-semibold hover:bg-[#631528] transition-colors"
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
                  className="w-full p-3.5 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none focus:border-[#7D1D34] resize-none"
                />

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-[#7D1D34] text-white text-sm font-semibold hover:bg-[#631528] transition-colors min-h-[46px]"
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
        <Receipt className="w-8 h-8 text-[#7D1D34] mx-auto" />
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-[#171514]">No open bill for {table.label}</h2>
          <p className="text-sm text-[#67625D]">
            Order dishes from the QR menu first, and your itemized split bill will appear here automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateMenu}
          className="px-5 py-2.5 rounded-xl bg-[#7D1D34] text-white text-sm font-semibold hover:bg-[#631528] transition-colors"
        >
          Explore QR Menu
        </button>
      </div>
    );
  }

  // Main 3-Column Split & Pay Layout matching screenshot
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-[#171514]">Split &amp; Pay</h2>
        <p className="text-sm text-[#67625D]">
          {table.label} · Ticket {activeOrder.orderNumber} · Split evenly, add a tip, and pay at the table.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Column 1: Itemized Table Bill */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3">
            <h3 className="text-base font-semibold text-[#171514]">Bill</h3>
            <span className="text-xs font-mono text-[#78716C]">{table.label}</span>
          </div>

          <ul className="divide-y divide-[#F4F1EC]">
            {activeOrder.items.map((item) => (
              <li
                key={item.lineId}
                className="py-2.5 flex items-center justify-between gap-2 text-sm"
              >
                <span className="text-[#3F3B37] truncate">
                  {item.name} <span className="text-[#78716C]">×{item.quantity}</span>
                </span>
                <span className="font-mono tabular-nums font-medium text-[#171514] shrink-0">
                  {restaurant.currencySymbol}
                  {(item.unitPrice * item.quantity).toLocaleString('en-IN')}
                </span>
              </li>
            ))}
          </ul>

          <div className="pt-3 border-t border-[#E6E1DA] space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#67625D]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">
                {restaurant.currencySymbol}
                {subtotal.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#15803D]">
              <span>Tip ({tipPercent}%)</span>
              <span className="font-mono tabular-nums">
                +{restaurant.currencySymbol}
                {tipAmount.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="text-sm font-semibold text-[#171514]">Total</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-[#171514]">
                {restaurant.currencySymbol}
                {grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-[11px] text-[#78716C]">Includes selected tip</p>
          </div>
        </section>

        {/* Column 2: Split N Ways & Tip Selector */}
        <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-5">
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
                  <span className="w-6 h-6 rounded-full bg-white border border-[#E6E1DA] text-[11px] font-bold text-[#7D1D34] flex items-center justify-center">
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
                      ? 'border-[#7D1D34] bg-[#7D1D34]/[0.04]'
                      : 'border-[#E6E1DA] bg-white hover:border-[#CFC8BE]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        selected ? 'text-[#7D1D34]' : 'text-[#57524D]'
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
                        ? 'border-[#7D1D34] bg-[#7D1D34] text-white'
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
            disabled={paying}
            onClick={handlePay}
            className="w-full py-3.5 px-4 rounded-xl bg-[#7D1D34] text-white text-sm font-semibold hover:bg-[#631528] active:scale-[0.99] transition-all disabled:opacity-60 min-h-[48px]"
          >
            {paying
              ? 'Processing payment...'
              : `Pay ${restaurant.currencySymbol}${grandTotal.toLocaleString('en-IN')} now`}
          </button>
        </section>
      </div>
    </div>
  );
};
