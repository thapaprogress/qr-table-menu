import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  DEFAULT_RESTAURANT,
  INITIAL_MENU_ITEMS,
  INITIAL_SAMPLE_CALLS,
  INITIAL_SAMPLE_ORDERS,
  INITIAL_SAMPLE_PAYMENTS,
  INITIAL_SAMPLE_REVIEWS,
  INITIAL_TABLES,
} from '../data/seedData';
import type {
  CartItem,
  MenuItemRecord,
  OrderItemLine,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  RestaurantConfig,
  ReviewRecord,
  StationItemStatus,
  TableRecord,
  TableStatus,
  WaiterCallRecord,
  WaiterCallStatus,
} from '../types';

const ADMIN_EMAIL = 'deepakjungthapa51@gmail.com';

function toMillis(ts: Timestamp | { toMillis?: () => number } | number | null | undefined): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  return Date.now();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function useRestaurantStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Firestore synced collections
  const [fsRestaurant, setFsRestaurant] = useState<RestaurantConfig | null>(null);
  const [fsTables, setFsTables] = useState<Record<string, TableRecord>>({});
  const [fsMenuItems, setFsMenuItems] = useState<MenuItemRecord[]>([]);
  const [fsOrders, setFsOrders] = useState<OrderRecord[]>([]);
  const [fsCalls, setFsCalls] = useState<WaiterCallRecord[]>([]);
  const [fsPayments, setFsPayments] = useState<PaymentRecord[]>([]);
  const [fsReviews, setFsReviews] = useState<ReviewRecord[]>([]);

  // Local fallbacks for sample items not yet seeded to Firestore
  const [localSampleOrders, setLocalSampleOrders] = useState<OrderRecord[]>(INITIAL_SAMPLE_ORDERS);
  const [localSampleCalls, setLocalSampleCalls] = useState<WaiterCallRecord[]>(INITIAL_SAMPLE_CALLS);
  const [localSamplePayments, setLocalSamplePayments] = useState<PaymentRecord[]>(INITIAL_SAMPLE_PAYMENTS);
  const [localSampleReviews, setLocalSampleReviews] = useState<ReviewRecord[]>(INITIAL_SAMPLE_REVIEWS);

  const [toast, setToast] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // Track Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isAdmin = useMemo(() => {
    return Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);
  }, [user]);

  // Real-time Firestore listeners
  useEffect(() => {
    const unsubRestaurant = onSnapshot(
      doc(db, 'restaurants', 'spice-garden'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setFsRestaurant({
            id: snap.id,
            name: String(d.name ?? DEFAULT_RESTAURANT.name),
            wifiSsid: String(d.wifiSsid ?? DEFAULT_RESTAURANT.wifiSsid),
            wifiPassword: String(d.wifiPassword ?? DEFAULT_RESTAURANT.wifiPassword),
            currency: (d.currency as RestaurantConfig['currency']) ?? 'INR',
            currencySymbol: String(d.currencySymbol ?? '₹'),
            taxRate: Number(d.taxRate ?? 5),
            loyaltyGoal: Number(d.loyaltyGoal ?? 500),
            loyaltyRewardText: String(d.loyaltyRewardText ?? DEFAULT_RESTAURANT.loyaltyRewardText),
          });
        }
      },
      (err) => {
        console.warn('Restaurant listener notice:', err.message);
      }
    );

    const unsubTables = onSnapshot(
      collection(db, 'tables'),
      (snap) => {
        const map: Record<string, TableRecord> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          map[docSnap.id] = {
            id: docSnap.id,
            tableNumber: String(d.tableNumber ?? docSnap.id),
            label: String(d.label ?? `Table ${docSnap.id.replace('T', '')}`),
            seats: Number(d.seats ?? 4),
            qrToken: String(d.qrToken ?? `sg-${docSnap.id.toLowerCase()}`),
            status: (d.status as TableStatus) ?? 'free',
            loyaltyPoints: Number(d.loyaltyPoints ?? 0),
            updatedAtMs: toMillis(d.updatedAt),
          };
        });
        setFsTables(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tables')
    );

    const unsubMenu = onSnapshot(
      collection(db, 'menuItems'),
      (snap) => {
        const list: MenuItemRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            name: String(d.name ?? ''),
            description: String(d.description ?? ''),
            category: (d.category as MenuItemRecord['category']) ?? 'Mains',
            price: Number(d.price ?? 0),
            station: (d.station as MenuItemRecord['station']) ?? 'grill',
            allergens: Array.isArray(d.allergens) ? d.allergens.map(String) : [],
            spiceLevel: Math.min(3, Math.max(0, Number(d.spiceLevel ?? 0))) as 0 | 1 | 2 | 3,
            sizes: {
              S: Number(d.sizes?.S ?? 0),
              M: Number(d.sizes?.M ?? 0),
              L: Number(d.sizes?.L ?? 0),
            },
            promoBadge: String(d.promoBadge ?? ''),
            imageUrl: String(d.imageUrl ?? ''),
            available: Boolean(d.available ?? true),
            isVeg: Boolean(d.isVeg ?? true),
          });
        });
        setFsMenuItems(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'menuItems')
    );

    const unsubOrders = onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        const list: OrderRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            orderNumber: String(d.orderNumber ?? '#100'),
            tableId: String(d.tableId ?? 'T07'),
            tableNumber: String(d.tableNumber ?? 'T07'),
            qrToken: String(d.qrToken ?? ''),
            status: (d.status as OrderStatus) ?? 'pending',
            items: Array.isArray(d.items) ? (d.items as OrderItemLine[]) : [],
            subtotal: Number(d.subtotal ?? 0),
            tipAmount: Number(d.tipAmount ?? 0),
            tipPercent: Number(d.tipPercent ?? 0),
            totalAmount: Number(d.totalAmount ?? 0),
            splitCount: Number(d.splitCount ?? 1),
            paymentMethod: (d.paymentMethod as PaymentMethod) ?? 'none',
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFsOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubCalls = onSnapshot(
      collection(db, 'waiterCalls'),
      (snap) => {
        const list: WaiterCallRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            tableId: String(d.tableId ?? 'T07'),
            tableNumber: String(d.tableNumber ?? 'T07'),
            qrToken: String(d.qrToken ?? ''),
            status: (d.status as WaiterCallStatus) ?? 'active',
            reason: String(d.reason ?? 'Assistance requested'),
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFsCalls(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'waiterCalls')
    );

    const unsubPayments = onSnapshot(
      collection(db, 'payments'),
      (snap) => {
        const list: PaymentRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            orderId: String(d.orderId ?? ''),
            tableId: String(d.tableId ?? ''),
            tableNumber: String(d.tableNumber ?? ''),
            splitCount: Number(d.splitCount ?? 1),
            subtotal: Number(d.subtotal ?? 0),
            tipAmount: Number(d.tipAmount ?? 0),
            amount: Number(d.amount ?? 0),
            method: (d.method as PaymentRecord['method']) ?? 'upi',
            status: 'completed',
            createdAtMs: toMillis(d.createdAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFsPayments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    );

    const unsubReviews = onSnapshot(
      collection(db, 'reviews'),
      (snap) => {
        const list: ReviewRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            orderId: String(d.orderId ?? ''),
            tableNumber: String(d.tableNumber ?? ''),
            rating: Number(d.rating ?? 5),
            comment: String(d.comment ?? ''),
            createdAtMs: toMillis(d.createdAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFsReviews(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    return () => {
      unsubRestaurant();
      unsubTables();
      unsubMenu();
      unsubOrders();
      unsubCalls();
      unsubPayments();
      unsubReviews();
    };
  }, []);

  // Merged live + initial operational datasets
  const restaurant = fsRestaurant ?? DEFAULT_RESTAURANT;

  const menuItems = useMemo(() => {
    return fsMenuItems.length > 0 ? fsMenuItems : INITIAL_MENU_ITEMS;
  }, [fsMenuItems]);

  const tables = useMemo(() => {
    return INITIAL_TABLES.map((base) => fsTables[base.id] ?? base);
  }, [fsTables]);

  const fsOrderIds = useMemo(() => new Set(fsOrders.map((o) => o.id)), [fsOrders]);

  const orders = useMemo(() => {
    const merged = [
      ...fsOrders,
      ...localSampleOrders.filter((sample) => !fsOrderIds.has(sample.id)),
    ];
    return merged.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [fsOrders, localSampleOrders, fsOrderIds]);

  const fsCallIds = useMemo(() => new Set(fsCalls.map((c) => c.id)), [fsCalls]);

  const waiterCalls = useMemo(() => {
    const merged = [
      ...fsCalls,
      ...localSampleCalls.filter((sample) => !fsCallIds.has(sample.id)),
    ];
    return merged.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [fsCalls, localSampleCalls, fsCallIds]);

  const payments = useMemo(() => {
    const ids = new Set(fsPayments.map((p) => p.id));
    return [...fsPayments, ...localSamplePayments.filter((p) => !ids.has(p.id))].sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
  }, [fsPayments, localSamplePayments]);

  const reviews = useMemo(() => {
    const ids = new Set(fsReviews.map((r) => r.id));
    return [...fsReviews, ...localSampleReviews.filter((r) => !ids.has(r.id))].sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
  }, [fsReviews, localSampleReviews]);

  // -------------------------------------------------------------------------
  // Mutations (Firestore-backed with strict blueprint conformity)
  // -------------------------------------------------------------------------

  const upsertTableState = useCallback(
    async (tableId: string, status: TableStatus, loyaltyDelta = 0) => {
      const current = tables.find((t) => t.id === tableId);
      if (!current) return;
      const nextPoints = Math.max(0, current.loyaltyPoints + loyaltyDelta);
      const existsInFs = Boolean(fsTables[tableId]);

      try {
        if (existsInFs) {
          await updateDoc(doc(db, 'tables', tableId), {
            status,
            loyaltyPoints: nextPoints,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'tables', tableId), {
            tableNumber: current.tableNumber,
            label: current.label,
            seats: current.seats,
            qrToken: current.qrToken,
            status,
            loyaltyPoints: nextPoints,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tables/${tableId}`);
      }
    },
    [tables, fsTables]
  );

  const submitGuestOrder = useCallback(
    async (table: TableRecord, cart: CartItem[]) => {
      if (cart.length === 0) return null;
      const orderId = makeDocId('ord');
      const orderNum = `#${Math.floor(130 + Math.random() * 860)}`;
      const items: OrderItemLine[] = cart.slice(0, 30).map((c, idx) => ({
        lineId: `ln-${idx + 1}-${Date.now().toString(36)}`,
        menuItemId: c.menuItem.id,
        name: c.menuItem.name.slice(0, 80),
        quantity: c.quantity,
        size: c.size,
        unitPrice: c.unitPrice,
        station: c.menuItem.station,
        stationStatus: 'queued',
      }));
      const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

      try {
        await setDoc(doc(db, 'orders', orderId), {
          orderNumber: orderNum,
          tableId: table.id,
          tableNumber: table.tableNumber,
          qrToken: table.qrToken,
          status: 'pending',
          items,
          subtotal,
          tipAmount: 0,
          tipPercent: 0,
          totalAmount: subtotal,
          splitCount: 1,
          paymentMethod: 'none',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await upsertTableState(table.id, 'occupied', 50);
        showToast(`Order ${orderNum} sent to floor staff (+50 pts added)`);
        return orderId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      }
    },
    [upsertTableState, showToast]
  );

  const confirmOrderToKitchen = useCallback(
    async (order: OrderRecord) => {
      const updatedItems = order.items.map((item) => ({
        ...item,
        stationStatus: item.stationStatus === 'done' ? ('done' as const) : ('cooking' as const),
      }));

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: 'preparing',
            items: updatedItems,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
        }
      } else {
        setLocalSampleOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? { ...o, status: 'preparing', items: updatedItems, updatedAtMs: Date.now() }
              : o
          )
        );
      }
      showToast(`${order.orderNumber} (${order.tableNumber}) confirmed & sent to kitchen`);
    },
    [fsOrderIds, showToast]
  );

  const toggleKdsItemStatus = useCallback(
    async (order: OrderRecord, lineId: string) => {
      const nextStatusMap: Record<StationItemStatus, StationItemStatus> = {
        queued: 'cooking',
        cooking: 'done',
        done: 'cooking',
      };

      const updatedItems: OrderItemLine[] = order.items.map((item) =>
        item.lineId === lineId
          ? { ...item, stationStatus: nextStatusMap[item.stationStatus] }
          : item
      );

      const allDone = updatedItems.every((i) => i.stationStatus === 'done');
      const nextOrderStatus: OrderStatus = allDone ? 'ready' : 'preparing';

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: nextOrderStatus,
            items: updatedItems,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
        }
      } else {
        setLocalSampleOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? { ...o, status: nextOrderStatus, items: updatedItems, updatedAtMs: Date.now() }
              : o
          )
        );
      }

      if (allDone) {
        showToast(`${order.orderNumber} (${order.tableNumber}) is ready to serve`);
      }
    },
    [fsOrderIds, showToast]
  );

  const completeKdsStationTicket = useCallback(
    async (order: OrderRecord, station: 'grill' | 'fry' | 'bar') => {
      const updatedItems: OrderItemLine[] = order.items.map((item) =>
        item.station === station ? { ...item, stationStatus: 'done' } : item
      );
      const allDone = updatedItems.every((i) => i.stationStatus === 'done');
      const nextOrderStatus: OrderStatus = allDone ? 'ready' : 'preparing';

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: nextOrderStatus,
            items: updatedItems,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
        }
      } else {
        setLocalSampleOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? { ...o, status: nextOrderStatus, items: updatedItems, updatedAtMs: Date.now() }
              : o
          )
        );
      }
      showToast(
        allDone
          ? `${order.orderNumber} (${order.tableNumber}) complete across all stations`
          : `${station.toUpperCase()} items completed for ${order.orderNumber}`
      );
    },
    [fsOrderIds, showToast]
  );

  const markOrderServed = useCallback(
    async (order: OrderRecord) => {
      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: 'served',
            items: order.items.map((i) => ({ ...i, stationStatus: 'done' })),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
        }
      } else {
        setLocalSampleOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  status: 'served',
                  items: o.items.map((i) => ({ ...i, stationStatus: 'done' })),
                  updatedAtMs: Date.now(),
                }
              : o
          )
        );
      }
      showToast(`${order.orderNumber} marked served at ${order.tableNumber}`);
    },
    [fsOrderIds, showToast]
  );

  const triggerCallWaiter = useCallback(
    async (table: TableRecord, reason = 'Assistance requested') => {
      const callId = makeDocId('call');
      const safeReason = reason.trim().slice(0, 80) || 'Assistance requested';

      try {
        await setDoc(doc(db, 'waiterCalls', callId), {
          tableId: table.id,
          tableNumber: table.tableNumber,
          qrToken: table.qrToken,
          status: 'active',
          reason: safeReason,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await upsertTableState(table.id, 'needs_help');
        showToast(`Request sent to floor staff for ${table.label}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `waiterCalls/${callId}`);
      }
    },
    [upsertTableState, showToast]
  );

  const updateWaiterCallStatus = useCallback(
    async (call: WaiterCallRecord, nextStatus: 'acknowledged' | 'resolved') => {
      if (fsCallIds.has(call.id)) {
        try {
          await updateDoc(doc(db, 'waiterCalls', call.id), {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `waiterCalls/${call.id}`);
        }
      } else {
        setLocalSampleCalls((prev) =>
          prev.map((c) =>
            c.id === call.id ? { ...c, status: nextStatus, updatedAtMs: Date.now() } : c
          )
        );
      }

      const nextTableStatus: TableStatus =
        nextStatus === 'acknowledged' ? 'waiter_here' : 'occupied';
      await upsertTableState(call.tableId, nextTableStatus);
      showToast(
        nextStatus === 'acknowledged'
          ? `Waiter arrived at ${call.tableNumber}`
          : `Service request resolved for ${call.tableNumber}`
      );
    },
    [fsCallIds, upsertTableState, showToast]
  );

  const completeSplitPayment = useCallback(
    async (params: {
      order: OrderRecord;
      splitCount: number;
      tipPercent: number;
      method: Exclude<PaymentMethod, 'none'>;
    }) => {
      const { order, splitCount, tipPercent, method } = params;
      const tipAmount = Math.round((order.subtotal * tipPercent) / 100);
      const totalAmount = order.subtotal + tipAmount;
      const paymentId = makeDocId('pay');

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: 'paid',
            tipAmount,
            tipPercent,
            totalAmount,
            splitCount,
            paymentMethod: method,
            updatedAt: serverTimestamp(),
          });

          await setDoc(doc(db, 'payments', paymentId), {
            orderId: order.id,
            tableId: order.tableId,
            tableNumber: order.tableNumber,
            splitCount,
            subtotal: order.subtotal,
            tipAmount,
            amount: totalAmount,
            method,
            status: 'completed',
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `payments/${paymentId}`);
        }
      } else {
        setLocalSampleOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  status: 'paid',
                  tipAmount,
                  tipPercent,
                  totalAmount,
                  splitCount,
                  paymentMethod: method,
                  updatedAtMs: Date.now(),
                }
              : o
          )
        );
        setLocalSamplePayments((prev) => [
          {
            id: paymentId,
            orderId: order.id,
            tableId: order.tableId,
            tableNumber: order.tableNumber,
            splitCount,
            subtotal: order.subtotal,
            tipAmount,
            amount: totalAmount,
            method,
            status: 'completed',
            createdAtMs: Date.now(),
          },
          ...prev,
        ]);
      }

      await upsertTableState(order.tableId, 'free', 50);
      showToast(`Payment of ${restaurant.currencySymbol}${totalAmount.toLocaleString('en-IN')} completed`);
      return {
        receiptNumber: `#${Math.floor(2480 + Math.random() * 500)}`,
        subtotal: order.subtotal,
        tipAmount,
        totalAmount,
        method,
      };
    },
    [fsOrderIds, upsertTableState, restaurant.currencySymbol, showToast]
  );

  const sendEmailReceipt = useCallback(
    async (params: {
      orderId: string;
      receiptNumber: string;
      tableNumber: string;
      guestEmail: string;
      subtotal: number;
      tipAmount: number;
      totalAmount: number;
      method: Exclude<PaymentMethod, 'none'>;
    }) => {
      const email = params.guestEmail.trim().slice(0, 120);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        showToast('Please enter a valid email address');
        return false;
      }

      if (fsOrderIds.has(params.orderId)) {
        const receiptId = makeDocId('rcpt');
        try {
          await setDoc(doc(db, 'receipts', receiptId), {
            orderId: params.orderId,
            receiptNumber: params.receiptNumber,
            tableNumber: params.tableNumber,
            guestEmail: email,
            subtotal: params.subtotal,
            tipAmount: params.tipAmount,
            totalAmount: params.totalAmount,
            method: params.method,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `receipts/${receiptId}`);
        }
      }
      showToast(`Digital receipt ${params.receiptNumber} sent to ${email}`);
      return true;
    },
    [fsOrderIds, showToast]
  );

  const submitReview = useCallback(
    async (params: { orderId: string; tableNumber: string; rating: number; comment: string }) => {
      const reviewId = makeDocId('rev');
      const safeComment = params.comment.trim().slice(0, 300);
      const safeRating = Math.min(5, Math.max(1, Math.round(params.rating)));

      if (fsOrderIds.has(params.orderId)) {
        try {
          await setDoc(doc(db, 'reviews', reviewId), {
            orderId: params.orderId,
            tableNumber: params.tableNumber,
            rating: safeRating,
            comment: safeComment,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
        }
      } else {
        setLocalSampleReviews((prev) => [
          {
            id: reviewId,
            orderId: params.orderId,
            tableNumber: params.tableNumber,
            rating: safeRating,
            comment: safeComment,
            createdAtMs: Date.now(),
          },
          ...prev,
        ]);
      }
      showToast(`Thank you for your ${safeRating}-star review`);
    },
    [fsOrderIds, showToast]
  );

  // Admin & Manager actions
  const signInManager = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to Manager Console');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Sign-in was cancelled or blocked by popup settings');
    }
  }, [showToast]);

  const signOutManager = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out');
  }, [showToast]);

  const saveRestaurantSettings = useCallback(
    async (next: Omit<RestaurantConfig, 'id'>) => {
      if (!isAdmin) {
        showToast('Sign in as restaurant manager to save settings');
        return;
      }
      try {
        await setDoc(doc(db, 'restaurants', 'spice-garden'), {
          ...next,
          updatedAt: serverTimestamp(),
        });
        showToast('Restaurant Wi-Fi and settings saved');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'restaurants/spice-garden');
      }
    },
    [isAdmin, showToast]
  );

  const toggleMenuItemAvailability = useCallback(
    async (item: MenuItemRecord) => {
      if (!isAdmin) {
        showToast('Sign in as manager to update menu items');
        return;
      }
      try {
        await setDoc(doc(db, 'menuItems', item.id), {
          name: item.name,
          description: item.description,
          category: item.category,
          price: item.price,
          station: item.station,
          allergens: item.allergens,
          spiceLevel: item.spiceLevel,
          sizes: item.sizes,
          promoBadge: item.promoBadge,
          imageUrl: item.imageUrl,
          available: !item.available,
          isVeg: item.isVeg,
          updatedAt: serverTimestamp(),
        });
        showToast(`${item.name} marked ${!item.available ? 'available' : 'sold out'}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `menuItems/${item.id}`);
      }
    },
    [isAdmin, showToast]
  );

  const seedFirestoreCatalog = useCallback(async () => {
    if (!isAdmin) {
      showToast('Sign in as manager to sync catalog to Firestore');
      return;
    }
    setIsSyncing(true);
    try {
      await setDoc(doc(db, 'restaurants', 'spice-garden'), {
        name: DEFAULT_RESTAURANT.name,
        wifiSsid: DEFAULT_RESTAURANT.wifiSsid,
        wifiPassword: DEFAULT_RESTAURANT.wifiPassword,
        currency: DEFAULT_RESTAURANT.currency,
        currencySymbol: DEFAULT_RESTAURANT.currencySymbol,
        taxRate: DEFAULT_RESTAURANT.taxRate,
        loyaltyGoal: DEFAULT_RESTAURANT.loyaltyGoal,
        loyaltyRewardText: DEFAULT_RESTAURANT.loyaltyRewardText,
        updatedAt: serverTimestamp(),
      });

      await Promise.all(
        INITIAL_TABLES.map((t) =>
          setDoc(doc(db, 'tables', t.id), {
            tableNumber: t.tableNumber,
            label: t.label,
            seats: t.seats,
            qrToken: t.qrToken,
            status: t.status,
            loyaltyPoints: t.loyaltyPoints,
            updatedAt: serverTimestamp(),
          })
        )
      );

      await Promise.all(
        INITIAL_MENU_ITEMS.map((m) =>
          setDoc(doc(db, 'menuItems', m.id), {
            name: m.name,
            description: m.description,
            category: m.category,
            price: m.price,
            station: m.station,
            allergens: m.allergens,
            spiceLevel: m.spiceLevel,
            sizes: m.sizes,
            promoBadge: m.promoBadge,
            imageUrl: m.imageUrl,
            available: m.available,
            isVeg: m.isVeg,
            updatedAt: serverTimestamp(),
          })
        )
      );

      showToast('Synced Spice Garden catalog & tables to Firestore');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed');
    } finally {
      setIsSyncing(false);
    }
  }, [isAdmin, showToast]);

  return {
    user,
    authReady,
    isAdmin,
    isSyncing,
    toast,
    showToast,
    restaurant,
    tables,
    menuItems,
    orders,
    waiterCalls,
    payments,
    reviews,
    upsertTableState,
    submitGuestOrder,
    confirmOrderToKitchen,
    toggleKdsItemStatus,
    completeKdsStationTicket,
    markOrderServed,
    triggerCallWaiter,
    updateWaiterCallStatus,
    completeSplitPayment,
    sendEmailReceipt,
    submitReview,
    signInManager,
    signOutManager,
    saveRestaurantSettings,
    toggleMenuItemAvailability,
    seedFirestoreCatalog,
  };
}
