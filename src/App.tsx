import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Gamepad2,
  Lock,
  Receipt,
  UtensilsCrossed,
} from 'lucide-react';
import { AdminLoginGate } from './components/admin/AdminLoginGate';
import { AdminPortalShell } from './components/admin/AdminPortalShell';
import { OfflineIndicator, PWAInstallButton } from './components/common/PWAInstallButton';
import { GuestExperience } from './components/guest/GuestExperience';
import { useRestaurantStore } from './hooks/useRestaurantStore';
import type { AdminSection, AppMode, GuestTab } from './types';

function resolveInitialRoute(): {
  mode: AppMode;
  adminSection: AdminSection;
  guestTab: GuestTab;
  tableId: string;
} {
  if (typeof window === 'undefined') {
    return { mode: 'guest', adminSection: 'floor', guestTab: 'menu', tableId: 'T07' };
  }
  const params = new URLSearchParams(window.location.search);
  const rawAdmin = params.get('admin');
  const rawView = params.get('view');
  const rawSection = params.get('section');
  const rawTab = params.get('tab');
  const rawTable = params.get('table');

  let mode: AppMode = 'guest';
  let adminSection: AdminSection = 'floor';

  if (
    rawAdmin === 'true' ||
    rawAdmin === '1' ||
    rawView === 'admin' ||
    rawView === 'floor' ||
    rawView === 'kds' ||
    rawView === 'manager'
  ) {
    mode = 'admin';
    if (rawView === 'kds') adminSection = 'kds';
    else if (rawView === 'manager') adminSection = 'analytics';
  }

  const validSections: AdminSection[] = [
    'floor',
    'kds',
    'orders',
    'menu',
    'promos',
    'cms',
    'tables',
    'analytics',
    'team',
  ];
  if (rawSection && validSections.includes(rawSection as AdminSection)) {
    adminSection = rawSection as AdminSection;
  }

  let guestTab: GuestTab = 'menu';
  if (rawTab === 'menu' || rawTab === 'track' || rawTab === 'zone' || rawTab === 'pay') {
    guestTab = rawTab;
  }

  let tableId = 'T07';
  if (rawTable) {
    const clean = rawTable.trim().toUpperCase();
    if (/^T[0-9]{1,3}$/.test(clean)) {
      tableId = clean;
    } else {
      const digits = rawTable.replace(/\D/g, '');
      if (digits) {
        tableId = `T${digits.padStart(2, '0')}`;
      }
    }
  }

  return { mode, adminSection, guestTab, tableId };
}

export default function App() {
  const initial = useMemo(() => resolveInitialRoute(), []);
  const [mode, setMode] = useState<AppMode>(initial.mode);
  const [adminSection, setAdminSection] = useState<AdminSection>(initial.adminSection);
  const [guestTab, setGuestTab] = useState<GuestTab>(initial.guestTab);
  const [activeTableId, setActiveTableId] = useState<string>(initial.tableId);

  const store = useRestaurantStore();

  // Sync live CMS accent color to CSS variable across entire storefront & portal
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--brand-accent',
      store.restaurant.accentColor || '#7D1D34'
    );
  }, [store.restaurant.accentColor]);

  // Keep URL query params clean and shareable
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('view');
    if (mode === 'admin') {
      url.searchParams.set('admin', 'true');
      url.searchParams.set('section', adminSection);
      url.searchParams.delete('tab');
    } else {
      url.searchParams.delete('admin');
      url.searchParams.delete('section');
      url.searchParams.set('table', activeTableId);
      url.searchParams.set('tab', guestTab);
    }
    window.history.replaceState({}, '', url.toString());
  }, [mode, adminSection, guestTab, activeTableId]);

  const activeTable = useMemo(
    () => store.tables.find((t) => t.id === activeTableId) ?? store.tables[6] ?? store.tables[0],
    [store.tables, activeTableId]
  );

  const guestActiveOrdersCount = useMemo(
    () =>
      store.orders.filter(
        (o) => o.tableId === (activeTable?.id ?? activeTableId) && o.status !== 'paid'
      ).length,
    [store.orders, activeTable?.id, activeTableId]
  );

  const handleOpenGuestTable = (tableId: string) => {
    setActiveTableId(tableId);
    setGuestTab('menu');
    setMode('guest');
  };

  const handleClaimReward = async (tableId: string) => {
    const current = store.tables.find((t) => t.id === tableId);
    if (!current) return;
    await store.upsertTableState(
      tableId,
      current.status,
      -store.restaurant.loyaltyGoal
    );
    store.showToast(`Free dessert reward claimed for ${current.label}`);
  };

  const guestNavItems: { id: GuestTab; label: string; count?: number }[] = [
    { id: 'menu', label: 'Menu' },
    { id: 'track', label: 'Track Order', count: guestActiveOrdersCount },
    { id: 'zone', label: 'Guest Zone' },
    { id: 'pay', label: 'Split & Pay' },
  ];

  // Admin Mode: strictly gated behind verified Google Admin login
  if (mode === 'admin') {
    return (
      <>
        {!store.isAdmin ? (
          <AdminLoginGate
            restaurantName={store.restaurant.name}
            user={store.user}
            authReady={store.authReady}
            onSignIn={store.signInAdmin}
            onSignOut={store.signOutAdmin}
            onBackToGuest={() => setMode('guest')}
          />
        ) : (
          <AdminPortalShell
            activeSection={adminSection}
            onChangeSection={setAdminSection}
            adminEmail={store.user?.email ?? ''}
            serverAdminVerified={store.serverAdminVerified}
            isSyncing={store.isSyncing}
            restaurant={store.restaurant}
            tables={store.tables}
            menuItems={store.menuItems}
            orders={store.orders}
            waiterCalls={store.waiterCalls}
            payments={store.payments}
            reviews={store.reviews}
            receipts={store.receipts}
            admins={store.admins}
            promoCodes={store.promoCodes}
            waitlist={store.waitlist}
            onConfirmOrder={store.confirmOrderToKitchen}
            onFireHeldCourses={store.fireHeldCourses}
            onMarkServed={store.markOrderServed}
            onUpdateCall={store.updateWaiterCallStatus}
            onSetTableStatus={(tableId, status) => store.upsertTableState(tableId, status)}
            onToggleKdsItem={store.toggleKdsItemStatus}
            onBumpKdsStation={store.completeKdsStationTicket}
            onToggleRush={store.toggleOrderRush}
            onRecallOrder={store.recallBumpedOrder}
            onAddEta={store.updateOrderEta}
            onSaveMenuItem={store.saveMenuItem}
            onDeleteMenuItem={store.deleteMenuItem}
            onToggleMenuAvailability={store.toggleMenuItemAvailability}
            onSaveCmsSettings={store.saveRestaurantSettings}
            onSeedCatalog={store.seedFirestoreCatalog}
            onSaveTable={store.saveTableRecord}
            onDeleteTable={store.deleteTableRecord}
            onSavePromoCode={store.savePromoCode}
            onDeletePromoCode={store.deletePromoCode}
            onUpdateWaitlistStatus={store.updateWaitlistStatus}
            onRemoveWaitlistEntry={store.removeWaitlistEntry}
            onAddAdmin={store.addAdminUser}
            onRemoveAdmin={store.removeAdminUser}
            onExportCsv={store.downloadCsvReport}
            onOpenGuestTable={handleOpenGuestTable}
            onSignOut={async () => {
              await store.signOutAdmin();
              setMode('guest');
            }}
            onToast={store.showToast}
          />
        )}

        <OfflineIndicator />

        {store.toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 right-4 sm:right-6 z-50 bg-[#171514] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-sm max-w-sm"
          >
            <Check className="w-4 h-4 text-[#4ADE80] shrink-0" />
            <span>{store.toast}</span>
          </div>
        )}
      </>
    );
  }

  // Public Guest QR Experience (Zero-Login, Zero Floor/KDS/Admin tabs exposed)
  return (
    <div className="min-h-screen bg-[#F6F5F3] text-[#171514] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E6E1DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setGuestTab('menu')}
            className="font-display text-lg font-bold tracking-tight text-[var(--brand-accent)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {store.restaurant.name}
          </button>

          {/* Zone 2: Clean single-line Guest navigation links */}
          <nav
            aria-label="Guest dining sections"
            className="hidden md:flex items-center gap-7"
          >
            {guestNavItems.map((item) => {
              const active = guestTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGuestTab(item.id)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#171514]' : 'text-[#67625D] hover:text-[#171514]'
                  }`}
                >
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="ml-1.5 font-mono text-xs font-semibold text-[var(--brand-accent)] tabular-nums">
                      ({item.count})
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--brand-accent)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: PWA Install + Single Admin Portal entry */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setMode('admin')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E1DA] bg-white text-xs font-semibold text-[#57524D] hover:text-[#171514] hover:border-[#171514] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Lock className="w-3.5 h-3.5" />
              Admin Portal
            </button>
          </div>
        </div>
      </header>

      {/* Main Guest Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <GuestExperience
          restaurant={store.restaurant}
          tables={store.tables}
          activeTableId={activeTableId}
          activeTab={guestTab}
          onChangeTab={setGuestTab}
          onSelectTable={setActiveTableId}
          menuItems={store.menuItems}
          orders={store.orders}
          waiterCalls={store.waiterCalls}
          promoCodes={store.promoCodes}
          waitlist={store.waitlist}
          onSubmitOrder={store.submitGuestOrder}
          onCallWaiter={store.triggerCallWaiter}
          onCompletePayment={store.completeSplitPayment}
          onSendReceipt={store.sendEmailReceipt}
          onSubmitReview={store.submitReview}
          onJoinWaitlist={store.joinWaitlist}
          onClaimReward={handleClaimReward}
          onToast={store.showToast}
        />
      </main>

      {/* Mobile Bottom Tab Bar (Guest Thumb Zone) */}
      <nav
        aria-label="Mobile guest tabs"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E1DA] grid grid-cols-4 h-16"
      >
        <button
          type="button"
          onClick={() => setGuestTab('menu')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            guestTab === 'menu' ? 'text-[var(--brand-accent)]' : 'text-[#67625D]'
          }`}
        >
          <UtensilsCrossed className="w-5 h-5" />
          <span>Menu</span>
        </button>

        <button
          type="button"
          onClick={() => setGuestTab('track')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            guestTab === 'track' ? 'text-[var(--brand-accent)]' : 'text-[#67625D]'
          }`}
        >
          <Clock className="w-5 h-5" />
          <span>Track{guestActiveOrdersCount > 0 ? ` (${guestActiveOrdersCount})` : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => setGuestTab('zone')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            guestTab === 'zone' ? 'text-[var(--brand-accent)]' : 'text-[#67625D]'
          }`}
        >
          <Gamepad2 className="w-5 h-5" />
          <span>Zone</span>
        </button>

        <button
          type="button"
          onClick={() => setGuestTab('pay')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            guestTab === 'pay' ? 'text-[var(--brand-accent)]' : 'text-[#67625D]'
          }`}
        >
          <Receipt className="w-5 h-5" />
          <span>Pay</span>
        </button>
      </nav>

      <OfflineIndicator />

      {/* Live Action Toast Notification */}
      {store.toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 bg-[#171514] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-sm max-w-sm"
        >
          <Check className="w-4 h-4 text-[#4ADE80] shrink-0" />
          <span>{store.toast}</span>
        </div>
      )}
    </div>
  );
}
