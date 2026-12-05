import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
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
  INITIAL_PROMO_CODES,
  INITIAL_SAMPLE_CALLS,
  INITIAL_SAMPLE_ORDERS,
  INITIAL_SAMPLE_PAYMENTS,
  INITIAL_SAMPLE_REVIEWS,
  INITIAL_TABLES,
  INITIAL_WAITLIST,
} from '../data/seedData';
import type {
  AccentHex,
  AdminRole,
  AdminUserRecord,
  CartItem,
  CourseType,
  DishModifier,
  FloorZone,
  MenuItemRecord,
  OrderItemLine,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  PromoCodeRecord,
  ReceiptRecord,
  RestaurantConfig,
  ReviewRecord,
  StationItemStatus,
  TableRecord,
  TableShape,
  TableStatus,
  WaiterCallRecord,
  WaitlistEntryRecord,
  WaitlistStatus,
} from '../types';

const BOOTSTRAPPED_ADMIN_EMAIL = 'deepakjungthapa51@gmail.com';

function toMillis(
  ts: Timestamp | { toMillis?: () => number } | number | null | undefined
): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  return Date.now();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

function sanitizeMenuItemDoc(item: MenuItemRecord) {
  return {
    name: item.name.trim().slice(0, 80),
    description: item.description.trim().slice(0, 240),
    category: item.category,
    price: Math.max(1, Number(item.price) || 1),
    station: item.station,
    allergens: item.allergens.slice(0, 8).map((a) => a.trim().slice(0, 40)).filter(Boolean),
    spiceLevel: Math.min(3, Math.max(0, Number(item.spiceLevel) || 0)),
    sizes: {
      S: Number(item.sizes.S) || 0,
      M: Number(item.sizes.M) || 0,
      L: Number(item.sizes.L) || 0,
    },
    promoBadge: item.promoBadge.trim().slice(0, 32),
    imageUrl: item.imageUrl.trim().slice(0, 120000),
    available: Boolean(item.available),
    isVeg: Boolean(item.isVeg),
    stockCount: Math.min(5000, Math.max(-1, Number(item.stockCount ?? -1))),
    modifiers: (item.modifiers ?? []).slice(0, 10).map((m) => ({
      id: m.id || makeDocId('mod'),
      label: m.label.trim().slice(0, 48),
      price: Math.max(0, Number(m.price) || 0),
    })),
    course: item.course || 'main',
    translations: {
      hi: {
        name: (item.translations?.hi?.name ?? '').trim().slice(0, 80),
        description: (item.translations?.hi?.description ?? '').trim().slice(0, 240),
      },
      ne: {
        name: (item.translations?.ne?.name ?? '').trim().slice(0, 80),
        description: (item.translations?.ne?.description ?? '').trim().slice(0, 240),
      },
    },
    updatedAt: serverTimestamp(),
  };
}

export function useRestaurantStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isFirestoreListedAdmin, setIsFirestoreListedAdmin] = useState(false);
  const [serverAdminVerified, setServerAdminVerified] = useState(false);

  // Public & operational Firestore collections
  const [fsRestaurant, setFsRestaurant] = useState<RestaurantConfig | null>(null);
  const [fsTables, setFsTables] = useState<TableRecord[]>([]);
  const [fsMenuItems, setFsMenuItems] = useState<MenuItemRecord[]>([]);
  const [fsOrders, setFsOrders] = useState<OrderRecord[]>([]);
  const [fsCalls, setFsCalls] = useState<WaiterCallRecord[]>([]);
  const [fsPromos, setFsPromos] = useState<PromoCodeRecord[]>([]);
  const [fsWaitlist, setFsWaitlist] = useState<WaitlistEntryRecord[]>([]);

  // Admin-only private Firestore collections
  const [fsPayments, setFsPayments] = useState<PaymentRecord[]>([]);
  const [fsReviews, setFsReviews] = useState<ReviewRecord[]>([]);
  const [fsReceipts, setFsReceipts] = useState<ReceiptRecord[]>([]);
  const [fsAdmins, setFsAdmins] = useState<AdminUserRecord[]>([]);

  // Local sample items when DB is freshly provisioned
  const [localMenuOverrides, setLocalMenuOverrides] = useState<Record<string, Partial<MenuItemRecord>>>({});
  const [localTableOverrides, setLocalTableOverrides] = useState<Record<string, Partial<TableRecord>>>({});
  const [localSampleOrders, setLocalSampleOrders] = useState<OrderRecord[]>(INITIAL_SAMPLE_ORDERS);
  const [localSampleCalls, setLocalSampleCalls] = useState<WaiterCallRecord[]>(INITIAL_SAMPLE_CALLS);
  const [localSamplePayments, setLocalSamplePayments] = useState<PaymentRecord[]>(INITIAL_SAMPLE_PAYMENTS);
  const [localSampleReviews, setLocalSampleReviews] = useState<ReviewRecord[]>(INITIAL_SAMPLE_REVIEWS);
  const [localSamplePromos, setLocalSamplePromos] = useState<PromoCodeRecord[]>(INITIAL_PROMO_CODES);
  const [localSampleWaitlist, setLocalSampleWaitlist] = useState<WaitlistEntryRecord[]>(INITIAL_WAITLIST);

  const [toast, setToast] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3400);
  }, []);

  // Auth listener + admin membership check + Express token verification
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setIsFirestoreListedAdmin(false);
      setServerAdminVerified(false);

      if (u && u.emailVerified && u.email) {
        const lowerEmail = u.email.toLowerCase();
        if (lowerEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
          setIsFirestoreListedAdmin(true);
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', normalizeEmailKey(lowerEmail)));
            setIsFirestoreListedAdmin(adminSnap.exists());
          } catch {
            setIsFirestoreListedAdmin(false);
          }
        }

        try {
          const token = await u.getIdToken();
          const res = await fetch('/api/admin/verify', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
          });
          if (res.ok) {
            setServerAdminVerified(true);
          }
        } catch {
          // Non-fatal during dev server reload
        }
      }

      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isAdmin = useMemo(() => {
    return Boolean(
      user &&
        user.emailVerified &&
        (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL || isFirestoreListedAdmin)
    );
  }, [user, isFirestoreListedAdmin]);

  // Real-time public/operational Firestore listeners
  useEffect(() => {
    const unsubRestaurant = onSnapshot(
      doc(db, 'restaurants', 'spice-garden'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setFsRestaurant({
            id: snap.id,
            name: String(d.name ?? DEFAULT_RESTAURANT.name),
            tagline: String(d.tagline ?? DEFAULT_RESTAURANT.tagline),
            heroTitle: String(d.heroTitle ?? DEFAULT_RESTAURANT.heroTitle),
            accentColor: (d.accentColor as AccentHex) ?? DEFAULT_RESTAURANT.accentColor,
            wifiSsid: String(d.wifiSsid ?? DEFAULT_RESTAURANT.wifiSsid),
            wifiPassword: String(d.wifiPassword ?? DEFAULT_RESTAURANT.wifiPassword),
            currency: (d.currency as RestaurantConfig['currency']) ?? 'INR',
            currencySymbol: String(d.currencySymbol ?? '₹'),
            taxRate: Number(d.taxRate ?? 5),
            loyaltyGoal: Number(d.loyaltyGoal ?? 500),
            loyaltyRewardText: String(
              d.loyaltyRewardText ?? DEFAULT_RESTAURANT.loyaltyRewardText
            ),
            autoConfirmOrders: Boolean(d.autoConfirmOrders ?? false),
            estimatedPrepMinutes: Number(d.estimatedPrepMinutes ?? 14),
          });
        }
      },
      (err) => {
        console.warn('Restaurant listener notice:', err.message);
      }
    );

    const unsubTables = onSnapshot(
      query(collection(db, 'tables'), where('seats', '>=', 1), where('seats', '<=', 24)),
      (snap) => {
        const list: TableRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const fallback = INITIAL_TABLES.find((t) => t.id === docSnap.id);
          list.push({
            id: docSnap.id,
            tableNumber: String(d.tableNumber ?? docSnap.id),
            label: String(d.label ?? `Table ${docSnap.id.replace('T', '')}`),
            seats: Number(d.seats ?? 4),
            qrToken: String(d.qrToken ?? `sg-${docSnap.id.toLowerCase()}`),
            status: (d.status as TableStatus) ?? 'free',
            loyaltyPoints: Number(d.loyaltyPoints ?? 0),
            zone: (d.zone as FloorZone) ?? fallback?.zone ?? 'Main Hall',
            assignedWaiter: String(d.assignedWaiter ?? fallback?.assignedWaiter ?? 'Aarav'),
            posX: Number(d.posX ?? fallback?.posX ?? 20),
            posY: Number(d.posY ?? fallback?.posY ?? 30),
            shape: (d.shape as TableShape) ?? fallback?.shape ?? 'square',
            updatedAtMs: toMillis(d.updatedAt),
          });
        });
        list.sort((a, b) => a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true }));
        setFsTables(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tables')
    );

    const unsubMenu = onSnapshot(
      query(collection(db, 'menuItems'), where('price', '>=', 0), where('price', '<=', 50000)),
      (snap) => {
        const list: MenuItemRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const fallback = INITIAL_MENU_ITEMS.find((m) => m.id === docSnap.id);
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
            stockCount: typeof d.stockCount === 'number' ? d.stockCount : (fallback?.stockCount ?? -1),
            modifiers: Array.isArray(d.modifiers)
              ? (d.modifiers as DishModifier[])
              : (fallback?.modifiers ?? []),
            course: (d.course as CourseType) ?? fallback?.course ?? 'main',
            translations: d.translations ?? fallback?.translations,
          });
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        setFsMenuItems(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'menuItems')
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('subtotal', '>=', 0), where('subtotal', '<=', 500000)),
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
            isRush: Boolean(d.isRush ?? false),
            estimatedMinutes: Number(d.estimatedMinutes ?? 14),
            bumpedAtMs: Number(d.bumpedAtMs ?? 0),
            items: Array.isArray(d.items) ? (d.items as OrderItemLine[]) : [],
            subtotal: Number(d.subtotal ?? 0),
            tipAmount: Number(d.tipAmount ?? 0),
            tipPercent: Number(d.tipPercent ?? 0),
            totalAmount: Number(d.totalAmount ?? 0),
            splitCount: Number(d.splitCount ?? 1),
            paymentMethod: (d.paymentMethod as PaymentMethod) ?? 'none',
            notes: String(d.notes ?? ''),
            courseHold: Boolean(d.courseHold ?? false),
            promoCode: String(d.promoCode ?? ''),
            discountAmount: Number(d.discountAmount ?? 0),
            paidLineIds: Array.isArray(d.paidLineIds) ? d.paidLineIds.map(String) : [],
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
      query(
        collection(db, 'waiterCalls'),
        where('tableNumber', '>=', 'T'),
        where('tableNumber', '<=', 'TZ')
      ),
      (snap) => {
        const list: WaiterCallRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            tableId: String(d.tableId ?? 'T07'),
            tableNumber: String(d.tableNumber ?? 'T07'),
            qrToken: String(d.qrToken ?? ''),
            status: (d.status as WaiterCallRecord['status']) ?? 'active',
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

    const unsubPromos = onSnapshot(
      query(collection(db, 'promoCodes'), where('value', '>', 0), where('value', '<=', 50000)),
      (snap) => {
        const list: PromoCodeRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            code: String(d.code ?? '').toUpperCase(),
            label: String(d.label ?? ''),
            type: d.type === 'flat' ? 'flat' : 'percent',
            value: Number(d.value ?? 10),
            minOrder: Number(d.minOrder ?? 0),
            happyHourStart: Number(d.happyHourStart ?? -1),
            happyHourEnd: Number(d.happyHourEnd ?? -1),
            active: Boolean(d.active ?? true),
            updatedAtMs: toMillis(d.updatedAt),
          });
        });
        list.sort((a, b) => a.code.localeCompare(b.code));
        setFsPromos(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'promoCodes')
    );

    const unsubWaitlist = onSnapshot(
      query(collection(db, 'waitlist'), where('partySize', '>=', 1), where('partySize', '<=', 20)),
      (snap) => {
        const list: WaitlistEntryRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            guestName: String(d.guestName ?? ''),
            partySize: Number(d.partySize ?? 2),
            contactNote: String(d.contactNote ?? ''),
            status: (d.status as WaitlistStatus) ?? 'waiting',
            estimatedWaitMins: Number(d.estimatedWaitMins ?? 15),
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          });
        });
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setFsWaitlist(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'waitlist')
    );

    return () => {
      unsubRestaurant();
      unsubTables();
      unsubMenu();
      unsubOrders();
      unsubCalls();
      unsubPromos();
      unsubWaitlist();
    };
  }, []);

  // Admin-only listeners (payments, reviews, receipts PII, admin roster)
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setFsPayments([]);
      setFsReviews([]);
      setFsReceipts([]);
      setFsAdmins([]);
      return;
    }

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

    const unsubReceipts = onSnapshot(
      collection(db, 'receipts'),
      (snap) => {
        const list: ReceiptRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            orderId: String(d.orderId ?? ''),
            receiptNumber: String(d.receiptNumber ?? ''),
            tableNumber: String(d.tableNumber ?? ''),
            guestEmail: String(d.guestEmail ?? ''),
            subtotal: Number(d.subtotal ?? 0),
            tipAmount: Number(d.tipAmount ?? 0),
            totalAmount: Number(d.totalAmount ?? 0),
            method: (d.method as ReceiptRecord['method']) ?? 'upi',
            createdAtMs: toMillis(d.createdAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFsReceipts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'receipts')
    );

    const unsubAdmins = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        const list: AdminUserRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            email: String(d.email ?? ''),
            name: String(d.name ?? ''),
            role: (d.role as AdminRole) ?? 'admin',
            createdAtMs: toMillis(d.createdAt),
          });
        });
        list.sort((a, b) => a.email.localeCompare(b.email));
        setFsAdmins(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
    );

    return () => {
      unsubPayments();
      unsubReviews();
      unsubReceipts();
      unsubAdmins();
    };
  }, [authReady, isAdmin]);

  // Merged datasets
  const restaurant = fsRestaurant ?? DEFAULT_RESTAURANT;

  const fsMenuMap = useMemo(() => {
    const m: Record<string, MenuItemRecord> = {};
    fsMenuItems.forEach((i) => {
      m[i.id] = i;
    });
    return m;
  }, [fsMenuItems]);

  const menuItems = useMemo(() => {
    if (fsMenuItems.length > 0) return fsMenuItems;
    return INITIAL_MENU_ITEMS.map((item) => ({
      ...item,
      ...(localMenuOverrides[item.id] ?? {}),
    }));
  }, [fsMenuItems, localMenuOverrides]);

  const fsTableMap = useMemo(() => {
    const m: Record<string, TableRecord> = {};
    fsTables.forEach((t) => {
      m[t.id] = t;
    });
    return m;
  }, [fsTables]);

  const tables = useMemo(() => {
    if (fsTables.length > 0) return fsTables;
    return INITIAL_TABLES.map((t) => ({
      ...t,
      ...(localTableOverrides[t.id] ?? {}),
    }));
  }, [fsTables, localTableOverrides]);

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

  const promoCodes = useMemo(() => {
    return fsPromos.length > 0 ? fsPromos : localSamplePromos;
  }, [fsPromos, localSamplePromos]);

  const fsWaitlistIds = useMemo(() => new Set(fsWaitlist.map((w) => w.id)), [fsWaitlist]);

  const waitlist = useMemo(() => {
    const merged = [
      ...fsWaitlist,
      ...localSampleWaitlist.filter((w) => !fsWaitlistIds.has(w.id)),
    ];
    return merged.sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [fsWaitlist, localSampleWaitlist, fsWaitlistIds]);

  // -------------------------------------------------------------------------
  // Guest & Shared Operational Mutations
  // -------------------------------------------------------------------------
  const upsertTableState = useCallback(
    async (tableId: string, status: TableStatus, loyaltyDelta = 0) => {
      const current = tables.find((t) => t.id === tableId);
      if (!current) return;
      const nextPoints = Math.max(0, current.loyaltyPoints + loyaltyDelta);
      const existsInFs = Boolean(fsTableMap[tableId]);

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
            zone: current.zone,
            assignedWaiter: current.assignedWaiter,
            posX: current.posX,
            posY: current.posY,
            shape: current.shape,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tables/${tableId}`);
      }
    },
    [tables, fsTableMap]
  );

  // Decrement stock for stock-tracked items when ordered
  const decrementOrderedStock = useCallback(
    async (cart: CartItem[]) => {
      const qtyByItem: Record<string, number> = {};
      cart.forEach((c) => {
        qtyByItem[c.menuItem.id] = (qtyByItem[c.menuItem.id] ?? 0) + c.quantity;
      });

      for (const [itemId, qty] of Object.entries(qtyByItem)) {
        const current = menuItems.find((m) => m.id === itemId);
        if (!current || current.stockCount < 0) continue;
        const nextStock = Math.max(0, current.stockCount - qty);
        const nextAvailable = nextStock > 0 ? current.available : false;

        if (fsMenuMap[itemId]) {
          try {
            await updateDoc(doc(db, 'menuItems', itemId), {
              stockCount: nextStock,
              available: nextAvailable,
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal if stock already hit 0 concurrently
          }
        } else {
          setLocalMenuOverrides((prev) => ({
            ...prev,
            [itemId]: { ...(prev[itemId] ?? {}), stockCount: nextStock, available: nextAvailable },
          }));
        }
      }
    },
    [menuItems, fsMenuMap]
  );

  const submitGuestOrder = useCallback(
    async (
      table: TableRecord,
      cart: CartItem[],
      options?: { orderNote?: string; mergeIntoOrderId?: string }
    ) => {
      if (cart.length === 0) return null;
      const autoRoute = Boolean(fsRestaurant?.autoConfirmOrders);
      const initialStatus: OrderStatus = autoRoute ? 'preparing' : 'pending';
      const safeOrderNote = (options?.orderNote ?? '').trim().slice(0, 200);

      const newItems: OrderItemLine[] = cart.slice(0, 20).map((c, idx) => ({
        lineId: `ln-${idx + 1}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        menuItemId: c.menuItem.id,
        name: c.menuItem.name.slice(0, 80),
        quantity: c.quantity,
        size: c.size,
        unitPrice: c.unitPrice,
        station: c.menuItem.station,
        stationStatus: c.holdCourse ? 'queued' : autoRoute ? 'cooking' : 'queued',
        modifiers: c.modifiers.map((m) => m.label),
        note: c.note.trim().slice(0, 100),
        course: c.menuItem.course || 'main',
        held: Boolean(c.holdCourse),
      }));

      // Running Tab merge into existing unpaid order
      if (options?.mergeIntoOrderId) {
        const existingOrder = orders.find(
          (o) => o.id === options.mergeIntoOrderId && o.status !== 'paid'
        );
        if (existingOrder && existingOrder.items.length + newItems.length <= 40) {
          const combinedItems = [...existingOrder.items, ...newItems];
          const nextSubtotal = combinedItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
          const nextNotes = [existingOrder.notes, safeOrderNote].filter(Boolean).join(' · ').slice(0, 200);
          const hasHold = existingOrder.courseHold || newItems.some((i) => i.held);

          if (fsOrderIds.has(existingOrder.id)) {
            try {
              await updateDoc(doc(db, 'orders', existingOrder.id), {
                items: combinedItems,
                subtotal: nextSubtotal,
                totalAmount: Math.max(0, nextSubtotal - existingOrder.discountAmount + existingOrder.tipAmount),
                notes: nextNotes,
                courseHold: hasHold,
                status: autoRoute ? 'preparing' : 'pending',
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, `orders/${existingOrder.id}`);
            }
          } else {
            setLocalSampleOrders((prev) =>
              prev.map((o) =>
                o.id === existingOrder.id
                  ? {
                      ...o,
                      items: combinedItems,
                      subtotal: nextSubtotal,
                      totalAmount: Math.max(0, nextSubtotal - o.discountAmount + o.tipAmount),
                      notes: nextNotes,
                      courseHold: hasHold,
                      status: autoRoute ? 'preparing' : 'pending',
                      updatedAtMs: Date.now(),
                    }
                  : o
              )
            );
          }

          await decrementOrderedStock(cart);
          await upsertTableState(table.id, 'occupied', 30);
          showToast(`Added ${newItems.length} item(s) to running tab ${existingOrder.orderNumber} (+30 pts)`);
          return existingOrder.id;
        }
      }

      const orderId = makeDocId('ord');
      const orderNum = `#${Math.floor(130 + Math.random() * 860)}`;
      const subtotal = newItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      const estMins = Math.min(
        45,
        Math.max(8, (restaurant.estimatedPrepMinutes || 14) + Math.floor(newItems.length / 3) * 2)
      );
      const courseHold = newItems.some((i) => i.held);

      try {
        await setDoc(doc(db, 'orders', orderId), {
          orderNumber: orderNum,
          tableId: table.id,
          tableNumber: table.tableNumber,
          qrToken: table.qrToken,
          status: initialStatus,
          isRush: false,
          estimatedMinutes: estMins,
          bumpedAtMs: 0,
          items: newItems,
          subtotal,
          tipAmount: 0,
          tipPercent: 0,
          totalAmount: subtotal,
          splitCount: 1,
          paymentMethod: 'none',
          notes: safeOrderNote,
          courseHold,
          promoCode: '',
          discountAmount: 0,
          paidLineIds: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await decrementOrderedStock(cart);
        await upsertTableState(table.id, 'occupied', 50);
        showToast(
          autoRoute
            ? `Order ${orderNum} auto-confirmed straight to kitchen (+50 pts)`
            : `Order ${orderNum} placed — track live progress (+50 pts)`
        );
        return orderId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      }
    },
    [
      fsRestaurant?.autoConfirmOrders,
      restaurant.estimatedPrepMinutes,
      orders,
      fsOrderIds,
      decrementOrderedStock,
      upsertTableState,
      showToast,
    ]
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
        showToast(`Request sent to ${table.assignedWaiter || 'staff'} for ${table.label}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `waiterCalls/${callId}`);
      }
    },
    [upsertTableState, showToast]
  );

  const completeSplitPayment = useCallback(
    async (params: {
      order: OrderRecord;
      splitCount: number;
      tipPercent: number;
      method: Exclude<PaymentMethod, 'none'>;
      selectedLineIds?: string[];
      promoCode?: string;
      discountAmount?: number;
    }) => {
      const { order, splitCount, tipPercent, method, selectedLineIds } = params;
      const discountAmount = Math.max(0, Math.round(params.discountAmount ?? 0));
      const promoCode = (params.promoCode ?? '').trim().toUpperCase().slice(0, 24);

      const isPartialByItem =
        Array.isArray(selectedLineIds) &&
        selectedLineIds.length > 0 &&
        selectedLineIds.length < order.items.filter((i) => !order.paidLineIds.includes(i.lineId)).length;

      const payingItems =
        Array.isArray(selectedLineIds) && selectedLineIds.length > 0
          ? order.items.filter((i) => selectedLineIds.includes(i.lineId))
          : order.items.filter((i) => !order.paidLineIds.includes(i.lineId));

      const rawPaySubtotal = payingItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
      const netSubtotal = Math.max(0, rawPaySubtotal - discountAmount);
      const tipAmount = Math.round((netSubtotal * tipPercent) / 100);
      const totalAmount = netSubtotal + tipAmount;
      const paymentId = makeDocId('pay');

      const nextPaidLineIds = Array.from(
        new Set([...order.paidLineIds, ...payingItems.map((i) => i.lineId)])
      );
      const allLinesSettled =
        !isPartialByItem || order.items.every((i) => nextPaidLineIds.includes(i.lineId));
      const nextStatus: OrderStatus = allLinesSettled ? 'paid' : order.status;

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: nextStatus,
            tipAmount: order.tipAmount + tipAmount,
            tipPercent,
            totalAmount: Math.max(0, order.subtotal - (order.discountAmount + discountAmount) + order.tipAmount + tipAmount),
            splitCount,
            paymentMethod: method,
            promoCode: promoCode || order.promoCode,
            discountAmount: order.discountAmount + discountAmount,
            paidLineIds: nextPaidLineIds,
            updatedAt: serverTimestamp(),
          });

          await setDoc(doc(db, 'payments', paymentId), {
            orderId: order.id,
            tableId: order.tableId,
            tableNumber: order.tableNumber,
            splitCount,
            subtotal: netSubtotal,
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
                  status: nextStatus,
                  tipAmount: o.tipAmount + tipAmount,
                  tipPercent,
                  totalAmount: Math.max(0, o.subtotal - (o.discountAmount + discountAmount) + o.tipAmount + tipAmount),
                  splitCount,
                  paymentMethod: method,
                  promoCode: promoCode || o.promoCode,
                  discountAmount: o.discountAmount + discountAmount,
                  paidLineIds: nextPaidLineIds,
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
            subtotal: netSubtotal,
            tipAmount,
            amount: totalAmount,
            method,
            status: 'completed',
            createdAtMs: Date.now(),
          },
          ...prev,
        ]);
      }

      if (allLinesSettled) {
        await upsertTableState(order.tableId, 'free', 50);
      }
      showToast(
        allLinesSettled
          ? `Payment of ${restaurant.currencySymbol}${totalAmount.toLocaleString('en-IN')} completed`
          : `Paid ${restaurant.currencySymbol}${totalAmount.toLocaleString('en-IN')} for ${payingItems.length} dish(es) — remaining items open`
      );
      return {
        receiptNumber: `#${Math.floor(2480 + Math.random() * 500)}`,
        subtotal: rawPaySubtotal,
        discountAmount,
        promoCode,
        tipAmount,
        totalAmount,
        method,
        items: payingItems,
        isPartial: !allLinesSettled,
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

      try {
        await fetch('/api/receipts/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...params,
            guestEmail: email,
            restaurantName: restaurant.name,
            currencySymbol: restaurant.currencySymbol,
          }),
        });
      } catch {
        // Firestore record already persisted
      }

      showToast(`Digital receipt ${params.receiptNumber} recorded for ${email}`);
      return true;
    },
    [fsOrderIds, restaurant.name, restaurant.currencySymbol, showToast]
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

  // Guest Walk-in Waitlist Join
  const joinWaitlist = useCallback(
    async (params: { guestName: string; partySize: number; contactNote: string }) => {
      const guestName = params.guestName.trim().slice(0, 60);
      if (!guestName) return null;
      const partySize = Math.min(20, Math.max(1, Number(params.partySize) || 2));
      const contactNote = params.contactNote.trim().slice(0, 60);
      const waitingAhead = waitlist.filter((w) => w.status === 'waiting').length;
      const estimatedWaitMins = Math.min(120, Math.max(5, (waitingAhead + 1) * 8));
      const entryId = makeDocId('wl');

      try {
        await setDoc(doc(db, 'waitlist', entryId), {
          guestName,
          partySize,
          contactNote,
          status: 'waiting',
          estimatedWaitMins,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`${guestName} added to waitlist (~${estimatedWaitMins} min wait)`);
        return entryId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `waitlist/${entryId}`);
      }
    },
    [waitlist, showToast]
  );

  // -------------------------------------------------------------------------
  // Admin-Only Back-of-House Mutations
  // -------------------------------------------------------------------------
  const requireAdminGuard = useCallback((): boolean => {
    if (!isAdmin) {
      showToast('Admin login required for back-of-house changes');
      return false;
    }
    return true;
  }, [isAdmin, showToast]);

  const confirmOrderToKitchen = useCallback(
    async (order: OrderRecord) => {
      if (!requireAdminGuard()) return;
      const updatedItems = order.items.map((item) => ({
        ...item,
        stationStatus:
          item.stationStatus === 'done'
            ? ('done' as const)
            : item.held
              ? ('queued' as const)
              : ('cooking' as const),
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
    [requireAdminGuard, fsOrderIds, showToast]
  );

  // Course Firing: Release held Course 2 / Mains straight to cooking
  const fireHeldCourses = useCallback(
    async (order: OrderRecord) => {
      if (!requireAdminGuard()) return;
      const updatedItems: OrderItemLine[] = order.items.map((item) =>
        item.held
          ? {
              ...item,
              held: false,
              stationStatus: item.stationStatus === 'done' ? 'done' : 'cooking',
            }
          : item
      );

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            courseHold: false,
            status: order.status === 'ready' || order.status === 'served' ? 'preparing' : order.status,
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
              ? {
                  ...o,
                  courseHold: false,
                  status: o.status === 'ready' || o.status === 'served' ? 'preparing' : o.status,
                  items: updatedItems,
                  updatedAtMs: Date.now(),
                }
              : o
          )
        );
      }
      showToast(`Fired Course 2 / Mains for ${order.orderNumber} (${order.tableNumber})`);
    },
    [requireAdminGuard, fsOrderIds, showToast]
  );

  const toggleKdsItemStatus = useCallback(
    async (order: OrderRecord, lineId: string) => {
      if (!requireAdminGuard()) return;
      const nextStatusMap: Record<StationItemStatus, StationItemStatus> = {
        queued: 'cooking',
        cooking: 'done',
        done: 'cooking',
      };

      const updatedItems: OrderItemLine[] = order.items.map((item) =>
        item.lineId === lineId
          ? { ...item, held: false, stationStatus: nextStatusMap[item.stationStatus] }
          : item
      );

      const allDone = updatedItems.every((i) => i.stationStatus === 'done');
      const nextOrderStatus: OrderStatus = allDone ? 'ready' : 'preparing';
      const bumpedAtMs = allDone ? Date.now() : 0;

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: nextOrderStatus,
            bumpedAtMs,
            courseHold: updatedItems.some((i) => i.held),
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
              ? {
                  ...o,
                  status: nextOrderStatus,
                  bumpedAtMs,
                  courseHold: updatedItems.some((i) => i.held),
                  items: updatedItems,
                  updatedAtMs: Date.now(),
                }
              : o
          )
        );
      }

      if (allDone) {
        showToast(`${order.orderNumber} (${order.tableNumber}) ready at kitchen pass`);
      }
    },
    [requireAdminGuard, fsOrderIds, showToast]
  );

  const completeKdsStationTicket = useCallback(
    async (order: OrderRecord, station: 'grill' | 'fry' | 'bar') => {
      if (!requireAdminGuard()) return;
      const updatedItems: OrderItemLine[] = order.items.map((item) =>
        item.station === station && !item.held ? { ...item, stationStatus: 'done' } : item
      );
      const allDone = updatedItems.every((i) => i.stationStatus === 'done');
      const nextOrderStatus: OrderStatus = allDone ? 'ready' : 'preparing';
      const bumpedAtMs = allDone ? Date.now() : order.bumpedAtMs;

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: nextOrderStatus,
            bumpedAtMs,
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
              ? {
                  ...o,
                  status: nextOrderStatus,
                  bumpedAtMs,
                  items: updatedItems,
                  updatedAtMs: Date.now(),
                }
              : o
          )
        );
      }
      showToast(
        allDone
          ? `${order.orderNumber} (${order.tableNumber}) bumped — Ready to serve`
          : `${station.toUpperCase()} items bumped for ${order.orderNumber}`
      );
    },
    [requireAdminGuard, fsOrderIds, showToast]
  );

  const toggleOrderRush = useCallback(
    async (order: OrderRecord) => {
      if (!requireAdminGuard()) return;
      const nextRush = !order.isRush;

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            isRush: nextRush,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
        }
      } else {
        setLocalSampleOrders((prev) =>
          prev.map((o) =>
            o.id === order.id ? { ...o, isRush: nextRush, updatedAtMs: Date.now() } : o
          )
        );
      }
      showToast(
        nextRush
          ? `${order.orderNumber} flagged RUSH priority`
          : `${order.orderNumber} rush flag cleared`
      );
    },
    [requireAdminGuard, fsOrderIds, showToast]
  );

  const recallBumpedOrder = useCallback(
    async (order: OrderRecord) => {
      if (!requireAdminGuard()) return;
      const reopenedItems = order.items.map((item) => ({
        ...item,
        stationStatus: 'cooking' as const,
      }));

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: 'preparing',
            bumpedAtMs: 0,
            items: reopenedItems,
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
                  status: 'preparing',
                  bumpedAtMs: 0,
                  items: reopenedItems,
                  updatedAtMs: Date.now(),
                }
              : o
          )
        );
      }
      showToast(`Recalled ${order.orderNumber} (${order.tableNumber}) back to active KDS`);
    },
    [requireAdminGuard, fsOrderIds, showToast]
  );

  const updateOrderEta = useCallback(
    async (order: OrderRecord, deltaMinutes: number) => {
      if (!requireAdminGuard()) return;
      const nextEta = Math.min(90, Math.max(4, order.estimatedMinutes + deltaMinutes));

      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            estimatedMinutes: nextEta,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
        }
      } else {
        setLocalSampleOrders((prev) =>
          prev.map((o) =>
            o.id === order.id ? { ...o, estimatedMinutes: nextEta, updatedAtMs: Date.now() } : o
          )
        );
      }
      showToast(`Updated ETA for ${order.orderNumber} to ${nextEta} min`);
    },
    [requireAdminGuard, fsOrderIds, showToast]
  );

  const markOrderServed = useCallback(
    async (order: OrderRecord) => {
      if (!requireAdminGuard()) return;
      if (fsOrderIds.has(order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            status: 'served',
            courseHold: false,
            bumpedAtMs: order.bumpedAtMs || Date.now(),
            items: order.items.map((i) => ({ ...i, held: false, stationStatus: 'done' })),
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
                  courseHold: false,
                  bumpedAtMs: o.bumpedAtMs || Date.now(),
                  items: o.items.map((i) => ({ ...i, held: false, stationStatus: 'done' })),
                  updatedAtMs: Date.now(),
                }
              : o
          )
        );
      }
      showToast(`${order.orderNumber} marked served at ${order.tableNumber}`);
    },
    [requireAdminGuard, fsOrderIds, showToast]
  );

  const updateWaiterCallStatus = useCallback(
    async (call: WaiterCallRecord, nextStatus: 'acknowledged' | 'resolved') => {
      if (!requireAdminGuard()) return;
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
    [requireAdminGuard, fsCallIds, upsertTableState, showToast]
  );

  // Auth actions
  const signInAdmin = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google');
    } catch (err) {
      console.error('Admin sign-in failed:', err);
      showToast('Sign-in cancelled or blocked by browser popup settings');
    }
  }, [showToast]);

  const signOutAdmin = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out of Admin Portal');
  }, [showToast]);

  // CMS Settings save
  const saveRestaurantSettings = useCallback(
    async (next: Omit<RestaurantConfig, 'id'>) => {
      if (!requireAdminGuard()) return;
      try {
        await setDoc(doc(db, 'restaurants', 'spice-garden'), {
          ...next,
          updatedAt: serverTimestamp(),
        });
        showToast('Storefront CMS & kitchen settings published live');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'restaurants/spice-garden');
      }
    },
    [requireAdminGuard, showToast]
  );

  // Full Menu CRUD (with modifiers, stockCount, translations, custom photo)
  const saveMenuItem = useCallback(
    async (item: MenuItemRecord) => {
      if (!requireAdminGuard()) return;
      const itemId =
        item.id ||
        `${item.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 32)}-${Date.now().toString(36).slice(-4)}`;

      try {
        if (fsMenuItems.length === 0) {
          await Promise.all(
            INITIAL_MENU_ITEMS.filter((base) => base.id !== itemId).map((base) =>
              setDoc(doc(db, 'menuItems', base.id), sanitizeMenuItemDoc(base))
            )
          );
        }

        await setDoc(doc(db, 'menuItems', itemId), sanitizeMenuItemDoc(item));
        showToast(`Saved "${item.name}" to live QR menu`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `menuItems/${itemId}`);
      }
    },
    [requireAdminGuard, fsMenuItems.length, showToast]
  );

  const deleteMenuItem = useCallback(
    async (item: MenuItemRecord) => {
      if (!requireAdminGuard()) return;
      try {
        if (fsMenuItems.length === 0) {
          await Promise.all(
            INITIAL_MENU_ITEMS.filter((base) => base.id !== item.id).map((base) =>
              setDoc(doc(db, 'menuItems', base.id), sanitizeMenuItemDoc(base))
            )
          );
        } else {
          await deleteDoc(doc(db, 'menuItems', item.id));
        }
        showToast(`Removed "${item.name}" from menu`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `menuItems/${item.id}`);
      }
    },
    [requireAdminGuard, fsMenuItems.length, showToast]
  );

  const toggleMenuItemAvailability = useCallback(
    async (item: MenuItemRecord) => {
      const nextAvail = !item.available;
      const nextStock =
        nextAvail && item.stockCount === 0 ? 10 : item.stockCount;
      await saveMenuItem({ ...item, available: nextAvail, stockCount: nextStock });
    },
    [saveMenuItem]
  );

  // Full Table CRUD + Visual Floor Plan Layout & Waiter Assignment
  const saveTableRecord = useCallback(
    async (input: {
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
    }) => {
      if (!requireAdminGuard()) return;
      const cleanNum = input.tableNumber.trim().toUpperCase();
      if (!/^T[0-9]{1,3}$/.test(cleanNum)) {
        showToast('Table number must look like T01, T09, or T12');
        return;
      }
      const tableId = input.id || cleanNum;
      const existing = tables.find((t) => t.id === tableId);
      const qrToken =
        input.qrToken ||
        existing?.qrToken ||
        `sg-${cleanNum.toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`;

      const nextDoc = {
        tableNumber: cleanNum,
        label: input.label.trim().slice(0, 24) || `Table ${cleanNum.replace('T', '')}`,
        seats: Math.min(24, Math.max(1, Number(input.seats) || 4)),
        qrToken,
        status: input.status ?? existing?.status ?? 'free',
        loyaltyPoints: Math.max(0, Number(input.loyaltyPoints ?? existing?.loyaltyPoints ?? 0)),
        zone: input.zone ?? existing?.zone ?? 'Main Hall',
        assignedWaiter: (input.assignedWaiter ?? existing?.assignedWaiter ?? 'Aarav').slice(0, 40),
        posX: Math.min(95, Math.max(5, Math.round(input.posX ?? existing?.posX ?? 50))),
        posY: Math.min(92, Math.max(8, Math.round(input.posY ?? existing?.posY ?? 50))),
        shape: input.shape ?? existing?.shape ?? 'square',
        updatedAt: serverTimestamp(),
      };

      try {
        if (fsTables.length === 0) {
          await Promise.all(
            INITIAL_TABLES.filter((t) => t.id !== tableId).map((t) =>
              setDoc(doc(db, 'tables', t.id), {
                tableNumber: t.tableNumber,
                label: t.label,
                seats: t.seats,
                qrToken: t.qrToken,
                status: t.status,
                loyaltyPoints: t.loyaltyPoints,
                zone: t.zone,
                assignedWaiter: t.assignedWaiter,
                posX: t.posX,
                posY: t.posY,
                shape: t.shape,
                updatedAt: serverTimestamp(),
              })
            )
          );
        }

        await setDoc(doc(db, 'tables', tableId), nextDoc);
        setLocalTableOverrides((prev) => {
          const copy = { ...prev };
          delete copy[tableId];
          return copy;
        });
        showToast(`Saved ${cleanNum} (${nextDoc.zone} · ${nextDoc.assignedWaiter})`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tables/${tableId}`);
      }
    },
    [requireAdminGuard, tables, fsTables.length, showToast]
  );

  const deleteTableRecord = useCallback(
    async (table: TableRecord) => {
      if (!requireAdminGuard()) return;
      try {
        if (fsTables.length === 0) {
          await Promise.all(
            INITIAL_TABLES.filter((t) => t.id !== table.id).map((t) =>
              setDoc(doc(db, 'tables', t.id), {
                tableNumber: t.tableNumber,
                label: t.label,
                seats: t.seats,
                qrToken: t.qrToken,
                status: t.status,
                loyaltyPoints: t.loyaltyPoints,
                zone: t.zone,
                assignedWaiter: t.assignedWaiter,
                posX: t.posX,
                posY: t.posY,
                shape: t.shape,
                updatedAt: serverTimestamp(),
              })
            )
          );
        } else {
          await deleteDoc(doc(db, 'tables', table.id));
        }
        showToast(`Deleted ${table.label}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tables/${table.id}`);
      }
    },
    [requireAdminGuard, fsTables.length, showToast]
  );

  // Promo Codes & Happy Hour CRUD
  const savePromoCode = useCallback(
    async (input: Omit<PromoCodeRecord, 'id' | 'updatedAtMs'> & { id?: string }) => {
      if (!requireAdminGuard()) return;
      const cleanCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (cleanCode.length < 3) {
        showToast('Promo code must be at least 3 letters/numbers');
        return;
      }
      const promoId = input.id || `promo-${cleanCode.toLowerCase()}`;
      const payload = {
        code: cleanCode.slice(0, 24),
        label: input.label.trim().slice(0, 80) || `${cleanCode} Discount`,
        type: input.type === 'flat' ? ('flat' as const) : ('percent' as const),
        value: Math.min(50000, Math.max(1, Number(input.value) || 10)),
        minOrder: Math.min(100000, Math.max(0, Number(input.minOrder) || 0)),
        happyHourStart: Math.min(23, Math.max(-1, Number(input.happyHourStart ?? -1))),
        happyHourEnd: Math.min(23, Math.max(-1, Number(input.happyHourEnd ?? -1))),
        active: Boolean(input.active),
        updatedAt: serverTimestamp(),
      };

      try {
        if (fsPromos.length === 0) {
          await Promise.all(
            INITIAL_PROMO_CODES.filter((p) => p.id !== promoId).map((p) =>
              setDoc(doc(db, 'promoCodes', p.id), {
                code: p.code,
                label: p.label,
                type: p.type,
                value: p.value,
                minOrder: p.minOrder,
                happyHourStart: p.happyHourStart,
                happyHourEnd: p.happyHourEnd,
                active: p.active,
                updatedAt: serverTimestamp(),
              })
            )
          );
        }
        await setDoc(doc(db, 'promoCodes', promoId), payload);
        showToast(`Saved promo code ${cleanCode}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `promoCodes/${promoId}`);
      }
    },
    [requireAdminGuard, fsPromos.length, showToast]
  );

  const deletePromoCode = useCallback(
    async (promo: PromoCodeRecord) => {
      if (!requireAdminGuard()) return;
      try {
        if (fsPromos.length === 0) {
          setLocalSamplePromos((prev) => prev.filter((p) => p.id !== promo.id));
        } else {
          await deleteDoc(doc(db, 'promoCodes', promo.id));
        }
        showToast(`Deleted promo ${promo.code}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `promoCodes/${promo.id}`);
      }
    },
    [requireAdminGuard, fsPromos.length, showToast]
  );

  // Waitlist Admin Status Controls
  const updateWaitlistStatus = useCallback(
    async (entry: WaitlistEntryRecord, nextStatus: WaitlistStatus) => {
      if (!requireAdminGuard()) return;
      if (fsWaitlistIds.has(entry.id)) {
        try {
          await updateDoc(doc(db, 'waitlist', entry.id), {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `waitlist/${entry.id}`);
        }
      } else {
        setLocalSampleWaitlist((prev) =>
          prev.map((w) =>
            w.id === entry.id ? { ...w, status: nextStatus, updatedAtMs: Date.now() } : w
          )
        );
      }
      showToast(`${entry.guestName} marked ${nextStatus}`);
    },
    [requireAdminGuard, fsWaitlistIds, showToast]
  );

  const removeWaitlistEntry = useCallback(
    async (entry: WaitlistEntryRecord) => {
      if (!requireAdminGuard()) return;
      if (fsWaitlistIds.has(entry.id)) {
        try {
          await deleteDoc(doc(db, 'waitlist', entry.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `waitlist/${entry.id}`);
        }
      } else {
        setLocalSampleWaitlist((prev) => prev.filter((w) => w.id !== entry.id));
      }
      showToast(`Removed ${entry.guestName} from waitlist`);
    },
    [requireAdminGuard, fsWaitlistIds, showToast]
  );

  // Admin Team Roster CRUD
  const addAdminUser = useCallback(
    async (params: { email: string; name: string; role: AdminRole }) => {
      if (!requireAdminGuard()) return;
      const email = params.email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        showToast('Enter a valid Google account email');
        return;
      }
      const emailKey = normalizeEmailKey(email);
      try {
        await setDoc(doc(db, 'admins', emailKey), {
          email,
          name: params.name.trim().slice(0, 80) || email.split('@')[0],
          role: params.role,
          createdAt: serverTimestamp(),
        });
        showToast(`Granted ${params.role} access to ${email}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `admins/${emailKey}`);
      }
    },
    [requireAdminGuard, showToast]
  );

  const removeAdminUser = useCallback(
    async (adminRec: AdminUserRecord) => {
      if (!requireAdminGuard()) return;
      if (adminRec.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
        showToast('Primary owner account cannot be removed');
        return;
      }
      try {
        await deleteDoc(doc(db, 'admins', adminRec.id));
        showToast(`Revoked admin access for ${adminRec.email}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `admins/${adminRec.id}`);
      }
    },
    [requireAdminGuard, showToast]
  );

  // Sync full initial demo catalog, tables & promos to Firestore
  const seedFirestoreCatalog = useCallback(async () => {
    if (!requireAdminGuard()) return;
    setIsSyncing(true);
    try {
      await setDoc(doc(db, 'restaurants', 'spice-garden'), {
        name: DEFAULT_RESTAURANT.name,
        tagline: DEFAULT_RESTAURANT.tagline,
        heroTitle: DEFAULT_RESTAURANT.heroTitle,
        accentColor: DEFAULT_RESTAURANT.accentColor,
        wifiSsid: DEFAULT_RESTAURANT.wifiSsid,
        wifiPassword: DEFAULT_RESTAURANT.wifiPassword,
        currency: DEFAULT_RESTAURANT.currency,
        currencySymbol: DEFAULT_RESTAURANT.currencySymbol,
        taxRate: DEFAULT_RESTAURANT.taxRate,
        loyaltyGoal: DEFAULT_RESTAURANT.loyaltyGoal,
        loyaltyRewardText: DEFAULT_RESTAURANT.loyaltyRewardText,
        autoConfirmOrders: DEFAULT_RESTAURANT.autoConfirmOrders,
        estimatedPrepMinutes: DEFAULT_RESTAURANT.estimatedPrepMinutes,
        updatedAt: serverTimestamp(),
      });

      await Promise.all([
        ...INITIAL_TABLES.map((t) =>
          setDoc(doc(db, 'tables', t.id), {
            tableNumber: t.tableNumber,
            label: t.label,
            seats: t.seats,
            qrToken: t.qrToken,
            status: t.status,
            loyaltyPoints: t.loyaltyPoints,
            zone: t.zone,
            assignedWaiter: t.assignedWaiter,
            posX: t.posX,
            posY: t.posY,
            shape: t.shape,
            updatedAt: serverTimestamp(),
          })
        ),
        ...INITIAL_MENU_ITEMS.map((m) =>
          setDoc(doc(db, 'menuItems', m.id), sanitizeMenuItemDoc(m))
        ),
        ...INITIAL_PROMO_CODES.map((p) =>
          setDoc(doc(db, 'promoCodes', p.id), {
            code: p.code,
            label: p.label,
            type: p.type,
            value: p.value,
            minOrder: p.minOrder,
            happyHourStart: p.happyHourStart,
            happyHourEnd: p.happyHourEnd,
            active: p.active,
            updatedAt: serverTimestamp(),
          })
        ),
      ]);

      showToast('Synced full menu, tables, floor plan, and promo codes to Firestore');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed');
    } finally {
      setIsSyncing(false);
    }
  }, [requireAdminGuard, showToast]);

  // Express server-verified CSV download (orders / payments / reviews / zreport)
  const downloadCsvReport = useCallback(
    async (
      reportType: 'orders' | 'payments' | 'reviews' | 'zreport',
      customZRows?: { metric: string; value: string; notes: string }[]
    ) => {
      if (!requireAdminGuard() || !user) return;
      try {
        const token = await user.getIdToken();
        const rows =
          reportType === 'zreport'
            ? customZRows ?? []
            : reportType === 'orders'
              ? orders.map((o) => ({
                  orderNumber: o.orderNumber,
                  tableNumber: o.tableNumber,
                  status: o.status,
                  isRush: o.isRush,
                  itemsCount: o.items.reduce((s, i) => s + i.quantity, 0),
                  subtotal: o.subtotal,
                  discountAmount: o.discountAmount,
                  tipAmount: o.tipAmount,
                  totalAmount: o.totalAmount,
                  paymentMethod: o.paymentMethod,
                  createdAt: new Date(o.createdAtMs).toISOString(),
                }))
              : reportType === 'payments'
                ? payments.map((p) => ({
                    id: p.id,
                    orderId: p.orderId,
                    tableNumber: p.tableNumber,
                    splitCount: p.splitCount,
                    subtotal: p.subtotal,
                    tipAmount: p.tipAmount,
                    amount: p.amount,
                    method: p.method,
                    createdAt: new Date(p.createdAtMs).toISOString(),
                  }))
                : reviews.map((r) => ({
                    id: r.id,
                    orderId: r.orderId,
                    tableNumber: r.tableNumber,
                    rating: r.rating,
                    comment: r.comment,
                    createdAt: new Date(r.createdAtMs).toISOString(),
                  }));

        const res = await fetch('/api/admin/reports/csv', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reportType, rows }),
        });

        if (!res.ok) {
          showToast('Could not generate CSV report');
          return;
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `spice-garden-${reportType}-report.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast(`Downloaded ${reportType} CSV report`);
      } catch (err) {
        console.error('CSV export error:', err);
        showToast('Failed to export CSV report');
      }
    },
    [requireAdminGuard, user, orders, payments, reviews, showToast]
  );

  return {
    user,
    authReady,
    isAdmin,
    serverAdminVerified,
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
    receipts: fsReceipts,
    admins: fsAdmins,
    promoCodes,
    waitlist,
    upsertTableState,
    submitGuestOrder,
    confirmOrderToKitchen,
    fireHeldCourses,
    toggleKdsItemStatus,
    completeKdsStationTicket,
    toggleOrderRush,
    recallBumpedOrder,
    updateOrderEta,
    markOrderServed,
    triggerCallWaiter,
    updateWaiterCallStatus,
    completeSplitPayment,
    sendEmailReceipt,
    submitReview,
    joinWaitlist,
    updateWaitlistStatus,
    removeWaitlistEntry,
    signInAdmin,
    signOutAdmin,
    saveRestaurantSettings,
    saveMenuItem,
    deleteMenuItem,
    toggleMenuItemAvailability,
    saveTableRecord,
    deleteTableRecord,
    savePromoCode,
    deletePromoCode,
    addAdminUser,
    removeAdminUser,
    seedFirestoreCatalog,
    downloadCsvReport,
  };
}
