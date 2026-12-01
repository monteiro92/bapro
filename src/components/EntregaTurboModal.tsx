import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Star, Zap, X } from 'lucide-react';
import {
  extractNeighborhoodShortName,
  formatBRL,
  getEffectiveDeliveryFee,
  isStoreTurboDelivery,
} from '../data/saboroData';
import { Neighborhood, Restaurant, RestaurantId } from '../types/saboro';
import { StoreAvatarBadge } from './StoreAvatarBadge';

type EntregaTurboModalProps = {
  isOpen: boolean;
  stores: Restaurant[];
  currentNeighborhood: Neighborhood;
  hasChosenNeighborhood: boolean;
  onClose: () => void;
  onSelectRestaurant: (restaurantId: RestaurantId) => void;
};

const STAGGER_DELAY_CLASSES = [
  'stagger-delay-1',
  'stagger-delay-2',
  'stagger-delay-3',
  'stagger-delay-4',
  'stagger-delay-5',
  'stagger-delay-6',
];

export function EntregaTurboModal({
  isOpen,
  stores,
  currentNeighborhood,
  hasChosenNeighborhood,
  onClose,
  onSelectRestaurant,
}: EntregaTurboModalProps) {
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const triggerClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setClosing(false);
      closeTimerRef.current = null;
      onClose();
    }, 180);
  }, [closing, onClose]);

  useEffect(() => {
    if (isOpen) {
      setClosing(false);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') triggerClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, triggerClose]);

  if (!isOpen && !closing) return null;

  const turboStores = stores.filter((store) => store.isOpen && isStoreTurboDelivery(store));
  const neighborhoodShort = extractNeighborhoodShortName(currentNeighborhood.label);

  return (
    <div
      onClick={triggerClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="entrega-turbo-titulo"
      className={`fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4 ${
        closing ? 'popup-backdrop-closing' : 'popup-backdrop-opening'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-[400px] bg-white dark:bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-3xl p-5 shadow-2xl max-h-[82vh] overflow-y-auto no-scrollbar ${
          closing ? 'popup-card-closing' : 'popup-card-opening'
        }`}
      >
        <button type="button" onClick={triggerClose} aria-label="Fechar Entrega Turbo" className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-[var(--saboro-muted)] hover:bg-[var(--saboro-surface-alt)]"><X className="h-5 w-5" /></button>
        <div className="pb-4 mb-3.5 border-b border-[var(--saboro-border)] pr-10">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFB52E]/20 border border-[#FFB52E]/50 flex items-center justify-center shrink-0">
              <Zap className="w-6 h-6 text-[#FFB52E] fill-[#FFB52E]" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-[#FFB52E] mb-0.5">
                ⚡ Entrega Turbo — Até 20 min
              </p>
              <h3
                id="entrega-turbo-titulo"
                className="text-lg font-extrabold text-[var(--saboro-text)] leading-snug text-balance"
              >
                Fome urgente? Entrega em até 20 min
              </h3>
              <p className="text-xs text-[var(--saboro-muted)] mt-0.5">
                Restaurantes com preparo expresso perto de você
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {turboStores.length === 0 ? (
            <div className="rounded-2xl bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] p-6 text-center space-y-1.5">
              <Zap className="w-7 h-7 text-[#FFB52E] mx-auto" />
              <p className="text-sm font-extrabold text-[var(--saboro-text)]">
                Nenhuma loja em modo Turbo agora
              </p>
              <p className="text-xs text-[var(--saboro-muted)]">
                Assim que um restaurante ativar o preparo expresso de até 20 minutos, ele aparecerá aqui na hora.
              </p>
            </div>
          ) : (
            turboStores.map((store, idx) => {
              const fee = hasChosenNeighborhood
                ? getEffectiveDeliveryFee(store, currentNeighborhood)
                : Number(store.deliveryFee ?? 0);
              const isFree = Math.round(fee * 100) === 0;
              const featuredCombo = store.menu.find((item) => item.available !== false) || store.menu[0];
              const staggerClass = STAGGER_DELAY_CLASSES[Math.min(idx, STAGGER_DELAY_CLASSES.length - 1)];

              const phoneDigits = (store.whatsappNumber || '').replace(/\D/g, '');
              const ddiPhone = phoneDigits
                ? phoneDigits.startsWith('55')
                  ? phoneDigits
                  : `55${phoneDigits}`
                : '';
              const turboMsg =
                `⚡ *PEDIDO TURBO (ATÉ 20 MIN) - SABORÔ.*\n` +
                `🏪 *Loja:* ${store.name}\n` +
                (featuredCombo
                  ? `🍽️ *Combo expresso:* ${featuredCombo.name} (${formatBRL(featuredCombo.price)})\n`
                  : '') +
                `📍 *Entrega:* ${
                  hasChosenNeighborhood
                    ? `${currentNeighborhood.label} (${isFree ? 'Grátis' : formatBRL(fee)})`
                    : isFree
                      ? 'Grátis'
                      : formatBRL(fee)
                }\n\n` +
                `Olá! Gostaria de pedir agora com entrega rápida (15-20 min).`;
              const waTurboUrl = ddiPhone
                ? `https://wa.me/${ddiPhone}?text=${encodeURIComponent(turboMsg)}`
                : `https://wa.me/?text=${encodeURIComponent(turboMsg)}`;

              return (
                <article
                  key={store.id}
                  role="link"
                  tabIndex={0}
                  aria-label={`Pedir ${featuredCombo?.name || 'combo'} de ${store.name} pelo WhatsApp`}
                  onClick={() => { onClose(); window.open(waTurboUrl, '_blank', 'noopener,noreferrer'); }}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClose(); window.open(waTurboUrl, '_blank', 'noopener,noreferrer'); } }}
                  className={`turbo-card-stagger ${staggerClass} cursor-pointer rounded-2xl bg-[var(--saboro-surface-alt)]/75 dark:bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] p-3.5 flex flex-col gap-3 transition hover:border-amber-400/60`}
                >
                  <div className="flex items-start gap-3 text-left w-full rounded-xl">
                    <StoreAvatarBadge store={store} size="lg" />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-extrabold text-[var(--saboro-text)] leading-tight truncate">
                          {store.name}
                        </h4>
                        <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-amber-500 shrink-0 tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {store.rating.toFixed(1)}
                        </span>
                      </div>

                      {featuredCombo && (
                        <p className="text-xs text-[var(--saboro-muted)] truncate mt-0.5">
                          Combo expresso:{' '}
                          <strong className="text-[var(--saboro-text)] font-bold">
                            {featuredCombo.name}
                          </strong>
                        </p>
                      )}

                      <div className="mt-2 flex items-center flex-wrap gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                          ⚡ 15-20 min
                        </span>
                        <span className="text-xs font-bold tabular-nums">
                          {isFree ? (
                            <span className="text-[var(--saboro-green)] font-extrabold">
                              Entrega Grátis
                              {hasChosenNeighborhood ? ` · ${neighborhoodShort}` : ''}
                            </span>
                          ) : (
                            <span className="text-[var(--saboro-muted)]">
                              Entrega{' '}
                              <strong className="text-[var(--saboro-text)]">
                                {formatBRL(fee)}
                              </strong>
                              {hasChosenNeighborhood ? ` · ${neighborhoodShort}` : ''}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <a
                    href={waTurboUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(event) => { event.stopPropagation(); onClose(); }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-xs active:scale-[0.98] transition"
                  >
                    <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.79 14.08c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.93-4.37-.14-.19-1.18-1.57-1.18-3 0-1.43.75-2.13 1.01-2.42.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.31.38-.44.51-.15.14-.3.3-.13.59.17.29.75 1.24 1.62 2.01 1.11.99 2.05 1.3 2.34 1.44.29.15.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.26.1 1.67.79 1.95.93.29.15.48.22.55.34.08.13.08.73-.16 1.41z" />
                    </svg>
                    <span>Pedir pelo WhatsApp</span>
                    <strong className="ml-auto tabular-nums">{featuredCombo ? formatBRL(featuredCombo.price) : ''}</strong>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </article>
              );
            })
          )}
        </div>
        <button type="button" onClick={triggerClose} className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-bold text-[var(--saboro-muted)] hover:bg-[var(--saboro-surface-alt)]">Agora não</button>
      </div>
    </div>
  );
}
