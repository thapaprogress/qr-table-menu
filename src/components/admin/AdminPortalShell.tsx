import React from 'react';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  ExternalLink,
  LayoutGrid,
  LogOut,
  Palette,
  QrCode,
  ShieldCheck,
  Tag,
  UtensilsCrossed,
} from 'lucide-react';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { FloorView } from '../floor/FloorView';
import { KdsView } from '../kds/KdsView';
import { AdminAnalyticsView } from './AdminAnalyticsView';
import { AdminCmsView } from './AdminCmsView';
import { AdminMenuCrud } from './AdminMenuCrud';
import { AdminOrdersMonitor } from './AdminOrdersMonitor';
import { AdminPromosWaitlistView } from './AdminPromosWaitlistView';
import { AdminTablesQrView } from './AdminTablesQrView';
import { AdminTeamReceiptsView } from './AdminTeamReceiptsView';
import type {
  AdminRole,
  AdminSection,
  AdminUserRecord,
  FloorZone,
  KitchenStation,
  MenuItemRecord,
  OrderRecord,
  PaymentRecord,
  PromoCodeRecord,
  ReceiptRecord,
  RestaurantConfig,
  ReviewRecord,
  TableRecord,
  TableShape,
  TableStatus,
  WaiterCallRecord,
  WaitlistEntryRecord,
  WaitlistStatus,
} from '../../types';

interface AdminPortalShellProps {
  activeSection: AdminSection;
  onChangeSection: (section: AdminSection) => void;
  adminEmail: string;
  serverAdminVerified: boolean;
  isSyncing: boolean;
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  menuItems: MenuItemRecord[];
  orders: OrderRecord[];
  waiterCalls: WaiterCallRecord[];
  payments: PaymentRecord[];
  reviews: ReviewRecord[];
  receipts: ReceiptRecord[];
  admins: AdminUserRecord[];
  promoCodes: PromoCodeRecord[];
  waitlist: WaitlistEntryRecord[];
  onConfirmOrder: (order: OrderRecord) => Promise<void>;
  onFireHeldCourses: (order: OrderRecord) => Promise<void>;
  onMarkServed: (order: OrderRecord) => Promise<void>;
  onUpdateCall: (call: WaiterCallRecord, status: 'acknowledged' | 'resolved') => Promise<void>;
  onSetTableStatus: (tableId: string, status: TableStatus) => Promise<void>;
  onToggleKdsItem: (order: OrderRecord, lineId: string) => Promise<void>;
  onBumpKdsStation: (order: OrderRecord, station: KitchenStation) => Promise<void>;
  onToggleRush: (order: OrderRecord) => Promise<void>;
  onRecallOrder: (order: OrderRecord) => Promise<void>;
  onAddEta: (order: OrderRecord, deltaMins: number) => Promise<void>;
  onSaveMenuItem: (item: MenuItemRecord) => Promise<void>;
  onDeleteMenuItem: (item: MenuItemRecord) => Promise<void>;
  onToggleMenuAvailability: (item: MenuItemRecord) => Promise<void>;
  onSaveCmsSettings: (next: Omit<RestaurantConfig, 'id'>) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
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
  onSavePromoCode: (promo: Omit<PromoCodeRecord, 'updatedAtMs'>) => Promise<void>;
  onDeletePromoCode: (promo: PromoCodeRecord) => Promise<void>;
  onUpdateWaitlistStatus: (entry: WaitlistEntryRecord, status: WaitlistStatus) => Promise<void>;
  onRemoveWaitlistEntry: (entry: WaitlistEntryRecord) => Promise<void>;
  onAddAdmin: (params: { email: string; name: string; role: AdminRole }) => Promise<void>;
  onRemoveAdmin: (adminRec: AdminUserRecord) => Promise<void>;
  onExportCsv: (
    reportType: 'orders' | 'payments' | 'reviews' | 'zreport',
    customZRows?: { metric: string; value: string; notes: string }[]
  ) => Promise<void>;
  onOpenGuestTable: (tableId: string) => void;
  onSignOut: () => Promise<void>;
  onToast: (msg: string) => void;
}

interface NavGroup {
  heading: string;
  items: {
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[];
}

export const AdminPortalShell: React.FC<AdminPortalShellProps> = ({
  activeSection,
  onChangeSection,
  adminEmail,
  isSyncing,
  restaurant,
  tables,
  menuItems,
  orders,
  waiterCalls,
  payments,
  reviews,
  receipts,
  admins,
  promoCodes,
  waitlist,
  onConfirmOrder,
  onFireHeldCourses,
  onMarkServed,
  onUpdateCall,
  onSetTableStatus,
  onToggleKdsItem,
  onBumpKdsStation,
  onToggleRush,
  onRecallOrder,
  onAddEta,
  onSaveMenuItem,
  onDeleteMenuItem,
  onToggleMenuAvailability,
  onSaveCmsSettings,
  onSeedCatalog,
  onSaveTable,
  onDeleteTable,
  onSavePromoCode,
  onDeletePromoCode,
  onUpdateWaitlistStatus,
  onRemoveWaitlistEntry,
  onAddAdmin,
  onRemoveAdmin,
  onExportCsv,
  onOpenGuestTable,
  onSignOut,
  onToast,
}) => {
  const pendingFloorCount =
    orders.filter((o) => o.status === 'pending').length +
    waiterCalls.filter((c) => c.status === 'active').length;

  const activeKdsCount = orders.filter(
    (o) => o.status === 'confirmed' || o.status === 'preparing'
  ).length;

  const waitingCount = waitlist.filter(
    (w) => w.status === 'waiting' || w.status === 'notified'
  ).length;

  const navGroups: NavGroup[] = [
    {
      heading: 'Operations',
      items: [
        { id: 'floor', label: 'Floor Map', icon: LayoutGrid, badge: pendingFloorCount },
        { id: 'kds', label: 'Kitchen KDS', icon: ChefHat, badge: activeKdsCount },
        { id: 'orders', label: 'Live Orders', icon: ClipboardList },
      ],
    },
    {
      heading: 'Management',
      items: [
        { id: 'menu', label: 'Menu & Stock', icon: UtensilsCrossed },
        { id: 'promos', label: 'Promos & Waitlist', icon: Tag, badge: waitingCount },
        { id: 'cms', label: 'Frontend CMS', icon: Palette },
        { id: 'tables', label: 'Tables & QR', icon: QrCode },
      ],
    },
    {
      heading: 'Insights & Security',
      items: [
        { id: 'analytics', label: 'Analytics & Z-Report', icon: BarChart3 },
        { id: 'team', label: 'Roles & Receipts', icon: ShieldCheck },
      ],
    },
  ];

  const allItems = navGroups.flatMap((g) => g.items);
  const currentMeta = allItems.find((i) => i.id === activeSection) ?? allItems[0];

  return (
    <div className="min-h-screen bg-[#F6F5F3] text-[#171514] flex">
      {/* Desktop Left Sidebar (240px) */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 bg-white border-r border-[#E6E1DA] sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-[#E6E1DA] flex items-center justify-between">
          <button
            type="button"
            onClick={() => onChangeSection('floor')}
            className="font-display text-base font-bold tracking-tight text-[var(--brand-accent)] truncate cursor-pointer"
          >
            {restaurant.name}
          </button>
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#78716C]">
            Admin
          </span>
        </div>

        <nav
          aria-label="Admin portal sections"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-6"
        >
          {navGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#A8A29E]">
                {group.heading}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeSection(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--brand-accent)] text-white'
                        : 'text-[#57524D] hover:bg-[#F6F5F3] hover:text-[#171514]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums ${
                          active ? 'text-white' : 'text-[var(--brand-accent)]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E6E1DA] space-y-2">
          <div className="px-2.5 py-2 rounded-xl bg-[#FAF9F7] border border-[#EFEAE4]">
            <p className="text-[11px] font-semibold text-[#171514] truncate">{adminEmail}</p>
            <p className="text-[11px] text-[#78716C]">Verified Admin Session</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#E6E1DA] text-xs font-semibold text-[#57524D] hover:text-[#B91C1C] hover:border-[#FECACA] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E6E1DA]">
          <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="lg:hidden font-display text-base font-bold text-[var(--brand-accent)] shrink-0">
                {restaurant.name}
              </span>
              <span className="lg:hidden text-[#D6D3D1]" aria-hidden="true">
                /
              </span>
              <h2 className="text-sm font-semibold text-[#171514] truncate">
                {currentMeta.label}
              </h2>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <PWAInstallButton compact />

              <button
                type="button"
                onClick={() => onOpenGuestTable('T07')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E6E1DA] bg-white text-xs font-semibold text-[#171514] hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] transition-colors whitespace-nowrap min-h-[38px]"
              >
                Preview Guest Menu
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F6F5F3] text-xs font-semibold text-[#57524D] hover:text-[#B91C1C] min-h-[38px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Section Switcher Strip */}
          <div className="lg:hidden px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
            {allItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeSection(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[var(--brand-accent)] text-white'
                      : 'bg-[#F6F5F3] text-[#57524D]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="font-mono text-[11px]">({item.badge})</span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {/* Active Admin Section Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {activeSection === 'floor' && (
            <FloorView
              restaurant={restaurant}
              tables={tables}
              orders={orders}
              waiterCalls={waiterCalls}
              waitlist={waitlist}
              onConfirmOrder={onConfirmOrder}
              onFireHeldCourses={onFireHeldCourses}
              onMarkServed={onMarkServed}
              onUpdateCall={onUpdateCall}
              onSetTableStatus={onSetTableStatus}
              onSaveTable={onSaveTable}
              onUpdateWaitlistStatus={onUpdateWaitlistStatus}
              onOpenGuestTable={onOpenGuestTable}
            />
          )}

          {activeSection === 'kds' && (
            <KdsView
              restaurant={restaurant}
              orders={orders}
              menuItems={menuItems}
              onToggleItem={onToggleKdsItem}
              onBumpStation={onBumpKdsStation}
              onFireHeldCourses={onFireHeldCourses}
              onToggle86Dish={onToggleMenuAvailability}
              onToggleRush={onToggleRush}
              onRecallOrder={onRecallOrder}
              onAddEta={onAddEta}
            />
          )}

          {activeSection === 'orders' && (
            <AdminOrdersMonitor
              restaurant={restaurant}
              orders={orders}
              onConfirmOrder={onConfirmOrder}
              onToggleRush={onToggleRush}
              onAddEta={onAddEta}
              onMarkServed={onMarkServed}
              onRecallOrder={onRecallOrder}
              onExportCsv={() => onExportCsv('orders')}
            />
          )}

          {activeSection === 'menu' && (
            <AdminMenuCrud
              restaurant={restaurant}
              menuItems={menuItems}
              onSaveItem={onSaveMenuItem}
              onDeleteItem={onDeleteMenuItem}
              onToggleAvailability={onToggleMenuAvailability}
            />
          )}

          {activeSection === 'promos' && (
            <AdminPromosWaitlistView
              restaurant={restaurant}
              promoCodes={promoCodes}
              waitlist={waitlist}
              onSavePromoCode={onSavePromoCode}
              onDeletePromoCode={onDeletePromoCode}
              onUpdateWaitlistStatus={onUpdateWaitlistStatus}
              onRemoveWaitlistEntry={onRemoveWaitlistEntry}
            />
          )}

          {activeSection === 'cms' && (
            <AdminCmsView
              restaurant={restaurant}
              isSyncing={isSyncing}
              onSaveSettings={onSaveCmsSettings}
              onSeedCatalog={onSeedCatalog}
            />
          )}

          {activeSection === 'tables' && (
            <AdminTablesQrView
              restaurant={restaurant}
              tables={tables}
              onSaveTable={onSaveTable}
              onDeleteTable={onDeleteTable}
              onOpenGuestTable={onOpenGuestTable}
              onToast={onToast}
            />
          )}

          {activeSection === 'analytics' && (
            <AdminAnalyticsView
              restaurant={restaurant}
              tables={tables}
              orders={orders}
              payments={payments}
              reviews={reviews}
              onExportCsv={onExportCsv}
              onNavigateFloor={() => onChangeSection('floor')}
            />
          )}

          {activeSection === 'team' && (
            <AdminTeamReceiptsView
              restaurant={restaurant}
              currentAdminEmail={adminEmail}
              admins={admins}
              receipts={receipts}
              onAddAdmin={onAddAdmin}
              onRemoveAdmin={onRemoveAdmin}
              onExportPaymentsCsv={() => onExportCsv('payments')}
              onExportReviewsCsv={() => onExportCsv('reviews')}
            />
          )}
        </main>
      </div>
    </div>
  );
};
