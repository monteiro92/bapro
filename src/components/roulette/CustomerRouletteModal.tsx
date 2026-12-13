import React, { useEffect, useMemo, useState } from 'react';
import { Check, Gift, Sparkles, X } from 'lucide-react';
import type { RouletteSlice, StoreRouletteConfig, WonCoupon } from '../../types/saboro-modules';
import {
  buildWonCouponFromSlice,
  getRouletteDailyState,
  getSavedWonCoupon,
  recordRouletteSpin,
  spinWeightedRoulette,
} from '../../utils/rouletteCheckout';

interface CustomerRouletteModalProps {
  open: boolean;
  storeId: string;
  storeName: string;
  config: StoreRouletteConfig;
  onClose: () => void;
  onCouponWon: (coupon: WonCoupon) => void;
  onUseCouponInOrder?: (coupon: WonCoupon) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function createSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export const CustomerRouletteModal: React.FC<CustomerRouletteModalProps> = ({
  open,
  storeId,
  storeName,
  config,
  onClose,
  onCouponWon,
  onUseCouponInOrder,
}) => {
  const slices = useMemo(
    () =>
      Array.isArray(config.storeSettings?.slices) && config.storeSettings.slices.length >= 2
        ? config.storeSettings.slices
        : [],
    [config]
  );

  const [spinning, setSpinning] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [resultSlice, setResultSlice] = useState<RouletteSlice | null>(null);
  const [wonCoupon, setWonCoupon] = useState<WonCoupon | null>(null);
  const [alreadySpunToday, setAlreadySpunToday] = useState(false);

  useEffect(() => {
    if (!open) return;
    const daily = getRouletteDailyState(storeId);
    const saved = getSavedWonCoupon(storeId);
    setAlreadySpunToday(daily.spun);
    setWonCoupon(saved);
    setResultSlice(null);
  }, [open, storeId]);

  if (!open || slices.length < 2) return null;

  const anglePerSlice = 360 / slices.length;

  const handleSpin = () => {
    if (spinning || alreadySpunToday) return;
    setSpinning(true);
    setResultSlice(null);

    const { index, slice } = spinWeightedRoulette(slices);
    const sliceCenterAngle = index * anglePerSlice + anglePerSlice / 2;
    const targetMod = (360 - sliceCenterAngle + 360) % 360;
    const fullSpins = 5 * 360;
    const nextRotation = rotationDeg - (rotationDeg % 360) + fullSpins + targetMod;

    setRotationDeg(nextRotation);

    window.setTimeout(() => {
      setSpinning(false);
      setAlreadySpunToday(true);
      setResultSlice(slice);

      const coupon = buildWonCouponFromSlice({
        slice,
        storeId,
        storeName,
      });
      recordRouletteSpin(storeId, coupon);

      if (coupon) {
        setWonCoupon(coupon);
        onCouponWon(coupon);
      }
    }, 3700);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Roleta de cupons ${storeName}`}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FDF6EC] border border-[#E9DCC8] p-5 sm:p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#C62F2B] inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Gire e Ganhe
            </p>
            <h3 className="text-lg font-extrabold text-[#1F1A17] mt-0.5">{storeName}</h3>
            <p className="text-xs text-[#6B5D52]">1 giro por dia para ganhar frete grátis ou desconto.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full bg-white border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] hover:bg-[#FAF7F2] cursor-pointer"
            aria-label="Fechar roleta"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Wheel */}
        <div className="relative flex flex-col items-center justify-center py-2">
          <div
            className="w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[20px] border-t-[#1F1A17] z-10 -mb-2.5 drop-shadow"
            aria-hidden="true"
          />

          <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-full p-2 bg-white border-4 border-[#1F1A17] shadow-lg">
            <svg
              viewBox="0 0 240 240"
              className="w-full h-full rounded-full"
              style={{
                transform: `rotate(${rotationDeg}deg)`,
                transition: spinning ? 'transform 3.6s cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
              }}
            >
              {slices.map((slice, idx) => {
                const start = idx * anglePerSlice;
                const end = start + anglePerSlice;
                const mid = start + anglePerSlice / 2;
                const labelPos = polarToCartesian(120, 120, 74, mid);
                return (
                  <g key={slice.id}>
                    <path
                      d={createSlicePath(120, 120, 118, start, end)}
                      fill={slice.color || '#D71920'}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      fill="#FFFFFF"
                      fontSize="10"
                      fontWeight="700"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${mid}, ${labelPos.x}, ${labelPos.y})`}
                    >
                      {slice.label.slice(0, 14)}
                    </text>
                  </g>
                );
              })}
              <circle cx="120" cy="120" r="18" fill="#1F1A17" stroke="#FFFFFF" strokeWidth="3" />
            </svg>
          </div>
        </div>

        {/* Result or CTA */}
        {wonCoupon ? (
          <div className="rounded-2xl bg-white border border-emerald-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                <Gift className="h-4 w-4 shrink-0" />
                <span>Você ganhou: {wonCoupon.label}</span>
              </div>
              <span className="text-xs font-mono font-bold text-[#1F1A17] bg-[#FAF7F2] px-2 py-1 rounded-md border border-[#E9DCC8]">
                {wonCoupon.code}
              </span>
            </div>
            <p className="text-xs text-[#6B5D52]">
              {wonCoupon.minOrderValue > 0
                ? `Válido para pedidos a partir de R$ ${wonCoupon.minOrderValue.toFixed(2).replace('.', ',')}`
                : 'Sem pedido mínimo'}
              {wonCoupon.maxDiscount > 0
                ? ` · Limite de R$ ${wonCoupon.maxDiscount.toFixed(2).replace('.', ',')}`
                : ''}
            </p>
            {onUseCouponInOrder && (
              <button
                type="button"
                onClick={() => onUseCouponInOrder(wonCoupon)}
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Check className="h-4 w-4" />
                Aplicar no meu pedido
              </button>
            )}
          </div>
        ) : resultSlice && resultSlice.type === 'try_again' ? (
          <div className="rounded-2xl bg-white border border-[#E9DCC8] p-4 text-center space-y-1">
            <p className="text-sm font-bold text-[#1F1A17]">Quase lá!</p>
            <p className="text-xs text-[#6B5D52]">Hoje não saiu prêmio, mas amanhã você pode girar novamente.</p>
          </div>
        ) : alreadySpunToday ? (
          <div className="rounded-2xl bg-white border border-[#E9DCC8] p-4 text-center space-y-1">
            <p className="text-sm font-bold text-[#1F1A17]">Você já girou hoje nesta loja</p>
            <p className="text-xs text-[#6B5D52]">Volte amanhã para tentar novos descontos ou frete grátis.</p>
          </div>
        ) : (
          <button
            type="button"
            disabled={spinning}
            onClick={handleSpin}
            className="w-full min-h-[48px] rounded-2xl bg-[#C62F2B] hover:bg-[#A92420] text-white text-sm font-extrabold shadow-md transition-colors cursor-pointer disabled:opacity-60"
          >
            {spinning ? 'Girando a roleta...' : 'Girar roleta agora'}
          </button>
        )}
      </div>
    </div>
  );
};
