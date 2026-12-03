export type PillarView = 'guest' | 'floor' | 'kds' | 'manager';

export type GuestTab = 'menu' | 'order' | 'zone' | 'pay';

export type MenuCategory = 'Starters' | 'Mains' | 'Desserts' | 'Drinks';

export type KitchenStation = 'grill' | 'fry' | 'bar';

export type PortionSize = 'S' | 'M' | 'L';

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

export interface RestaurantConfig {
  id: string;
  name: string;
  wifiSsid: string;
  wifiPassword: string;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  currencySymbol: string;
  taxRate: number;
  loyaltyGoal: number;
  loyaltyRewardText: string;
}

export interface TableRecord {
  id: string;
  tableNumber: string;
  label: string;
  seats: number;
  qrToken: string;
  status: TableStatus;
  loyaltyPoints: number;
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
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  tableId: string;
  tableNumber: string;
  qrToken: string;
  status: OrderStatus;
  items: OrderItemLine[];
  subtotal: number;
  tipAmount: number;
  tipPercent: number;
  totalAmount: number;
  splitCount: number;
  paymentMethod: PaymentMethod;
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

export interface ReviewRecord {
  id: string;
  orderId: string;
  tableNumber: string;
  rating: number;
  comment: string;
  createdAtMs: number;
}

export interface CartItem {
  key: string;
  menuItem: MenuItemRecord;
  size: PortionSize;
  quantity: number;
  unitPrice: number;
}
