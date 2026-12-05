import React, { useState } from 'react';
import {
  Download,
  Lock,
  Mail,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  AdminRole,
  AdminUserRecord,
  ReceiptRecord,
  RestaurantConfig,
} from '../../types';

interface AdminTeamReceiptsViewProps {
  restaurant: RestaurantConfig;
  currentAdminEmail: string;
  admins: AdminUserRecord[];
  receipts: ReceiptRecord[];
  onAddAdmin: (params: { email: string; name: string; role: AdminRole }) => Promise<void>;
  onRemoveAdmin: (adminRec: AdminUserRecord) => Promise<void>;
  onExportPaymentsCsv: () => Promise<void>;
  onExportReviewsCsv: () => Promise<void>;
}

const OWNER_EMAIL = 'deepakjungthapa51@gmail.com';

export const AdminTeamReceiptsView: React.FC<AdminTeamReceiptsViewProps> = ({
  restaurant,
  currentAdminEmail,
  admins,
  receipts,
  onAddAdmin,
  onRemoveAdmin,
  onExportPaymentsCsv,
  onExportReviewsCsv,
}) => {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<AdminRole>('admin');
  const [submitting, setSubmitting] = useState(false);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      await onAddAdmin({ email, name, role });
      setEmail('');
      setName('');
      setRole('admin');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#171514]">Roles &amp; Private Receipts</h1>
          <p className="text-sm text-[#67625D]">
            Control who can access the Back-of-House Admin Portal and inspect guest digital receipt emails stored behind Admin-only security rules.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={onExportPaymentsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E1DA] text-xs font-semibold text-[#171514] hover:border-[#171514] transition-colors min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            Payments CSV
          </button>
          <button
            type="button"
            onClick={onExportReviewsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E1DA] text-xs font-semibold text-[#171514] hover:border-[#171514] transition-colors min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            Reviews CSV
          </button>
        </div>
      </div>

      {/* Authorized Admin Roster */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleInvite}
          className="lg:col-span-5 bg-white border border-[#E6E1DA] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[var(--brand-accent)]" />
            <h2 className="text-base font-semibold text-[#171514]">Authorize Google Admin</h2>
          </div>
          <p className="text-xs text-[#67625D] leading-relaxed">
            Any Google email added here is immediately authorized by Firestore rules to manage Floor Map, Kitchen KDS, Menu CRUD, and CMS.
          </p>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#57524D]">Google Account Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="chef@spicegarden.in"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F5F3] border border-[#E6E1DA] text-sm text-[#171514] focus:outline-none focus:border-[var(--brand-accent)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#57524D]">Staff / Manager Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Chef Aarav"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F5F3] border border-[#E6E1DA] text-sm text-[#171514] focus:outline-none focus:border-[var(--brand-accent)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#57524D]">Role</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as AdminRole)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F5F3] border border-[#E6E1DA] text-sm text-[#171514] focus:outline-none focus:border-[var(--brand-accent)]"
              >
                <option value="admin">Restaurant Admin (Full Portal)</option>
                <option value="kitchen_lead">Kitchen Lead (Floor &amp; KDS)</option>
                <option value="owner">Co-Owner</option>
              </select>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-50 min-h-[42px]"
          >
            {submitting ? 'Granting access...' : 'Add Authorized Admin'}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#E6E1DA] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#15803D]" />
              <h2 className="text-base font-semibold text-[#171514]">Authorized Roster</h2>
            </div>
            <span className="text-xs font-mono text-[#78716C] tabular-nums">
              {admins.length + 1} verified
            </span>
          </div>

          <div className="divide-y divide-[#F1EFEA]">
            {/* Bootstrapped primary owner */}
            <div className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#171514] truncate">
                  Primary Owner
                  {currentAdminEmail.toLowerCase() === OWNER_EMAIL && (
                    <span className="ml-2 text-[11px] font-medium text-[#15803D]">(You)</span>
                  )}
                </p>
                <p className="text-xs font-mono text-[#67625D] truncate">{OWNER_EMAIL}</p>
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#57524D] bg-[#F6F5F3] px-2.5 py-1 rounded-lg shrink-0">
                Owner · Locked
              </span>
            </div>

            {admins
              .filter((a) => a.email.toLowerCase() !== OWNER_EMAIL)
              .map((adm) => (
                <div
                  key={adm.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#171514] truncate">
                      {adm.name || adm.email}
                      {currentAdminEmail.toLowerCase() === adm.email.toLowerCase() && (
                        <span className="ml-2 text-[11px] font-medium text-[#15803D]">(You)</span>
                      )}
                    </p>
                    <p className="text-xs font-mono text-[#67625D] truncate">{adm.email}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#57524D] bg-[#F6F5F3] px-2.5 py-1 rounded-lg">
                      {adm.role.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveAdmin(adm)}
                      title={`Revoke ${adm.email}`}
                      className="p-2 rounded-lg text-[#78716C] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </section>

      {/* Private Guest Digital Receipts Ledger (Admin-only PII collection) */}
      <section className="bg-white border border-[#E6E1DA] rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E6E1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[var(--brand-accent)]" />
              <h2 className="text-base font-semibold text-[#171514]">
                Private Digital Receipts Ledger
              </h2>
            </div>
            <p className="text-xs text-[#67625D]">
              Isolated from public collections — readable strictly by signed-in Admins.
            </p>
          </div>
          <span className="text-xs font-mono text-[#78716C] tabular-nums">
            {receipts.length} email receipt{receipts.length === 1 ? '' : 's'}
          </span>
        </div>

        {receipts.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <Mail className="w-6 h-6 text-[#A8A29E] mx-auto" />
            <p className="text-sm font-medium text-[#57524D]">No digital email receipts recorded yet</p>
            <p className="text-xs text-[#78716C]">
              When a guest completes Split &amp; Pay and requests an email receipt, it is logged privately here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E1DA] bg-[#FAF9F7] text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                  <th className="py-3 px-4">Receipt</th>
                  <th className="py-3 px-4">Guest Email</th>
                  <th className="py-3 px-4">Table</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Subtotal / Tip</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFEA] text-sm">
                {receipts.map((rcpt) => (
                  <tr key={rcpt.id} className="hover:bg-[#FAF9F7]/70">
                    <td className="py-3 px-4 font-mono font-semibold text-[#171514] whitespace-nowrap">
                      {rcpt.receiptNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#171514]">
                      {rcpt.guestEmail}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#57524D] whitespace-nowrap">
                      Table {rcpt.tableNumber.replace('T', '')}
                    </td>
                    <td className="py-3 px-4 text-xs uppercase font-mono text-[#57524D]">
                      {rcpt.method}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#67625D] tabular-nums whitespace-nowrap">
                      {restaurant.currencySymbol}
                      {rcpt.subtotal.toLocaleString('en-IN')} + {restaurant.currencySymbol}
                      {rcpt.tipAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#171514] tabular-nums whitespace-nowrap">
                      {restaurant.currencySymbol}
                      {rcpt.totalAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono text-[#78716C] whitespace-nowrap">
                      {new Date(rcpt.createdAtMs).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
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
