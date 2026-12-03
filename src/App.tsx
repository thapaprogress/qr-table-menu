import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  ChefHat,
  LayoutGrid,
  UtensilsCrossed,
} from 'lucide-react';
import { FloorView } from './components/floor/FloorView';
import { GuestExperience } from './components/guest/GuestExperience';
import { KdsView } from './components/kds/KdsView';
import { ManagerDashboard } from './components/manager/ManagerDashboard';
import { useRestaurantStore } from './hooks/useRestaurantStore';
import type { PillarView } from './types';

function resolveInitialRoute(): { view: PillarView; tableId: string } {
  if (typeof window === 'undefined') {
    return { view: 'guest', tableId: 'T07' };
  }
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view');
  const rawTable = params.get('table');

  let view: PillarView = 'guest';
  if (rawView === 'floor' || rawView === 'kds' || rawView === 'manager' || rawView === 'guest') {
    view = rawView;
  }

  let tableId = 'T07';
  if (rawTable) {
    const digits = rawTable.replace(/\D/g, '');
    if (digits) {
      const normalized = `T${digits.padStart(2, '0')}`;
      if (/^T0[1-8]$/.test(normalized)) {
        tableId = normalized;
      }
    }
  }

  return { view, tableId };
}

export default function App() {
  const initial = useMemo(() => resolveInitialRoute(), []);
  const [activeView, setActiveView] = useState<PillarView>(initial.view);
  const [activeTableId, setActiveTableId] = useState<string>(initial.tableId);

  const store = useRestaurantStore();

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', activeView);
    url.searchParams.set('table', activeTableId);
    window.history.replaceState({}, '', url.toString());
  }, [activeView, activeTableId]);

  const pendingFloorCount = useMemo(
    () =>
      store.orders.filter((o) => o.status === 'pending').length +
      store.waiterCalls.filter((c) => c.status === 'active').length,
    [store.orders, store.waiterCalls]
  );

  const activeKdsCount = useMemo(
    () =>
      store.orders.filter((o) => o.status === 'confirmed' || o.status === 'preparing')
        .length,
    [store.orders]
  );

  const handleOpenGuestTable = (tableId: string) => {
    setActiveTableId(tableId);
    setActiveView('guest');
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

  const navItems: { id: PillarView; label: string; count?: number }[] = [
    { id: 'guest', label: 'Guest Menu' },
    { id: 'floor', label: 'Floor Map', count: pendingFloorCount },
    { id: 'kds', label: 'Kitchen KDS', count: activeKdsCount },
    { id: 'manager', label: 'Manager' },
  ];

  return (
    <div className="min-h-screen bg-[#F6F5F3] text-[#171514] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E6E1DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('guest')}
            className="font-display text-lg font-bold tracking-tight text-[#7D1D34] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {store.restaurant.name}
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            aria-label="Primary restaurant workspaces"
            className="hidden md:flex items-center gap-7"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#171514]'
                      : 'text-[#67625D] hover:text-[#171514]'
                  }`}
                >
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="ml-1.5 font-mono text-xs font-semibold text-[#7D1D34] tabular-nums">
                      ({item.count})
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#7D1D34]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() =>
                setActiveView(activeView === 'guest' ? 'floor' : 'guest')
              }
              className="px-4 py-2 rounded-xl bg-[#7D1D34] text-white text-xs font-semibold hover:bg-[#631528] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              {activeView === 'guest'
                ? 'Open Floor Map'
                : `Guest View (${activeTableId})`}
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeView === 'guest' && (
          <GuestExperience
            restaurant={store.restaurant}
            tables={store.tables}
            activeTableId={activeTableId}
            onSelectTable={setActiveTableId}
            menuItems={store.menuItems}
            orders={store.orders}
            waiterCalls={store.waiterCalls}
            onSubmitOrder={store.submitGuestOrder}
            onCallWaiter={store.triggerCallWaiter}
            onCompletePayment={store.completeSplitPayment}
            onSendReceipt={store.sendEmailReceipt}
            onSubmitReview={store.submitReview}
            onClaimReward={handleClaimReward}
            onToast={store.showToast}
          />
        )}

        {activeView === 'floor' && (
          <FloorView
            restaurant={store.restaurant}
            tables={store.tables}
            orders={store.orders}
            waiterCalls={store.waiterCalls}
            onConfirmOrder={store.confirmOrderToKitchen}
            onMarkServed={store.markOrderServed}
            onUpdateCall={store.updateWaiterCallStatus}
            onSetTableStatus={(tableId, status) =>
              store.upsertTableState(tableId, status)
            }
            onOpenGuestTable={handleOpenGuestTable}
          />
        )}

        {activeView === 'kds' && (
          <KdsView
            orders={store.orders}
            onToggleItem={store.toggleKdsItemStatus}
            onBumpStation={store.completeKdsStationTicket}
          />
        )}

        {activeView === 'manager' && (
          <ManagerDashboard
            user={store.user}
            isAdmin={store.isAdmin}
            isSyncing={store.isSyncing}
            restaurant={store.restaurant}
            tables={store.tables}
            menuItems={store.menuItems}
            orders={store.orders}
            payments={store.payments}
            reviews={store.reviews}
            onSignIn={store.signInManager}
            onSignOut={store.signOutManager}
            onSeedCatalog={store.seedFirestoreCatalog}
            onSaveSettings={store.saveRestaurantSettings}
            onToggleItemAvailability={store.toggleMenuItemAvailability}
            onOpenGuestTable={handleOpenGuestTable}
            onToast={store.showToast}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone) */}
      <nav
        aria-label="Mobile workspace tabs"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E1DA] grid grid-cols-4 h-16"
      >
        <button
          type="button"
          onClick={() => setActiveView('guest')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            activeView === 'guest' ? 'text-[#7D1D34]' : 'text-[#67625D]'
          }`}
        >
          <UtensilsCrossed className="w-5 h-5" />
          <span>Guest</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('floor')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            activeView === 'floor' ? 'text-[#7D1D34]' : 'text-[#67625D]'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span>Floor{pendingFloorCount > 0 ? ` (${pendingFloorCount})` : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('kds')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            activeView === 'kds' ? 'text-[#7D1D34]' : 'text-[#67625D]'
          }`}
        >
          <ChefHat className="w-5 h-5" />
          <span>Kitchen</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('manager')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            activeView === 'manager' ? 'text-[#7D1D34]' : 'text-[#67625D]'
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span>Manager</span>
        </button>
      </nav>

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
