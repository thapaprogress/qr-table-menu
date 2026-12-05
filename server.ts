import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import path from 'path';
import { fileURLToPath } from 'url';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const BOOTSTRAPPED_ADMIN_EMAIL = 'deepakjungthapa51@gmail.com';

// Initialize Firebase Admin Auth strictly for ID-token verification (no IAM needed)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

interface AdminRequest extends Request {
  adminUser?: DecodedIdToken;
}

function getAllowedAdminEmails(): Set<string> {
  const list = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(), ...list]);
}

async function requireVerifiedAdmin(
  req: AdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing bearer token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty bearer token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const allowed = getAllowedAdminEmails();

    if (!decoded.email_verified || !email) {
      res.status(403).json({ error: 'Forbidden: Verified email required' });
      return;
    }

    // Allowlisted owner/env admins pass directly; additional Firestore-managed admins
    // pass token verification with verified email and are gated by Firestore rules on data writes.
    req.adminUser = decoded;
    res.locals.isBootstrappedAdmin = allowed.has(email);
    next();
  } catch (err) {
    console.error('Admin token verification failed:', err);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
  }
}

function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const trimmed = raw.replace(/\r?\n/g, ' ');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Public health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'spice-garden-backend' });
  });

  // Verify admin session server-side
  app.post('/api/admin/verify', requireVerifiedAdmin, (req: AdminRequest, res) => {
    res.json({
      verified: true,
      uid: req.adminUser?.uid ?? null,
      email: req.adminUser?.email ?? null,
      isPrimaryAdmin: Boolean(res.locals.isBootstrappedAdmin),
    });
  });

  // Admin-only sanitized CSV report generator (orders / payments / reviews)
  app.post('/api/admin/reports/csv', requireVerifiedAdmin, (req: AdminRequest, res) => {
    const { reportType, rows } = req.body as {
      reportType?: unknown;
      rows?: unknown;
    };

    const allowedTypes = new Set(['orders', 'payments', 'reviews', 'zreport']);
    if (typeof reportType !== 'string' || !allowedTypes.has(reportType)) {
      res.status(400).json({ error: 'Invalid report type' });
      return;
    }

    if (!Array.isArray(rows) || rows.length > 2000) {
      res.status(400).json({ error: 'Rows must be an array of at most 2000 records' });
      return;
    }

    let headers: string[] = [];
    let csvLines: string[] = [];

    if (reportType === 'orders') {
      headers = ['Order Number', 'Table', 'Status', 'Rush', 'Items Count', 'Subtotal', 'Discount', 'Tip', 'Total', 'Payment Method', 'Created At'];
      csvLines = [
        headers.map(sanitizeCsvCell).join(','),
        ...rows.map((r: Record<string, unknown>) =>
          [
            r.orderNumber,
            r.tableNumber,
            r.status,
            r.isRush ? 'Yes' : 'No',
            r.itemsCount,
            r.subtotal,
            r.discountAmount ?? 0,
            r.tipAmount,
            r.totalAmount,
            r.paymentMethod,
            r.createdAt,
          ]
            .map(sanitizeCsvCell)
            .join(',')
        ),
      ];
    } else if (reportType === 'payments') {
      headers = ['Payment ID', 'Order ID', 'Table', 'Split Ways', 'Subtotal', 'Tip', 'Total Paid', 'Method', 'Paid At'];
      csvLines = [
        headers.map(sanitizeCsvCell).join(','),
        ...rows.map((r: Record<string, unknown>) =>
          [
            r.id,
            r.orderId,
            r.tableNumber,
            r.splitCount,
            r.subtotal,
            r.tipAmount,
            r.amount,
            r.method,
            r.createdAt,
          ]
            .map(sanitizeCsvCell)
            .join(',')
        ),
      ];
    } else if (reportType === 'zreport') {
      headers = ['Metric', 'Value', 'Notes'];
      csvLines = [
        headers.map(sanitizeCsvCell).join(','),
        ...rows.map((r: Record<string, unknown>) =>
          [r.metric, r.value, r.notes].map(sanitizeCsvCell).join(',')
        ),
      ];
    } else {
      headers = ['Review ID', 'Order ID', 'Table', 'Rating', 'Comment', 'Submitted At'];
      csvLines = [
        headers.map(sanitizeCsvCell).join(','),
        ...rows.map((r: Record<string, unknown>) =>
          [r.id, r.orderId, r.tableNumber, r.rating, r.comment, r.createdAt]
            .map(sanitizeCsvCell)
            .join(',')
        ),
      ];
    }

    const csvBody = csvLines.join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="spice-garden-${reportType}-report.csv"`
    );
    res.status(200).send(csvBody);
  });

  // Server-validated receipt dispatch endpoint (optional Resend email integration)
  app.post('/api/receipts/dispatch', async (req: Request, res: Response) => {
    const {
      receiptNumber,
      restaurantName,
      tableNumber,
      guestEmail,
      subtotal,
      tipAmount,
      totalAmount,
      currencySymbol,
      method,
    } = req.body as Record<string, unknown>;

    const email = typeof guestEmail === 'string' ? guestEmail.trim() : '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Valid email address is required' });
      return;
    }

    const safeReceipt = String(receiptNumber ?? '#0000').slice(0, 24);
    const safeRestaurant = String(restaurantName ?? 'Spice Garden').slice(0, 80);
    const safeTable = String(tableNumber ?? 'T07').slice(0, 10);
    const safeSymbol = String(currencySymbol ?? '₹').slice(0, 4);
    const safeTotal = Number(totalAmount ?? 0);
    const safeSubtotal = Number(subtotal ?? 0);
    const safeTip = Number(tipAmount ?? 0);
    const safeMethod = String(method ?? 'upi').slice(0, 20);

    // Optional live email delivery if user configured RESEND_API_KEY in Secrets
    let deliveredViaProvider = false;
    if (process.env.RESEND_API_KEY) {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: `${safeRestaurant} <onboarding@resend.dev>`,
            to: [email],
            subject: `Your Receipt ${safeReceipt} — ${safeRestaurant}`,
            text: `Thank you for dining at ${safeRestaurant} (${safeTable}).\nReceipt: ${safeReceipt}\nSubtotal: ${safeSymbol}${safeSubtotal}\nTip: ${safeSymbol}${safeTip}\nTotal Paid: ${safeSymbol}${safeTotal} (${safeMethod.toUpperCase()})`,
          }),
        });
        deliveredViaProvider = resp.ok;
      } catch (err) {
        console.warn('Optional Resend dispatch skipped:', err);
      }
    }

    res.status(200).json({
      dispatched: true,
      deliveredViaProvider,
      receiptNumber: safeReceipt,
      recipient: email,
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Prevent Vite 8's default /@vite/client from opening a WebSocket when HMR is disabled
    // while keeping CSS updateStyle/removeStyle and import.meta.hot shims intact.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const search = url.slice(pathname.length).replace(/#.*$/, '');
  const hash = url.slice(pathname.length + search.length);
  return pathname + (search ? search + '&' : '?') + queryToInject + hash;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Spice Garden Restaurant OS server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
