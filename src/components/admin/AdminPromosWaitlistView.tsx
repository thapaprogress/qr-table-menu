import React, { useState } from 'react';
import { Bell, Check, Clock, Plus, Tag, Trash2, Users, X } from 'lucide-react';
import type {
  PromoCodeRecord,
  RestaurantConfig,
  WaitlistEntryRecord,
  WaitlistStatus,
} from '../../types';

interface AdminPromosWaitlistViewProps {
  restaurant: RestaurantConfig;
  promoCodes: PromoCodeRecord[];
  waitlist: WaitlistEntryRecord[];
  onSavePromoCode: (promo: Omit<PromoCodeRecord, 'updatedAtMs'>) => Promise<void>;
  onDeletePromoCode: (promo: PromoCodeRecord) => Promise<void>;
  onUpdateWaitlistStatus: (entry: WaitlistEntryRecord, status: WaitlistStatus) => Promise<void>;
  onRemoveWaitlistEntry: (entry: WaitlistEntryRecord) => Promise<void>;
}

export const AdminPromosWaitlistView: React.FC<AdminPromosWaitlistViewProps> = ({
  restaurant,
  promoCodes,
  waitlist,
  onSavePromoCode,
  onDeletePromoCode,
  onUpdateWaitlistStatus,
  onRemoveWaitlistEntry,
}) => {
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [type, setType] = useState<'percent' | 'flat'>('percent');
  const [value, setValue] = useState(10);
  const [minOrder, setMinOrder] = useState(300);
  const [useHappyHour, setUseHappyHour] = useState(false);
  const [happyHourStart, setHappyHourStart] = useState(16);
  const [happyHourEnd, setHappyHourEnd] = useState(19);
  const [saving, setSaving] = useState(false);

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || saving) return;
    setSaving(true);
    try {
      await onSavePromoCode({
        id: '',
        code: code.trim().toUpperCase(),
        label: label.trim() || `${code.trim().toUpperCase()} Discount`,
        type,
        value: Math.max(1, Number(value)),
        minOrder: Math.max(0, Number(minOrder)),
        happyHourStart: useHappyHour ? happyHourStart : -1,
        happyHourEnd: useHappyHour ? happyHourEnd : -1,
        active: true,
      });
      setCode('');
      setLabel('');
      setValue(10);
      setMinOrder(300);
      setUseHappyHour(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#171514]">Promos, Happy Hour &amp; Waitlist</h1>
        <p className="text-sm text-[#67625D]">
          Create promo codes, schedule Happy Hour time windows, and manage incoming walk-in parties.
        </p>
      </div>

      {/* Section 1: Promo Codes & Happy Hour */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAddPromo}
          className="lg:col-span-5 bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[#F0ECE6] pb-3">
            <Tag className="w-4 h-4 text-[var(--brand-accent)]" />
            <h2 className="text-base font-semibold text-[#171514]">New Promo / Happy Hour</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">Promo Code</label>
              <input
                type="text"
                required
                maxLength={20}
                placeholder="SPICE20"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'percent' | 'flat')}
                className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
              >
                <option value="percent">Percent (%)</option>
                <option value="flat">Flat ({restaurant.currencySymbol})</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#57524D]">Display Label</label>
            <input
              type="text"
              required
              maxLength={60}
              placeholder="e.g. Evening Happy Hour 15% Off"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">
                Discount {type === 'percent' ? '(%)' : `(${restaurant.currencySymbol})`}
              </label>
              <input
                type="number"
                required
                min={1}
                max={type === 'percent' ? 90 : 50000}
                value={value}
                onChange={(e) => setValue(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#57524D]">
                Min Bill ({restaurant.currencySymbol})
              </label>
              <input
                type="number"
                min={0}
                max={100000}
                value={minOrder}
                onChange={(e) => setMinOrder(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F6F5F3] border border-[#E6E1DA] rounded-xl focus:outline-none"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF] space-y-2.5">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#171514] cursor-pointer">
              <input
                type="checkbox"
                checked={useHappyHour}
                onChange={(e) => setUseHappyHour(e.target.checked)}
                className="w-4 h-4 accent-[var(--brand-accent)]"
              />
              Schedule as Happy Hour window
            </label>
            {useHappyHour && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[#67625D]">Start Hour (0–23)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={happyHourStart}
                    onChange={(e) => setHappyHourStart(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E6E1DA] rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[#67625D]">End Hour (1–23)</label>
                  <input
                    type="number"
                    min={1}
                    max={23}
                    value={happyHourEnd}
                    onChange={(e) => setHappyHourEnd(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E6E1DA] rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Create Promo Code'}
          </button>
        </form>

        {/* Active Promos List */}
        <section className="lg:col-span-7 bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3">
            <h2 className="text-base font-semibold text-[#171514]">
              Active &amp; Scheduled Promos ({promoCodes.length})
            </h2>
          </div>

          {promoCodes.length === 0 ? (
            <p className="text-sm text-[#78716C] py-4">No promo codes created yet.</p>
          ) : (
            <div className="space-y-3">
              {promoCodes.map((promo) => (
                <div
                  key={promo.id}
                  className="p-4 rounded-xl bg-[#FAF9F7] border border-[#EAE5DF] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-bold text-[var(--brand-accent)]">
                        {promo.code}
                      </span>
                      <span className="text-xs font-semibold text-[#171514]">
                        {promo.type === 'percent'
                          ? `${promo.value}% OFF`
                          : `${restaurant.currencySymbol}${promo.value} OFF`}
                      </span>
                      {promo.happyHourStart >= 0 && promo.happyHourEnd >= 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#24346B] bg-[#EEF2FF] px-2 py-0.5 rounded-md">
                          <Clock className="w-3 h-3" />
                          {promo.happyHourStart}:00–{promo.happyHourEnd}:00
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#57524D]">{promo.label}</p>
                    <p className="text-[11px] text-[#78716C]">
                      Min order: {restaurant.currencySymbol}
                      {promo.minOrder}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void onSavePromoCode({
                          id: promo.id,
                          code: promo.code,
                          label: promo.label,
                          type: promo.type,
                          value: promo.value,
                          minOrder: promo.minOrder,
                          happyHourStart: promo.happyHourStart,
                          happyHourEnd: promo.happyHourEnd,
                          active: !promo.active,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        promo.active
                          ? 'bg-[#E9F5EE] text-[#15803D]'
                          : 'bg-[#F3F2F0] text-[#78716C]'
                      }`}
                    >
                      {promo.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeletePromoCode(promo)}
                      aria-label={`Delete ${promo.code}`}
                      className="p-2 rounded-lg border border-[#E6E1DA] text-[#B91C1C] hover:bg-[#FEF2F2]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Section 2: Full Waitlist Queue Manager */}
      <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#F0ECE6] pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--brand-accent)]" />
            <h2 className="text-base font-semibold text-[#171514]">
              Walk-in Waitlist Queue ({waitlist.length})
            </h2>
          </div>
          <span className="text-xs text-[#67625D]">Synced live with Guest Zone &amp; Floor Ops</span>
        </div>

        {waitlist.length === 0 ? (
          <p className="text-sm text-[#78716C] py-4">No waitlist entries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E6E1DA] text-xs font-semibold text-[#67625D] bg-[#FAF9F7]">
                  <th className="py-2.5 px-3">Guest Party</th>
                  <th className="py-2.5 px-3">Size</th>
                  <th className="py-2.5 px-3">Preference</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE6]">
                {waitlist.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAF9F7]">
                    <td className="py-3 px-3 font-semibold text-[#171514]">
                      {entry.guestName}
                    </td>
                    <td className="py-3 px-3 font-mono text-[#57524D]">{entry.partySize}p</td>
                    <td className="py-3 px-3 text-xs text-[#67625D]">
                      {entry.contactNote || 'Any seating'}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-xs font-semibold capitalize ${
                          entry.status === 'notified'
                            ? 'text-[#24346B]'
                            : entry.status === 'seated'
                              ? 'text-[#15803D]'
                              : entry.status === 'cancelled'
                                ? 'text-[#78716C]'
                                : 'text-[#B45309]'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {entry.status === 'waiting' && (
                          <button
                            type="button"
                            onClick={() => void onUpdateWaitlistStatus(entry, 'notified')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#24346B] text-white text-xs font-semibold"
                          >
                            <Bell className="w-3 h-3" />
                            Notify
                          </button>
                        )}
                        {(entry.status === 'waiting' || entry.status === 'notified') && (
                          <button
                            type="button"
                            onClick={() => void onUpdateWaitlistStatus(entry, 'seated')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold"
                          >
                            <Check className="w-3 h-3" />
                            Seat
                          </button>
                        )}
                        {entry.status !== 'cancelled' && entry.status !== 'seated' && (
                          <button
                            type="button"
                            onClick={() => void onUpdateWaitlistStatus(entry, 'cancelled')}
                            className="p-1.5 rounded-lg border border-[#E6E1DA] text-[#67625D] hover:text-[#171514]"
                            title="Cancel entry"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onRemoveWaitlistEntry(entry)}
                          className="p-1.5 rounded-lg border border-[#E6E1DA] text-[#B91C1C] hover:bg-[#FEF2F2]"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
