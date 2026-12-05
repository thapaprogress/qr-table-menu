export type AppMode = 'guest' | 'admin';

export type GuestTab = 'menu' | 'track' | 'zone' | 'pay';

export type LanguageCode = 'en' | 'hi' | 'ne';

export type AdminSection =
  | 'floor'
  | 'kds'
  | 'orders'
  | 'menu'
  | 'promos'
  | 'cms'
  | 'tables'
  | 'analytics'
  | 'team';

export type MenuCategory = 'Starters' | 'Mains' | 'Desserts' | 'Drinks';

export type KitchenStation = 'grill' | 'fry' | 'bar';

export type PortionSize = 'S' | 'M' | 'L';

export type CourseType = 'starter' | 'main' | 'dessert' | 'drink';

export type FloorZone = 'Main Hall' | 'Patio' | 'VIP';

export type TableShape = 'square' | 'round' | 'rect';

export type TableStatus = 'free' | 'occupied' | 'needs_help' | 'waiter_here';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'paid';

export type StationItemStatus = 'queued' | 'cooking' | 'done';

export type PaymentMethod = 'none' | 'cash' | 'bank' | 'card' | 'upi';

export type WaiterCallStatus = 'active' | 'acknowledged' | 'resolved';

export type WaitlistStatus = 'waiting' | 'notified' | 'seated' | 'cancelled';

export type AccentHex = '#7D1D34' | '#1F4E3D' | '#24346B' | '#6B4423';

export type AdminRole = 'owner' | 'admin' | 'kitchen_lead';

export interface DishModifier {
  id: string;
  label: string;
  price: number;
}

export interface DishTranslation {
  name: string;
  description: string;
}

export interface RestaurantConfig {
  id: string;
  name: string;
  tagline: string;
  heroTitle: string;
  accentColor: AccentHex;
  wifiSsid: string;
  wifiPassword: string;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  currencySymbol: string;
  taxRate: number;
  loyaltyGoal: number;
  loyaltyRewardText: string;
  autoConfirmOrders: boolean;
  estimatedPrepMinutes: number;
}

export interface TableRecord {
  id: string;
  tableNumber: string;
  label: string;
  seats: number;
  qrToken: string;
  status: TableStatus;
  loyaltyPoints: number;
  zone: FloorZone;
  assignedWaiter: string;
  posX: number;
  posY: number;
  shape: TableShape;
  updatedAtMs: number;
}

export interface MenuItemRecord {
  id: string;
  name: string;
  description: string;
  category: MenuCategory;
  price: number;
  station: KitchenStation;
  allergens: string[];
  spiceLevel: 0 | 1 | 2 | 3;
  sizes: Record<PortionSize, number>;
  promoBadge: string;
  imageUrl: string;
  available: boolean;
  isVeg: boolean;
  stockCount: number; // -1 = unlimited, 0 = sold out, >0 = remaining portions
  modifiers: DishModifier[];
  course: CourseType;
  translations?: Partial<Record<'hi' | 'ne', DishTranslation>>;
}

export interface OrderItemLine {
  lineId: string;
  menuItemId: string;
  name: string;
  quantity: number;
  size: PortionSize;
  unitPrice: number;
  station: KitchenStation;
  stationStatus: StationItemStatus;
  modifiers?: string[];
  note?: string;
  course?: CourseType;
  held?: boolean;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  tableId: string;
  tableNumber: string;
  qrToken: string;
  status: OrderStatus;
  isRush: boolean;
  estimatedMinutes: number;
  bumpedAtMs: number;
  items: OrderItemLine[];
  subtotal: number;
  tipAmount: number;
  tipPercent: number;
  totalAmount: number;
  splitCount: number;
  paymentMethod: PaymentMethod;
  notes: string;
  courseHold: boolean;
  promoCode: string;
  discountAmount: number;
  paidLineIds: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WaiterCallRecord {
  id: string;
  tableId: string;
  tableNumber: string;
  qrToken: string;
  status: WaiterCallStatus;
  reason: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  tableId: string;
  tableNumber: string;
  splitCount: number;
  subtotal: number;
  tipAmount: number;
  amount: number;
  method: Exclude<PaymentMethod, 'none'>;
  status: 'completed';
  createdAtMs: number;
}

export interface ReceiptRecord {
  id: string;
  orderId: string;
  receiptNumber: string;
  tableNumber: string;
  guestEmail: string;
  subtotal: number;
  tipAmount: number;
  totalAmount: number;
  method: Exclude<PaymentMethod, 'none'>;
  createdAtMs: number;
}

export interface ReviewRecord {
  id: string;
  orderId: string;
  tableNumber: string;
  rating: number;
  comment: string;
  createdAtMs: number;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  createdAtMs: number;
}

export interface PromoCodeRecord {
  id: string;
  code: string;
  label: string;
  type: 'percent' | 'flat';
  value: number;
  minOrder: number;
  happyHourStart: number; // -1 if always active, else 0-23
  happyHourEnd: number;   // -1 if always active, else 0-23
  active: boolean;
  updatedAtMs: number;
}

export interface WaitlistEntryRecord {
  id: string;
  guestName: string;
  partySize: number;
  contactNote: string;
  status: WaitlistStatus;
  estimatedWaitMins: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CartItem {
  key: string;
  menuItem: MenuItemRecord;
  size: PortionSize;
  quantity: number;
  unitPrice: number;
  modifiers: DishModifier[];
  note: string;
  holdCourse: boolean;
}
