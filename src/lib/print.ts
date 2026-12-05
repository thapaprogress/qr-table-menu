import type {
  KitchenStation,
  OrderItemLine,
  OrderRecord,
  RestaurantConfig,
} from '../types';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function printHtmlDocument(html: string): void {
  if (typeof document === 'undefined') return;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1500);
    }
  }, 250);
}

export function printThermalKot(
  restaurant: RestaurantConfig,
  order: OrderRecord,
  station?: KitchenStation
): void {
  const lines = station
    ? order.items.filter((i) => i.station === station)
    : order.items;

  const rowsHtml = lines
    .map(
      (item) => `
      <div class="row">
        <div class="qty">${item.quantity}x</div>
        <div class="item">
          <div class="name">${escapeHtml(item.name)} (${escapeHtml(item.size)})${
            item.held ? ' [HOLD C2]' : ''
          }</div>
          ${
            item.modifiers && item.modifiers.length > 0
              ? `<div class="mod">+ ${escapeHtml(item.modifiers.join(', '))}</div>`
              : ''
          }
          ${item.note ? `<div class="note">NOTE: ${escapeHtml(item.note)}</div>` : ''}
        </div>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>KOT ${escapeHtml(order.orderNumber)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: 'Courier New', monospace; width: 72mm; margin: 0 auto; color: #000; font-size: 12px; }
  .center { text-align: center; }
  .title { font-size: 15px; font-weight: 700; letter-spacing: 0.5px; }
  .rush { background: #000; color: #fff; text-align: center; font-weight: 700; padding: 3px; margin: 6px 0; }
  .divider { border-top: 1px dashed #000; margin: 7px 0; }
  .meta { display: flex; justify-content: space-between; font-size: 11px; margin: 2px 0; }
  .row { display: flex; gap: 6px; margin: 6px 0; align-items: flex-start; }
  .qty { font-weight: 700; width: 28px; flex-shrink: 0; font-size: 13px; }
  .name { font-weight: 700; font-size: 13px; }
  .mod, .note { font-size: 11px; margin-top: 2px; }
  .box { border: 1px solid #000; padding: 5px; margin-top: 6px; font-size: 11px; }
</style>
</head>
<body>
  <div class="center title">${escapeHtml(restaurant.name.toUpperCase())}</div>
  <div class="center">KITCHEN ORDER TICKET${station ? ` · ${station.toUpperCase()}` : ''}</div>
  ${order.isRush ? '<div class="rush">*** RUSH PRIORITY ***</div>' : ''}
  <div class="divider"></div>
  <div class="meta"><span>ORDER: <strong>${escapeHtml(order.orderNumber)}</strong></span><span>TABLE: <strong>${escapeHtml(order.tableNumber)}</strong></span></div>
  <div class="meta"><span>TIME: ${new Date(order.createdAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><span>ETA: ${order.estimatedMinutes}m</span></div>
  <div class="divider"></div>
  ${rowsHtml}
  ${order.notes ? `<div class="box"><strong>KITCHEN NOTE:</strong> ${escapeHtml(order.notes)}</div>` : ''}
  <div class="divider"></div>
  <div class="center" style="font-size:10px;">Printed ${new Date().toLocaleTimeString()}</div>
</body>
</html>`;

  printHtmlDocument(html);
}

export function printThermalReceipt(params: {
  restaurant: RestaurantConfig;
  tableLabel: string;
  receiptNumber: string;
  items: OrderItemLine[];
  subtotal: number;
  discountAmount: number;
  promoCode?: string;
  tipAmount: number;
  totalAmount: number;
  method: string;
}): void {
  const { restaurant } = params;
  const taxIncluded = Math.round((params.subtotal * restaurant.taxRate) / (100 + restaurant.taxRate));

  const linesHtml = params.items
    .map(
      (item) => `
      <div class="line">
        <span>${item.quantity}x ${escapeHtml(item.name)} (${escapeHtml(item.size)})</span>
        <span>${escapeHtml(restaurant.currencySymbol)}${(item.unitPrice * item.quantity).toLocaleString('en-IN')}</span>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt ${escapeHtml(params.receiptNumber)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: 'Courier New', monospace; width: 72mm; margin: 0 auto; color: #000; font-size: 12px; }
  .center { text-align: center; }
  .title { font-size: 16px; font-weight: 700; }
  .divider { border-top: 1px dashed #000; margin: 7px 0; }
  .line { display: flex; justify-content: space-between; gap: 8px; margin: 4px 0; font-size: 11px; }
  .total { display: flex; justify-content: space-between; font-size: 15px; font-weight: 700; margin-top: 6px; }
</style>
</head>
<body>
  <div class="center title">${escapeHtml(restaurant.name)}</div>
  <div class="center" style="font-size:11px;">${escapeHtml(params.tableLabel)} · ${escapeHtml(params.receiptNumber)}</div>
  <div class="center" style="font-size:10px;">${new Date().toLocaleString()}</div>
  <div class="divider"></div>
  ${linesHtml}
  <div class="divider"></div>
  <div class="line"><span>Subtotal</span><span>${escapeHtml(restaurant.currencySymbol)}${params.subtotal.toLocaleString('en-IN')}</span></div>
  ${
    params.discountAmount > 0
      ? `<div class="line"><span>Promo ${escapeHtml(params.promoCode || '')}</span><span>-${escapeHtml(restaurant.currencySymbol)}${params.discountAmount.toLocaleString('en-IN')}</span></div>`
      : ''
  }
  <div class="line"><span>Tip</span><span>+${escapeHtml(restaurant.currencySymbol)}${params.tipAmount.toLocaleString('en-IN')}</span></div>
  <div class="line"><span>Incl. GST/Tax (${restaurant.taxRate}%)</span><span>${escapeHtml(restaurant.currencySymbol)}${taxIncluded.toLocaleString('en-IN')}</span></div>
  <div class="divider"></div>
  <div class="total"><span>TOTAL PAID</span><span>${escapeHtml(restaurant.currencySymbol)}${params.totalAmount.toLocaleString('en-IN')}</span></div>
  <div class="line" style="margin-top:6px;"><span>Method</span><span>${escapeHtml(params.method.toUpperCase())}</span></div>
  <div class="divider"></div>
  <div class="center" style="font-size:11px;">Thank you for dining with us!</div>
  <div class="center" style="font-size:10px;">Wi-Fi: ${escapeHtml(restaurant.wifiSsid)}</div>
</body>
</html>`;

  printHtmlDocument(html);
}

export function printQrTentCards(
  restaurant: RestaurantConfig,
  cards: { tableNumber: string; label: string; seats: number; zone: string; svgMarkup: string }[]
): void {
  const cardsHtml = cards
    .map(
      (c) => `
      <div class="card">
        <div class="brand">${escapeHtml(restaurant.name)}</div>
        <div class="table">${escapeHtml(c.label)}</div>
        <div class="meta">${escapeHtml(c.zone)} · ${c.seats} Seats</div>
        <div class="qr">${c.svgMarkup}</div>
        <div class="cta">Scan to Order · Track · Split &amp; Pay</div>
        <div class="wifi">Free Wi-Fi: ${escapeHtml(restaurant.wifiSsid)} · Pass: ${escapeHtml(restaurant.wifiPassword)}</div>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(restaurant.name)} — QR Tent Cards</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #171514; margin: 0; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12mm; }
  .card {
    border: 1.5px solid #D6D3D1;
    border-radius: 16px;
    padding: 18px 16px;
    text-align: center;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .brand { font-size: 13px; font-weight: 700; color: ${escapeHtml(restaurant.accentColor)}; letter-spacing: 0.4px; text-transform: uppercase; }
  .table { font-size: 26px; font-weight: 800; margin-top: 4px; }
  .meta { font-size: 11px; color: #78716C; margin-bottom: 12px; }
  .qr { display: inline-block; padding: 10px; border: 1px solid #E6E1DA; border-radius: 12px; background: #fff; }
  .cta { font-size: 12px; font-weight: 600; margin-top: 12px; }
  .wifi { font-size: 10px; color: #67625D; margin-top: 4px; font-family: monospace; }
</style>
</head>
<body>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

  printHtmlDocument(html);
}

export function printZReport(params: {
  restaurant: RestaurantConfig;
  shiftDate: string;
  grossSales: number;
  discounts: number;
  netSales: number;
  taxCollected: number;
  totalTips: number;
  totalCollected: number;
  ordersCount: number;
  avgPrepMinutes: number;
  byMethod: { label: string; amount: number; count: number }[];
  byStation: { station: string; revenue: number }[];
}): void {
  const { restaurant } = params;
  const sym = escapeHtml(restaurant.currencySymbol);
  const methodRows = params.byMethod
    .map(
      (m) =>
        `<tr><td>${escapeHtml(m.label)}</td><td style="text-align:right">${m.count}</td><td style="text-align:right">${sym}${m.amount.toLocaleString('en-IN')}</td></tr>`
    )
    .join('');

  const stationRows = params.byStation
    .map(
      (s) =>
        `<tr><td>${escapeHtml(s.station)}</td><td style="text-align:right">${sym}${s.revenue.toLocaleString('en-IN')}</td></tr>`
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Z-Report — ${escapeHtml(restaurant.name)}</title>
<style>
  @page { size: A4 portrait; margin: 16mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #171514; max-width: 680px; margin: 0 auto; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .sub { color: #67625D; font-size: 13px; margin-bottom: 20px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
  .kpi { border: 1px solid #E6E1DA; border-radius: 10px; padding: 12px; }
  .kpi-label { font-size: 11px; color: #78716C; text-transform: uppercase; }
  .kpi-val { font-size: 20px; font-weight: 700; font-family: monospace; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0 22px; font-size: 13px; }
  th, td { border-bottom: 1px solid #E6E1DA; padding: 8px 6px; text-align: left; }
  th { font-size: 11px; text-transform: uppercase; color: #78716C; }
</style>
</head>
<body>
  <h1>${escapeHtml(restaurant.name)} — End-of-Day Z-Report</h1>
  <div class="sub">Shift Closeout · ${escapeHtml(params.shiftDate)} · Generated ${new Date().toLocaleTimeString()}</div>
  <div class="grid">
    <div class="kpi"><div class="kpi-label">Gross Sales</div><div class="kpi-val">${sym}${params.grossSales.toLocaleString('en-IN')}</div></div>
    <div class="kpi"><div class="kpi-label">Promo Discounts</div><div class="kpi-val">-${sym}${params.discounts.toLocaleString('en-IN')}</div></div>
    <div class="kpi"><div class="kpi-label">Net Collected</div><div class="kpi-val">${sym}${params.totalCollected.toLocaleString('en-IN')}</div></div>
    <div class="kpi"><div class="kpi-label">Tax Collected (${restaurant.taxRate}%)</div><div class="kpi-val">${sym}${params.taxCollected.toLocaleString('en-IN')}</div></div>
    <div class="kpi"><div class="kpi-label">Total Staff Tips</div><div class="kpi-val">${sym}${params.totalTips.toLocaleString('en-IN')}</div></div>
    <div class="kpi"><div class="kpi-label">Orders · Avg Prep</div><div class="kpi-val">${params.ordersCount} · ${params.avgPrepMinutes}m</div></div>
  </div>
  <h3>Settlement by Payment Method</h3>
  <table><thead><tr><th>Method</th><th style="text-align:right">Txns</th><th style="text-align:right">Total</th></tr></thead><tbody>${methodRows}</tbody></table>
  <h3>Sales by Kitchen Station</h3>
  <table><thead><tr><th>Station</th><th style="text-align:right">Gross Value</th></tr></thead><tbody>${stationRows}</tbody></table>
</body>
</html>`;

  printHtmlDocument(html);
}
