import { useEffect, useRef } from 'react';
import type { BranchOrder } from '../types/saboro';
import type { KitchenPrintConfig } from '../types/saboro-modules';
import { isCancelledOrderStatus } from '../utils/orderIntegrity';

export function playKitchenOrderChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay restriction or unsupported audio context
  }
}

function getSessionTriggeredSet(storeId: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.sessionStorage.getItem(`saboro_kitchen_printed_${storeId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveSessionTriggeredSet(storeId: string, ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `saboro_kitchen_printed_${storeId}`,
      JSON.stringify(Array.from(ids).slice(-120))
    );
  } catch {
    // ignore storage errors
  }
}

function isPrintableIncomingStatus(status: string): boolean {
  const s = String(status || '').trim().toLowerCase();
  if (!s) return false;
  if (isCancelledOrderStatus(s)) return false;
  if (s === 'aguardando_pix' || s === 'concluido' || s === 'entregue') return false;
  return s === 'novo' || s === 'pix_recebido' || s === 'recebido' || s === 'preparo';
}

export function useKitchenOrderListener({
  storeId,
  orders,
  config,
  onTriggerPrint,
}: {
  storeId: string;
  orders: BranchOrder[];
  config?: KitchenPrintConfig;
  onTriggerPrint: (order: BranchOrder, meta: { autoPrinted: boolean }) => void;
}): void {
  const triggeredRef = useRef<Set<string>>(getSessionTriggeredSet(storeId));
  const onTriggerPrintRef = useRef(onTriggerPrint);
  onTriggerPrintRef.current = onTriggerPrint;

  useEffect(() => {
    triggeredRef.current = getSessionTriggeredSet(storeId);
  }, [storeId]);

  useEffect(() => {
    if (!config?.enabled || !storeId) return;

    const pendingToPrint = orders.filter((order) => {
      if (!order?.id) return false;
      if ((Number(order.printCount) || 0) > 0) return false;
      if (order.autoPrinted) return false;
      if (triggeredRef.current.has(order.id)) return false;
      return isPrintableIncomingStatus(order.status);
    });

    if (pendingToPrint.length === 0) return;

    const nextOrder = pendingToPrint[0];
    triggeredRef.current.add(nextOrder.id);
    saveSessionTriggeredSet(storeId, triggeredRef.current);

    if (config.soundEnabled) {
      playKitchenOrderChime();
    }
    onTriggerPrintRef.current(nextOrder, { autoPrinted: true });
  }, [orders, storeId, config?.enabled, config?.soundEnabled]);
}
