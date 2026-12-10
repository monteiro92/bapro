import React, { useEffect, useRef, useState } from 'react';
import { Coupon } from '../types/saboro';

interface CouponsPopupModalProps {
  isOpen: boolean;
  coupons: Coupon[];
  activeCouponId: string | null;
  onClose: () => void;
  onActivateCoupon: (couponId: string, clientX?: number, clientY?: number) => void;
  onViewAllCoupons: () => void;
}

export const CouponsPopupModal: React.FC<CouponsPopupModalProps> = ({
  isOpen,
  coupons,
  activeCouponId,
  onClose,
  onActivateCoupon,
  onViewAllCoupons,
}) => {
  const [closing, setClosing] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);

  const visibleCoupons = coupons.filter(
    (c) => c.active !== false && (c.isPopup === true || c.restaurantId === 'all')
  );

  const triggerClose = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      onClose();
    }, 180);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setClosing(true);
        setTimeout(() => {
          setClosing(false);
          onClose();
        }, 180);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen && !closing) return null;

  const handleScroll = () => {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0 || visibleCoupons.length === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    setActiveSlide(Math.max(0, Math.min(visibleCoupons.length - 1, idx)));
  };

  const scrollToSlide = (idx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' });
    setActiveSlide(idx);
  };

  return (
    <div
      onClick={triggerClose}
      role="dialog"
      aria-modal="true"
      aria-label="Cupons de desconto"
      className={`fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex flex-col items-center justify-center p-4 ${
        closing ? 'popup-backdrop-closing' : 'popup-backdrop-opening'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[380px] bg-white dark:bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-3xl p-5 shadow-2xl max-h-[82dvh] overflow-y-auto no-scrollbar relative ${
          closing ? 'popup-card-closing' : 'popup-card-opening'
        }`}
      >
        {/* Cabeçalho com Ticket Inclinado % e 3 Raios Amarelos */}
        <div className="flex items-center gap-3.5 mb-4">
          <div className="relative shrink-0">
            <div className="popup-ticket-badge-anim w-20 h-14 rounded-2xl bg-[#D92027] text-white flex items-center justify-center shadow-lg relative">
              <span className="absolute -left-2 w-4 h-4 rounded-full bg-[var(--saboro-surface)]" />
              <span className="absolute -right-2 w-4 h-4 rounded-full bg-[var(--saboro-surface)]" />
              <span className="text-3xl font-extrabold">%</span>
            </div>
            <span className="spark-ray-1 absolute -top-2 -right-3 w-3.5 h-1.5 rounded-full bg-[#F59E0B]" />
            <span className="spark-ray-2 absolute top-3 -right-4 w-4 h-1.5 rounded-full bg-[#F59E0B]" />
            <span className="spark-ray-3 absolute bottom-0 -right-3 w-3.5 h-1.5 rounded-full bg-[#F59E0B]" />
          </div>

          <div>
            <h2 className="text-[26px] font-extrabold text-[var(--saboro-red)] leading-none tracking-tight">Cupons</h2>
            <p className="text-xs font-semibold text-[var(--saboro-muted)] mt-1 leading-snug">
              Descontos imperdíveis
              <br />
              para você!
            </p>
          </div>
        </div>

        {/* Carrossel Horizontal Deslizável */}
        {visibleCoupons.length === 0 ? (
          <div className="py-8 text-center bg-[var(--saboro-surface-alt)] rounded-2xl">
            <p className="text-xs font-bold text-[var(--saboro-muted)]">Nenhum cupom ativo no momento.</p>
          </div>
        ) : (
          <div
            ref={carouselRef}
            onScroll={handleScroll}
            className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar rounded-2xl"
          >
            {visibleCoupons.map((coupon) => {
              const isSelected = activeCouponId === coupon.id;
              return (
                <button
                  key={coupon.id}
                  type="button"
                  onClick={(e) => {
                    onActivateCoupon(coupon.id, e.clientX, e.clientY);
                    triggerClose();
                  }}
                  className="w-full shrink-0 snap-center text-left cursor-pointer active:scale-[0.98] transition-transform focus:outline-none"
                >
                  <div className="h-28 rounded-2xl overflow-hidden flex shadow-md relative">
                    <span className="ticket-shine-overlay" />
                    <div
                      className="w-[48%] text-white p-3 flex flex-col items-center justify-center text-center"
                      style={{ backgroundColor: coupon.leftBg }}
                    >
                      <span className="text-2xl mb-0.5 leading-none">{coupon.emoji}</span>
                      <p className="text-sm font-extrabold leading-tight truncate max-w-full">
                        {coupon.storeTitle}
                      </p>
                      <p className="text-[11px] text-gray-300 font-semibold mt-0.5">
                        {coupon.storeSub}
                      </p>
                    </div>
                    <div className="w-[10px] bg-[#D92027] ticket-dots-line shrink-0" />
                    <div className="flex-1 bg-[#D92027] text-white p-3 flex flex-col items-center justify-center text-center relative">
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 bg-emerald-400 text-gray-950 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
                          ATIVO
                        </span>
                      )}
                      <p className="text-[26px] font-extrabold leading-none tabular-nums">
                        {coupon.discountLabel} <span className="text-sm">{coupon.discountSuffix}</span>
                      </p>
                      <span className="mt-2 bg-[#FACC15] text-gray-950 text-[10px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap">
                        {coupon.conditionLabel}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Indicadores */}
        {visibleCoupons.length > 0 && (
          <div className="flex items-center justify-center gap-2 my-3.5">
            {visibleCoupons.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                onClick={() => scrollToSlide(idx)}
                aria-label={`Cupom ${idx + 1}`}
                className={`h-2.5 rounded-full transition-all duration-200 ${
                  activeSlide === idx ? 'w-5 bg-[var(--saboro-red)]' : 'w-2.5 bg-[var(--saboro-border)]'
                }`}
              />
            ))}
          </div>
        )}

        {/* Botão CTA Vermelho */}
        <button
          type="button"
          onClick={() => {
            triggerClose();
            setTimeout(onViewAllCoupons, 180);
          }}
          className="w-full py-3.5 px-5 rounded-full bg-[#D92027] hover:bg-[#B91C1C] active:scale-[0.98] transition text-white font-extrabold text-sm shadow-lg relative overflow-hidden flex items-center justify-center gap-2 min-h-[48px]"
        >
          <span className="cta-btn-shimmer" />
          <span>Ver todos os cupons</span>
          <span className="text-base leading-none">&gt;</span>
        </button>
      </div>

      <p className="text-white/90 text-[11px] font-semibold mt-3 pointer-events-none">
        Toque fora para fechar
      </p>
    </div>
  );
};
