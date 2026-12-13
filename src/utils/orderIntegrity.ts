import type { OrderItem, SaboroOrder } from '../types/saboro-modules';

const CANCELLED_STATUSES = new Set([
  'cancelled',
  'canceled',
  'cancelado',
  'rejected',
  'recusado',
  'refunded',
  'estornado',
  'failed',
]);

const DELIVERED_STATUSES = new Set([
  'concluido',
  'concluído',
  'entregue',
  'delivered',
  'completed',
]);

export function normalizeOrderStatus(status?: string | null): string {
  return String(status || '').trim().toLowerCase();
}

export function isCancelledOrderStatus(status?: string | null): boolean {
  return CANCELLED_STATUSES.has(normalizeOrderStatus(status));
}

export function isDeliveredOrderStatus(status?: string | null): boolean {
  return DELIVERED_STATUSES.has(normalizeOrderStatus(status));
}

export function parseOrderDate(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const dt = new Date(raw > 1e12 ? raw : raw * 1000);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  if (typeof raw === 'object') {
    const maybeTs = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const dt = maybeTs.toDate();
      return dt instanceof Date && !Number.isNaN(dt.getTime()) ? dt : null;
    }
    const secs = typeof maybeTs.seconds === 'number' ? maybeTs.seconds : maybeTs._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      const dt = new Date(secs * 1000);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const directMs = Date.parse(trimmed);
    if (Number.isFinite(directMs)) {
      return new Date(directMs);
    }
    const hhmmMatch = trimmed.match(/(\d{1,2})[:h](\d{2})/);
    if (hhmmMatch) {
      const now = new Date();
      now.setHours(Number(hhmmMatch[1]), Number(hhmmMatch[2]), 0, 0);
      return now;
    }
  }
  return null;
}

export function parseOrderItems(
  rawItems: unknown,
  fallbackTotal = 0
): OrderItem[] {
  if (Array.isArray(rawItems)) {
    return rawItems
      .filter((entry) => entry && typeof entry === 'object')
      .map((entry) => {
        const item = entry as Partial<OrderItem> & { qty?: number; price?: number };
        const qty = Math.max(1, Math.round(Number(item.quantity ?? item.qty ?? 1) || 1));
        const unitPrice = Math.max(0, Number(item.unitPrice ?? item.price ?? 0) || 0);
        const totalPrice =
          typeof item.totalPrice === 'number' && Number.isFinite(item.totalPrice)
            ? Math.max(0, item.totalPrice)
            : Math.round(unitPrice * qty * 100) / 100;
        return {
          ...(item.id ? { id: String(item.id) } : {}),
          ...(item.productId ? { productId: String(item.productId) } : {}),
          name: String(item.name || 'Item').trim(),
          quantity: qty,
          unitPrice,
          totalPrice,
          ...(item.notes ? { notes: String(item.notes) } : {}),
          ...(item.category ? { category: String(item.category) } : {}),
        };
      })
      .filter((item) => item.name.length > 0);
  }

  if (typeof rawItems === 'string' && rawItems.trim()) {
    const segments = rawItems
      .split(/,|;|\n|\+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const parsed: OrderItem[] = segments.map((segment) => {
      const match = segment.match(/^(\d+)\s*[xX×]\s*(.+)$/);
      const quantity = match ? Math.max(1, Number(match[1]) || 1) : 1;
      const rawName = (match ? match[2] : segment)
        .replace(/\((?:R\$\s*[\d.,]+)\)/gi, '')
        .replace(/\[[^\]]*\]/g, '')
        .trim();
      return {
        name: rawName || segment,
        quantity,
        unitPrice: 0,
        totalPrice: 0,
      };
    });

    if (parsed.length > 0 && fallbackTotal > 0) {
      const totalUnits = parsed.reduce((acc, item) => acc + item.quantity, 0) || 1;
      const avgUnit = Math.round((fallbackTotal / totalUnits) * 100) / 100;
      return parsed.map((item) => ({
        ...item,
        unitPrice: avgUnit,
        totalPrice: Math.round(avgUnit * item.quantity * 100) / 100,
      }));
    }
    return parsed;
  }

  return [];
}

function getOrderTimestampMs(order: Partial<SaboroOrder>): number {
  const upd = parseOrderDate(order.updatedAt);
  if (upd) return upd.getTime();
  const crt = parseOrderDate(order.createdAt);
  if (crt) return crt.getTime();
  return 0;
}

export function filterValidUniqueOrders<T extends Partial<SaboroOrder> & { id: string; status?: string }>(
  orders: T[]
): T[] {
  if (!Array.isArray(orders) || orders.length === 0) return [];

  const byCanonicalKey = new Map<string, T>();

  for (const order of orders) {
    if (!order || !order.id) continue;
    if (isCancelledOrderStatus(order.status)) continue;

    const idKey = `id:${String(order.id).trim()}`;
    const sessionKey = order.checkoutSessionId
      ? `sess:${String(order.checkoutSessionId).trim()}`
      : '';
    const codeKey = order.orderCode
      ? `code:${String(order.orderCode).trim().toUpperCase()}`
      : '';

    const candidateKeys = [idKey, sessionKey, codeKey].filter(Boolean);
    let existingMatch: T | undefined;
    for (const k of candidateKeys) {
      if (byCanonicalKey.has(k)) {
        existingMatch = byCanonicalKey.get(k);
        break;
      }
    }

    if (!existingMatch) {
      for (const k of candidateKeys) {
        byCanonicalKey.set(k, order);
      }
      continue;
    }

    const incomingTs = getOrderTimestampMs(order);
    const existingTs = getOrderTimestampMs(existingMatch);
    if (incomingTs >= existingTs) {
      for (const [k, v] of byCanonicalKey.entries()) {
        if (v === existingMatch) {
          byCanonicalKey.delete(k);
        }
      }
      for (const k of candidateKeys) {
        byCanonicalKey.set(k, order);
      }
    }
  }

  const unique: T[] = [];
  const seenIds = new Set<string>();
  for (const order of byCanonicalKey.values()) {
    if (seenIds.has(order.id)) continue;
    seenIds.add(order.id);
    unique.push(order);
  }

  return unique.sort((a, b) => getOrderTimestampMs(b) - getOrderTimestampMs(a));
}
