import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Star, X } from 'lucide-react';
import {
  extractNeighborhoodShortName,
  formatBRL,
  getEffectiveDeliveryFee,
  getStoreAvatarTheme,
  isStoreBoostActive,
  resolveMenuItemImage,
} from '../data/saboroData';
import { Neighborhood, Restaurant } from '../types/saboro';

type EntregaTurboModalProps = {
  isOpen: boolean;
  stores: Restaurant[];
  currentNeighborhood: Neighborhood;
  hasChosenNeighborhood: boolean;
  onClose: () => void;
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

  const turboStores = stores.filter(
    (store) => store.isOpen && isStoreBoostActive(store, 'fome_20m')
  );
  const neighborhoodShort = extractNeighborhoodShortName(currentNeighborhood.label);

  return (
    <div
      onClick={triggerClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="entrega-turbo-titulo"
      className={`fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 ${
        closing ? 'popup-backdrop-closing' : 'popup-backdrop-opening'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[400px] bg-white dark:bg-[#1E1512] text-[#241B19] dark:text-[#FFF7F2] border border-[#E9E1DC] dark:border-[#3A2924] rounded-[28px] p-5 shadow-2xl max-h-[84dvh] overflow-y-auto no-scrollbar ${
          closing ? 'popup-card-closing' : 'popup-card-opening'
        }`}
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 pb-4 mb-3.5 border-b border-[#E9E1DC] dark:border-[#3A2924]">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#78350F] dark:bg-[#92400E] px-2.5 py-1 text-[11px] font-extrabold text-[#FEF3C7] tracking-wide">
              ⚡ Entrega turbo
            </span>
            <h3
              id="entrega-turbo-titulo"
              className="mt-2 text-[19px] font-black text-[#241B19] dark:text-[#FFF7F2] leading-tight text-balance"
            >
              Fome urgente? Chega em até 20 min
            </h3>
            <p className="text-xs font-semibold text-[#5C534F] dark:text-[#B9A9A2] mt-1 leading-snug">
              Restaurantes com preparo expresso perto de você
            </p>
          </div>

          <button
            type="button"
            onClick={triggerClose}
            aria-label="Fechar modal de Entrega Turbo"
            className="w-11 h-11 shrink-0 rounded-full bg-[#F6F2EE] dark:bg-[#2A1C18] border border-[#E5DDD5] dark:border-[#3A2924] text-[#241B19] dark:text-[#FFF7F2] hover:bg-[#EDE6DF] dark:hover:bg-[#3A2924] flex items-center justify-center transition active:scale-95 focus-visible:outline-2 focus-visible:outline-[#FFB52E]"
          >
            <X className="w-5 h-5" strokeWidth={2.4} />
          </button>
        </div>

        {/* Lista de Lojas com Impulsionamento FOME 20m ativo */}
        <div className="space-y-3">
          {turboStores.length === 0 ? (
            <div className="rounded-[20px] bg-[#f6f2ee] dark:bg-[#2A1C18] border border-[#E5DDD5] dark:border-[#3A2924] p-6 text-center space-y-1.5">
              <span className="text-2xl leading-none block">⚡</span>
              <p className="text-sm font-extrabold text-[#241B19] dark:text-[#FFF7F2]">
                Nenhuma loja em modo Turbo agora
              </p>
              <p className="text-xs text-[#5C534F] dark:text-[#B9A9A2]">
                Assim que um parceiro ativar o pacote FOME 20m, ele aparecerá aqui imediatamente.
              </p>
            </div>
          ) : (
            turboStores.map((store, idx) => {
              const fee = hasChosenNeighborhood
                ? getEffectiveDeliveryFee(store, currentNeighborhood)
                : Number(store.deliveryFee ?? 0);
              const isFree = Math.round(fee * 100) === 0;
              const featuredCombo =
                store.menu.find((item) => item.available !== false) || store.menu[0];
              const dishName = featuredCombo?.name || `Combo expresso ${store.name}`;
              const dishPrice = featuredCombo?.price ?? 29.9;
              const dishImg = featuredCombo
                ? resolveMenuItemImage(featuredCombo, store.category)
                : undefined;
              const avatarTheme = getStoreAvatarTheme(store);
              const staggerClass =
                STAGGER_DELAY_CLASSES[Math.min(idx, STAGGER_DELAY_CLASSES.length - 1)];

              const phoneDigits = (store.whatsappNumber || '').replace(/\D/g, '');
              const ddiPhone = phoneDigits
                ? phoneDigits.startsWith('55')
                  ? phoneDigits
                  : `55${phoneDigits}`
                : '';
              const turboMsg =
                `⚡ *PEDIDO ENTREGA TURBO (ATÉ 20 MIN) - SABORÔ.*\n` +
                `🏪 *Restaurante:* ${store.name}\n` +
                `🍽️ *Combo expresso:* ${dishName}\n` +
                `💵 *Valor do prato:* ${formatBRL(dishPrice)}\n` +
                `🛵 *Entrega:* ${
                  isFree
                    ? `Grátis${hasChosenNeighborhood ? ` (${neighborhoodShort})` : ''}`
                    : `${formatBRL(fee)}${hasChosenNeighborhood ? ` (${neighborhoodShort})` : ''}`
                }\n\n` +
                `Olá! Quero pedir esse combo expresso para chegar em até 20 min.`;
              const waTurboUrl = ddiPhone
                ? `https://wa.me/${ddiPhone}?text=${encodeURIComponent(turboMsg)}`
                : `https://wa.me/?text=${encodeURIComponent(turboMsg)}`;

              const ratingFormatted = store.rating.toFixed(1).replace('.', ',');

              return (
                <a
                  key={store.id}
                  href={waTurboUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  aria-label={`Pedir ${dishName} de ${store.name} por ${formatBRL(dishPrice)} pelo WhatsApp`}
                  className={`turbo-card-stagger ${staggerClass} group block rounded-[22px] bg-[#f6f2ee] dark:bg-[#2A1C18] border border-[#E5DDD5] dark:border-[#3A2924] p-3.5 transition hover:border-[#15803D]/50 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-[#FFB52E]`}
                >
                  <div className="flex items-start gap-3">
                    {/* Miniatura quadrada de 76px com placeholder colorido */}
                    <div
                      className={`relative w-[76px] h-[76px] rounded-[18px] overflow-hidden shrink-0 border border-black/5 dark:border-white/10 ${avatarTheme.bgClass} flex items-center justify-center`}
                    >
                      <span aria-hidden="true" className="text-2xl select-none">
                        {avatarTheme.icon}
                      </span>
                      {dishImg && (
                        <img
                          src={dishImg}
                          alt={dishName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      )}
                    </div>

                    {/* Bloco textual com altura padronizada para ambos os cards */}
                    <div className="min-w-0 flex-1 flex flex-col justify-between min-h-[76px]">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[15px] font-black text-[#241B19] dark:text-[#FFF7F2] leading-tight truncate">
                          {store.name}
                        </h4>
                        <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-[#92400E] dark:text-[#FBBF24] shrink-0 tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                          {ratingFormatted}
                        </span>
                      </div>

                      <p className="mt-1 text-[12px] font-semibold text-[#4A413D] dark:text-[#D6C7C0] leading-[1.3] min-h-[32px]">
                        Combo expresso:{' '}
                        <strong className="font-extrabold text-[#241B19] dark:text-[#FFF7F2]">
                          {dishName}
                        </strong>
                      </p>

                      <div className="mt-1.5 flex items-center flex-wrap gap-2">
                        <span className="inline-flex items-center rounded-full bg-[#DCFCE7] dark:bg-[#14532D] border border-[#86EFAC] dark:border-[#166534] px-2 py-0.5 text-[11px] font-extrabold text-[#14532D] dark:text-[#DCFCE7] tabular-nums">
                          15–20 min
                        </span>
                        {isFree ? (
                          <span className="text-xs font-extrabold text-[#15803D] dark:text-[#4ADE80] tabular-nums">
                            Entrega grátis
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-[#4A413D] dark:text-[#D6C7C0] tabular-nums">
                            Entrega {formatBRL(fee)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Botão verde largura total com contraste AA (>= 4.5:1) */}
                  <div className="mt-3 w-full min-h-[44px] px-4 py-2.5 rounded-[18px] bg-[#15803D] group-hover:bg-[#166534] text-white text-xs font-extrabold flex items-center justify-between gap-2 shadow-xs transition">
                    <span className="flex items-center gap-2 min-w-0">
                      <svg
                        className="w-4 h-4 shrink-0 fill-current"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.79 14.08c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.93-4.37-.14-.19-1.18-1.57-1.18-3 0-1.43.75-2.13 1.01-2.42.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.31.38-.44.51-.15.14-.3.3-.13.59.17.29.75 1.24 1.62 2.01 1.11.99 2.05 1.3 2.34 1.44.29.15.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.26.1 1.67.79 1.95.93.29.15.48.22.55.34.08.13.08.73-.16 1.41z" />
                      </svg>
                      <span className="truncate">Pedir pelo WhatsApp</span>
                    </span>
                    <span className="font-black text-white shrink-0 tabular-nums">
                      {formatBRL(dishPrice)}
                    </span>
                  </div>
                </a>
              );
            })
          )}
        </div>

        {/* Rodapé */}
        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={triggerClose}
            className="min-h-[44px] px-6 inline-flex items-center justify-center rounded-xl text-xs font-extrabold text-[#5C534F] dark:text-[#B9A9A2] hover:text-[#241B19] dark:hover:text-white underline underline-offset-4 transition focus-visible:outline-2 focus-visible:outline-[#FFB52E]"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
