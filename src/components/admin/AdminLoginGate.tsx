import React from 'react';
import { ArrowLeft, Lock, LogIn, LogOut, ShieldAlert } from 'lucide-react';
import type { User } from 'firebase/auth';

interface AdminLoginGateProps {
  restaurantName: string;
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToGuest: () => void;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({
  restaurantName,
  user,
  authReady,
  onSignIn,
  onSignOut,
  onBackToGuest,
}) => {
  return (
    <div className="min-h-screen bg-[#F6F5F3] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-[#E6E1DA] rounded-2xl p-7 space-y-6">
        <div className="space-y-2">
          <button
            type="button"
            onClick={onBackToGuest}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#67625D] hover:text-[#171514] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Guest QR Menu
          </button>

          <div className="pt-2 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[var(--brand-accent)] text-white flex items-center justify-center shrink-0">
              {user ? <ShieldAlert className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#171514]">{restaurantName} Admin</h1>
              <p className="text-xs text-[#67625D]">
                Restricted Back-of-House &amp; Kitchen Display Portal
              </p>
            </div>
          </div>
        </div>

        {!authReady ? (
          <div className="py-6 text-center text-sm text-[#67625D]">
            Checking admin session...
          </div>
        ) : user ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] space-y-1.5">
              <p className="text-sm font-semibold text-[#B91C1C]">Access restricted</p>
              <p className="text-xs text-[#7F1D1D] leading-relaxed">
                Signed in as <strong className="font-mono">{user.email}</strong>, which is not on the authorized admin roster for {restaurantName}. Ask the restaurant owner to add your email under Roles &amp; Receipts.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onSignOut}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#171514] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2F2B28] transition-colors min-h-[44px]"
              >
                <LogOut className="w-4 h-4" />
                Switch account
              </button>
              <button
                type="button"
                onClick={onBackToGuest}
                className="flex-1 py-2.5 px-4 rounded-xl border border-[#E6E1DA] text-sm font-semibold text-[#171514] hover:border-[#CFC8BE] transition-colors min-h-[44px]"
              >
                Guest Menu
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-sm text-[#57524D] leading-relaxed">
              Sign in with your authorized Google admin account to manage the live storefront CMS, menu catalog, tables &amp; QR codes, Floor Map, Kitchen Display System, and private financial reports.
            </p>

            <button
              type="button"
              onClick={onSignIn}
              className="w-full py-3 px-4 rounded-xl bg-[var(--brand-accent)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity min-h-[46px]"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>

            <p className="text-[11px] text-[#78716C] text-center">
              Guests never need to log in — they order directly via table QR links.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
