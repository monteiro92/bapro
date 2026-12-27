import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Check,
  ChevronLeft,
  Clock,
  Copy,
  CreditCard,
  Gift,
  Minus,
  Plus,
  QrCode,
  Tag,
  X,
} from 'lucide-react';
import {
  formatBRL,
  getEffectiveDeliveryFee,
  getMenuItemFallbackImage,
  resolveMenuItemImage,
} from '../data/saboroData';
import {
  DeliveryMode,
  FormularioEntregaSaboro,
} from './FormularioEntregaSaboro';
import {
  CardSubType,
  CartState,
  Coupon,
  Neighborhood,
  OrderRecord,
  PaymentMethod,
  Restaurant,
} from '../types/saboro';
import type { WonCoupon } from '../types/saboro-modules';
import {
  calculateCartWithRouletteCoupon,
  getSavedWonCoupon,
  markWonCouponUsed,
} from '../utils/rouletteCheckout';
import { isAnyDemoStore } from '../utils/demoMode';

interface CheckoutOverlayProps {
  isOpen: boolean;
  cart: CartState;
  stores: Restaurant[];
  coupons: Coupon[];
  neighborhood: Neighborhood;
  neighborhoods?: Neighborhood[];
  hasChosenNeighborhood?: boolean;
  activeCoupon: Coupon | null;
  onClose: () => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onSelectCouponId?: (couponId: string | null) => void;
  onSelectNeighborhoodId?: (neighborhoodId: string) => void;
  onOpenNeighborhoodModal: () => void;
  onOpenCouponsTab: () => void;
  onCopyText: (text: string, label: string) => void;
  onOrderConfirmed: (order: OrderRecord) => void;
  onGoToOrders: () => void;
  onToast: (msg: string) => void;
}

function maskCurrencyInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const num = parseInt(digits, 10) / 100;
  return formatBRL(num);
}

function parseCurrencyBRL(formatted: string): number {
  const clean = formatted.replace(/[^\d,]/g, '').replace(',', '.');
  const val = parseFloat(clean);
  return Number.isNaN(val) ? 0 : val;
}

export const CheckoutOverlay: React.FC<CheckoutOverlayProps> = ({
  isOpen,
  cart,
  stores,
  coupons,
  neighborhood,
  neighborhoods = [],
  hasChosenNeighborhood = true,
  activeCoupon,
  onClose,
  onUpdateQty,
  onSelectCouponId,
  onSelectNeighborhoodId,
  onOpenNeighborhoodModal,
  onOpenCouponsTab,
  onCopyText,
  onOrderConfirmed,
  onGoToOrders,
  onToast,
}) => {
  const couponInputRef = useRef<HTMLInputElement | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('entrega');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [referencePoint, setReferencePoint] = useState('');
  const [notes, setNotes] = useState('');
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [localCouponOverride, setLocalCouponOverride] = useState<Coupon | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [needChange, setNeedChange] = useState(true);
  const [changeForInput, setChangeForInput] = useState('');
  const [cardSubType, setCardSubType] = useState<CardSubType>('Crédito');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [useRouletteCoupon, setUseRouletteCoupon] = useState(true);

  const effectiveCoupon = activeCoupon ?? localCouponOverride;

  const restaurant = useMemo(
    () => stores.find((r) => r.id === cart.restaurantId) || stores[0] || undefined,
    [stores, cart.restaurantId]
  );
  const restaurantId = restaurant?.id || '';
  const restaurantName = restaurant?.name || '';
  const restaurantEta = restaurant?.eta || '25-35 min';
  const restaurantWhatsapp = restaurant?.whatsappNumber || '';
  const isDemoRestaurant = restaurant ? isAnyDemoStore(restaurant) : false;

  const savedWonCoupon: WonCoupon | null = useMemo(
    () => (isOpen && restaurantId ? getSavedWonCoupon(restaurantId) : null),
    [isOpen, restaurantId]
  );

  useEffect(() => {
    setUseRouletteCoupon(true);
  }, [restaurantId, savedWonCoupon?.id]);

  const subtotal = useMemo(
    () => cart.items.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart.items]
  );

  const deliveryFee =
    deliveryMode === 'retirada' || !restaurant
      ? 0
      : getEffectiveDeliveryFee(restaurant, neighborhood);

  const estimatedTimeLabel =
    deliveryMode === 'retirada' ? 'Retirada 15-20 min' : restaurantEta;

  const restaurantStoreCoupon = useMemo(
    () =>
      restaurantId
        ? coupons.find(
            (c) =>
              c.active !== false &&
              c.isPopup !== true &&
              c.restaurantId === restaurantId
          ) || null
        : null,
    [coupons, restaurantId]
  );

  const couponEligibility = useMemo(() => {
    if (!effectiveCoupon || cart.items.length === 0) {
      return { applied: false, discount: 0, reason: '' };
    }
    if (effectiveCoupon.active === false) {
      return {
        applied: false,
        discount: 0,
        reason: `O cupom ${effectiveCoupon.code} está pausado no momento.`,
      };
    }
    if (
      effectiveCoupon.restaurantId !== 'all' &&
      effectiveCoupon.restaurantId !== restaurantId
    ) {
      return {
        applied: false,
        discount: 0,
        reason: `Cupom ${effectiveCoupon.code} válido apenas para ${effectiveCoupon.storeTitle}.`,
      };
    }
    if (subtotal < effectiveCoupon.minOrder) {
      return {
        applied: false,
        discount: 0,
        reason: `Mínimo de ${formatBRL(effectiveCoupon.minOrder)} para usar ${effectiveCoupon.code}.`,
      };
    }
    const rawDiscount =
      effectiveCoupon.type === 'percent'
        ? (subtotal * effectiveCoupon.value) / 100
        : Math.min(effectiveCoupon.value, subtotal);
    const discount = Math.min(subtotal, Math.round(rawDiscount * 100) / 100);
    return { applied: true, discount, reason: '' };
  }, [effectiveCoupon, cart.items.length, restaurantId, subtotal]);

  const rouletteCalc = useMemo(
    () =>
      calculateCartWithRouletteCoupon({
        subtotal: Math.max(0, subtotal - couponEligibility.discount),
        deliveryFee,
        coupon: useRouletteCoupon ? savedWonCoupon : null,
      }),
    [subtotal, couponEligibility.discount, deliveryFee, useRouletteCoupon, savedWonCoupon]
  );

  const effectiveDeliveryFee = rouletteCalc.applied
    ? rouletteCalc.finalDeliveryFee
    : deliveryFee;

  const total = Math.max(
    0,
    Math.round(
      (subtotal - couponEligibility.discount - rouletteCalc.itemDiscount + effectiveDeliveryFee) *
        100
    ) / 100
  );

  const changeForValue = parseCurrencyBRL(changeForInput);
  const changeReturn = needChange ? Math.max(0, changeForValue - total) : 0;

  const fullFormattedAddress = useMemo(() => {
    if (deliveryMode === 'retirada') {
      return `Retirar na loja (${restaurantName})`;
    }
    return [streetAddress.trim(), referencePoint.trim()]
      .filter(Boolean)
      .join(' · ');
  }, [deliveryMode, restaurantName, streetAddress, referencePoint]);

  const paymentSummaryText = useMemo(() => {
    if (paymentMethod === 'PIX') return 'PIX (Chave: pagamento@saboro.app)';
    if (paymentMethod === 'Cartão') {
      return deliveryMode === 'retirada'
        ? `Cartão no balcão (${cardSubType})`
        : `Cartão na entrega (${cardSubType})`;
    }
    if (!needChange || !changeForInput.trim()) {
      return 'Dinheiro (Não precisa de troco)';
    }
    if (changeForValue > total) {
      return `Dinheiro (Troco para ${formatBRL(changeForValue)} · Levar ${formatBRL(changeReturn)})`;
    }
    return `Dinheiro (Troco para ${changeForInput})`;
  }, [
    paymentMethod,
    deliveryMode,
    cardSubType,
    needChange,
    changeForInput,
    changeForValue,
    total,
    changeReturn,
  ]);

  const whatsappMessage = useMemo(() => {
    const itemLines = cart.items
      .map(
        (i) =>
          `• ${i.qty}x ${i.name} (${formatBRL(i.price * i.qty)})${
            i.notes ? `\n   _Obs: ${i.notes}_` : ''
          }`
      )
      .join('\n');

    const lines = [
      `🍔 *NOVO PEDIDO - SABORÔ.*`,
      `🏪 *Loja:* ${restaurantName}`,
      ``,
      `📋 *Itens do Pedido:*`,
      itemLines || '• Sacola vazia',
      ``,
      `💵 *Subtotal:* ${formatBRL(subtotal)}`,
    ];

    if (couponEligibility.applied && effectiveCoupon) {
      lines.push(
        `🎟️ *Desconto (${effectiveCoupon.code}):* -${formatBRL(couponEligibility.discount)}`
      );
    }

    if (rouletteCalc.applied && rouletteCalc.whatsappDiscountLine) {
      lines.push(rouletteCalc.whatsappDiscountLine);
    }

    lines.push(
      deliveryMode === 'retirada'
        ? `🛍️ *Recebimento:* Retirar na loja (Taxa Grátis)`
        : `🛵 *Entrega (${neighborhood.label}):* ${
            effectiveDeliveryFee === 0 ? 'Grátis' : formatBRL(effectiveDeliveryFee)
          }`,
      `✅ *Total a Pagar:* ${formatBRL(total)}`,
      ``,
      `👤 *Cliente:* ${customerName.trim() || 'Não informado'}`,
      `📱 *WhatsApp:* ${customerPhone.trim() || 'Não informado'}`,
      deliveryMode === 'retirada'
        ? `📍 *Local:* Retirada no balcão de ${restaurantName}`
        : `📍 *Endereço:* ${fullFormattedAddress || 'Não informado'} (${neighborhood.cityState})`,
      `💳 *Pagamento:* ${paymentSummaryText}`
    );

    if (notes.trim()) {
      lines.push(`📝 *Observações:* ${notes.trim()}`);
    }

    return lines.join('\n');
  }, [
    cart.items,
    restaurantName,
    subtotal,
    couponEligibility,
    effectiveCoupon,
    rouletteCalc,
    deliveryMode,
    neighborhood,
    effectiveDeliveryFee,
    total,
    customerName,
    customerPhone,
    fullFormattedAddress,
    paymentSummaryText,
    notes,
  ]);

  const whatsappUrl = useMemo(() => {
    return `https://wa.me/${restaurantWhatsapp}?text=${encodeURIComponent(
      whatsappMessage
    )}`;
  }, [restaurantWhatsapp, whatsappMessage]);

  if (!confirmedOrder && (!isOpen || !restaurant)) return null;

  const handleApplyInlineCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = couponCodeInput.trim().toUpperCase();
    if (!normalized) {
      setCouponFeedback('Digite um código de cupom para aplicar.');
      return;
    }

    const matched = coupons.find(
      (c) => c.active !== false && c.code.trim().toUpperCase() === normalized
    );
    if (!matched) {
      setCouponFeedback(`Cupom "${normalized}" não encontrado ou expirado.`);
      return;
    }
    if (matched.restaurantId !== 'all' && matched.restaurantId !== restaurant.id) {
      setCouponFeedback(
        `O cupom ${matched.code} é válido apenas em ${matched.storeTitle}.`
      );
      return;
    }
    if (subtotal < matched.minOrder) {
      setCouponFeedback(
        `Pedido mínimo de ${formatBRL(matched.minOrder)} para usar ${matched.code}.`
      );
      return;
    }

    setCouponFeedback(null);
    setCouponCodeInput('');
    if (onSelectCouponId) {
      onSelectCouponId(matched.id);
    } else {
      setLocalCouponOverride(matched);
    }
    onToast(`Cupom ${matched.code} aplicado!`);
  };

  const handleRemoveCoupon = () => {
    setCouponFeedback(null);
    if (onSelectCouponId) {
      onSelectCouponId(null);
    }
    setLocalCouponOverride(null);
    onToast('Cupom removido.');
  };

  const handleFocusCoupon = () => {
    if (couponInputRef.current) {
      couponInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      couponInputRef.current.focus();
    } else {
      onClose();
      onOpenCouponsTab();
    }
  };

  const handleConfirmOrder = () => {
    if (isDemoRestaurant) {
      onToast('Empresas de demonstração não aceitam pedidos nem pagamentos reais.');
      return;
    }
    if (restaurant.bloqueada) {
      onToast('Esta loja está temporariamente bloqueada para novos pedidos.');
      return;
    }
    if (cart.items.length === 0) {
      onToast('Adicione pelo menos 1 item na sacola!');
      return;
    }
    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length < 10) {
      onToast('Preencha seu nome e WhatsApp com DDD.');
      return;
    }
    if (deliveryMode === 'entrega' && !streetAddress.trim()) {
      onToast('Informe a rua e o número para entrega.');
      return;
    }
    if (
      paymentMethod === 'Dinheiro' &&
      needChange &&
      changeForInput.trim() &&
      changeForValue <= total
    ) {
      onToast('Informe um valor para troco maior que o total do pedido.');
      return;
    }

    const orderNum = `SB-${Math.floor(1000 + Math.random() * 9000)}`;
    const combinedDiscount =
      Math.round((couponEligibility.discount + rouletteCalc.itemDiscount) * 100) / 100;
    const newOrder: OrderRecord = {
      id: orderNum,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      items: [...cart.items],
      subtotal,
      discount: combinedDiscount,
      deliveryFee: effectiveDeliveryFee,
      total,
      neighborhood:
        deliveryMode === 'retirada' ? 'Retirar na loja' : neighborhood.label,
      address: fullFormattedAddress,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      paymentLabel: paymentSummaryText,
      whatsappMessage,
      whatsappUrl,
      createdAt: 'Agora mesmo',
      status: 'recebido',
      couponCode: couponEligibility.applied ? effectiveCoupon?.code : undefined,
      checkoutSessionId: `sess-${orderNum}`,
      ...(rouletteCalc.applied && savedWonCoupon
        ? {
            rouletteCouponCode: savedWonCoupon.code,
            rouletteDiscount: rouletteCalc.discountAmount,
            freeShippingApplied: rouletteCalc.shippingDiscount > 0,
          }
        : {}),
    };

    if (rouletteCalc.applied) {
      markWonCouponUsed(restaurant.id);
    }

    onOrderConfirmed(newOrder);
    setConfirmedOrder(newOrder);
  };

  // Tela de Confirmação após Enviar Pedido
  if (confirmedOrder) {
    return (
      <div className="fixed inset-0 mx-auto w-full max-w-[480px] md:max-w-[560px] md:my-6 md:rounded-3xl bg-[#FFF7EC] dark:bg-[var(--saboro-surface)] text-[#1F1713] dark:text-[var(--saboro-text)] border border-[#EADFCF] dark:border-[var(--saboro-border)] z-50 flex flex-col overflow-y-auto no-scrollbar px-5 pt-[calc(env(safe-area-inset-top,0px)+2rem)] pb-[calc(env(safe-area-inset-bottom,0px)+2rem)] shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-[#DCFCE7] dark:bg-emerald-950/60 text-[#1E9E55] dark:text-emerald-400 flex items-center justify-center mb-4 shadow-inner">
            <Check className="w-10 h-10" strokeWidth={2.8} />
          </div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-emerald-300">
            Pedido #{confirmedOrder.id} registrado
          </span>
          <h2 className="text-2xl font-extrabold mt-2 leading-tight">
            Pronto para enviar no WhatsApp!
          </h2>
          <p className="text-xs text-[#6F6259] dark:text-[var(--saboro-muted)] mt-1.5 max-w-xs leading-relaxed">
            Seu pedido em <strong>{confirmedOrder.restaurantName}</strong> foi salvo em Meus Pedidos. Toque abaixo para enviar ao restaurante.
          </p>
        </div>

        <div className="mt-5 p-4 rounded-3xl bg-white dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] space-y-2 text-xs">
          <div className="flex items-center justify-between text-[#6F6259] dark:text-[var(--saboro-muted)] font-bold">
            <span>Total do pedido</span>
            <span className="text-base font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] tabular-nums">
              {formatBRL(confirmedOrder.total)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#6F6259] dark:text-[var(--saboro-muted)]">
            <span>Pagamento</span>
            <span className="font-bold text-[#1F1713] dark:text-[var(--saboro-text)] text-right">
              {confirmedOrder.paymentLabel}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#6F6259] dark:text-[var(--saboro-muted)]">
            <span>Recebimento</span>
            <span className="font-semibold text-[#1F1713] dark:text-[var(--saboro-text)] text-right truncate max-w-[65%]">
              {confirmedOrder.address}
            </span>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <a
            href={confirmedOrder.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-5 rounded-2xl bg-[#1E9E55] hover:bg-[#178446] active:scale-[0.98] transition text-white font-extrabold text-sm shadow-lg shadow-[#1E9E55]/25 flex items-center justify-center gap-2 min-h-[50px]"
          >
            <span>Abrir WhatsApp do Restaurante</span>
          </a>

          <button
            type="button"
            onClick={() =>
              onCopyText(confirmedOrder.whatsappMessage, 'Mensagem do pedido copiada!')
            }
            className="w-full py-3 px-4 rounded-2xl bg-white dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] hover:brightness-95 font-extrabold text-xs transition min-h-[44px]"
          >
            Copiar texto do pedido
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
              onGoToOrders();
            }}
            className="w-full py-3 px-4 rounded-2xl bg-[#D71920] hover:bg-[#B8131A] text-white font-extrabold text-xs transition min-h-[44px]"
          >
            Acompanhar em Meus Pedidos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 mx-auto w-full max-w-[480px] md:max-w-[680px] md:my-4 md:rounded-3xl bg-[#FFF7EC] dark:bg-[var(--saboro-bg)] text-[#1F1713] dark:text-[var(--saboro-text)] border border-[#EADFCF] dark:border-[var(--saboro-border)] z-50 flex flex-col overflow-hidden shadow-2xl">
      {/* Barra Superior */}
      <header className="bg-white dark:bg-[var(--saboro-surface)] px-4 pt-[calc(0.85rem+env(safe-area-inset-top,0px))] pb-3 border-b border-[#EADFCF] dark:border-[var(--saboro-border)] grid grid-cols-[auto_1fr_auto] items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Voltar"
          className="w-11 h-11 rounded-full bg-[#FFF7EC] dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] text-[#1F1713] dark:text-[var(--saboro-text)] flex items-center justify-center active:scale-95 transition"
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
        </button>

        <div className="min-w-0 text-center">
          <h1 className="text-[15px] font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] leading-tight">
            Finalizar Compra
          </h1>
          <p className="text-[11px] font-semibold text-[#6F6259] dark:text-[var(--saboro-muted)] truncate mt-0.5">
            {restaurant.name}
          </p>
        </div>

        <button
          type="button"
          onClick={handleFocusCoupon}
          className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#FFF0F0] dark:bg-red-950/45 border border-[#F6C8CA] dark:border-red-900/50 text-[#D71920] dark:text-red-300 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition"
        >
          <Tag className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
          <span>Cupom</span>
        </button>
      </header>

      {/* Conteúdo Rolável */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 pt-4 pb-28 space-y-4">
        {/* 1. Resumo da Sacola */}
        <section
          aria-label="Resumo da Sacola"
          className="bg-white dark:bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-[0_2px_12px_rgba(31,23,19,0.03)] border border-[#EADFCF] dark:border-[var(--saboro-border)]"
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] tracking-tight">
              Resumo da Sacola
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-extrabold text-[#D71920] hover:underline py-1"
            >
              + Adicionar itens
            </button>
          </div>

          {cart.items.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-bold text-[#6F6259] dark:text-[var(--saboro-muted)]">
                Sua sacola está vazia
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-3 px-5 py-2.5 rounded-full bg-[#D71920] text-white text-xs font-extrabold"
              >
                Explorar cardápio
              </button>
            </div>
          ) : (
            <>
              <div className="divide-y divide-[#EADFCF]/80 dark:divide-[var(--saboro-border)]">
                {cart.items.map((item) => {
                  const matchedMenuItem = restaurant.menu.find((m) => m.id === item.id);
                  const productPhoto = resolveMenuItemImage(
                    {
                      id: item.id,
                      name: item.name,
                      imageUrl: item.imageUrl || matchedMenuItem?.imageUrl,
                    },
                    restaurant.category
                  );

                  return (
                    <div
                      key={item.id}
                      className="flex items-start gap-3 py-3 first:pt-1"
                    >
                      <div className="w-14 h-14 rounded-2xl overflow-hidden bg-[#FFF7EC] dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] shrink-0">
                        <img
                          src={productPhoto}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const fallback = getMenuItemFallbackImage(
                              { id: item.id, name: item.name },
                              restaurant.category
                            );
                            if (e.currentTarget.src !== fallback) {
                              e.currentTarget.src = fallback;
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] leading-snug">
                          {item.name}
                        </p>

                        <p className="text-[11px] font-bold text-[#D71920] mt-0.5 tabular-nums">
                          {formatBRL(item.price)} cada
                        </p>

                        {item.description && (
                          <p className="text-[11px] text-[#6F6259] dark:text-[var(--saboro-muted)] mt-0.5 line-clamp-2 leading-snug">
                            {item.description}
                          </p>
                        )}

                        {item.notes && (
                          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-1 break-words">
                            Obs: {item.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className="text-xs font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] tabular-nums">
                          {formatBRL(item.price * item.qty)}
                        </span>
                        <div className="flex items-center gap-1 bg-[#FFF7EC] dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, -1)}
                            aria-label={`Diminuir quantidade de ${item.name}`}
                            className="w-7 h-7 rounded-lg bg-white dark:bg-[var(--saboro-surface)] text-[#1F1713] dark:text-[var(--saboro-text)] flex items-center justify-center shadow-xs active:scale-95 transition"
                          >
                            <Minus className="w-3.5 h-3.5" strokeWidth={2.6} />
                          </button>
                          <span className="w-5 text-center text-xs font-extrabold tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, 1)}
                            aria-label={`Aumentar quantidade de ${item.name}`}
                            className="w-7 h-7 rounded-lg bg-[#D71920] hover:bg-[#B8131A] text-white flex items-center justify-center active:scale-95 transition"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={2.6} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Cupom Inline + Botão Aplicar */}
              <div className="mt-3 pt-3 border-t border-[#EADFCF] dark:border-[var(--saboro-border)] space-y-2">
                {effectiveCoupon ? (
                  <div
                    className={`rounded-2xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
                      couponEligibility.applied
                        ? 'bg-[#ECFDF3] dark:bg-emerald-950/35 border-[#BCECD0] dark:border-emerald-800/60'
                        : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] truncate">
                        Cupom {effectiveCoupon.code}{' '}
                        {couponEligibility.applied ? 'aplicado' : 'selecionado'}
                      </p>
                      <p className="text-[11px] font-medium text-[#6F6259] dark:text-[var(--saboro-muted)]">
                        {couponEligibility.applied
                          ? `Economia de ${formatBRL(couponEligibility.discount)}`
                          : couponEligibility.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      aria-label="Remover cupom"
                      className="shrink-0 w-8 h-8 rounded-full bg-white/80 dark:bg-black/20 flex items-center justify-center text-[#6F6259] hover:text-[#D71920] transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleApplyInlineCoupon} className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <Tag className="w-3.5 h-3.5 text-[#D71920] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={couponInputRef}
                          type="text"
                          value={couponCodeInput}
                          onChange={(e) => {
                            setCouponCodeInput(e.target.value.toUpperCase());
                            if (couponFeedback) setCouponFeedback(null);
                          }}
                          placeholder="Código do cupom"
                          aria-label="Código do cupom"
                          className="w-full min-h-[42px] pl-8 pr-3 py-2 rounded-2xl bg-[#FFF7EC]/80 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] focus:border-[#D71920] focus:bg-white dark:focus:bg-[var(--saboro-surface)] text-base sm:text-xs font-extrabold uppercase tracking-wide text-[#1F1713] dark:text-[var(--saboro-text)] placeholder:normal-case placeholder:font-medium placeholder:text-[#8E7F74] outline-none transition"
                        />
                      </div>
                      <button
                        type="submit"
                        className="min-h-[42px] px-4 rounded-2xl bg-[#D71920] hover:bg-[#B8131A] text-white text-xs font-extrabold whitespace-nowrap shrink-0 active:scale-95 transition"
                      >
                        Aplicar
                      </button>
                    </form>
                    {couponFeedback && (
                      <p className="text-[11px] font-bold text-[#D71920] pl-1">
                        {couponFeedback}
                      </p>
                    )}
                    {restaurantStoreCoupon && (
                      <div className="rounded-2xl px-3 py-2 bg-[#FFF7EC] dark:bg-[var(--saboro-surface-alt)] border-[1.5px] border-dashed border-[#C62F2B]/70 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#C62F2B] truncate">
                            {restaurantStoreCoupon.discountLabel} {restaurantStoreCoupon.discountSuffix} · {restaurantStoreCoupon.code}
                          </p>
                          <p className="text-[11px] text-[#6F6259] dark:text-[var(--saboro-muted)] truncate">
                            Cupom exclusivo {restaurant.name}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCouponFeedback(null);
                            if (onSelectCouponId) {
                              onSelectCouponId(restaurantStoreCoupon.id);
                            } else {
                              setLocalCouponOverride(restaurantStoreCoupon);
                            }
                            onToast(`Cupom ${restaurantStoreCoupon.code} aplicado!`);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition"
                        >
                          Aplicar
                        </button>
                      </div>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCouponsTab();
                        }}
                        className="text-[11px] font-extrabold text-[#D71920] hover:underline"
                      >
                        Ver cupons disponíveis →
                      </button>
                    </div>
                  </>
                )}

                {savedWonCoupon && (
                  <div
                    className={`rounded-2xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
                      useRouletteCoupon && rouletteCalc.applied
                        ? 'bg-[#ECFDF3] dark:bg-emerald-950/35 border-[#BCECD0] dark:border-emerald-800/60'
                        : 'bg-[#FFF7EC] dark:bg-[var(--saboro-surface-alt)] border-[#EADFCF] dark:border-[var(--saboro-border)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Gift className="w-4 h-4 text-[#D71920] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] truncate">
                          Roleta {savedWonCoupon.code} · {savedWonCoupon.label}
                        </p>
                        <p className="text-[11px] font-medium text-[#6F6259] dark:text-[var(--saboro-muted)]">
                          {!useRouletteCoupon
                            ? 'Cupom da roleta desmarcado neste pedido'
                            : rouletteCalc.applied
                              ? `Economia aplicada de ${formatBRL(rouletteCalc.discountAmount)}`
                              : rouletteCalc.reasonIfNotApplied ||
                                'Disponível para este pedido'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUseRouletteCoupon((prev) => !prev)}
                      className="shrink-0 min-h-[36px] px-3 py-1 rounded-full bg-white dark:bg-[var(--saboro-surface)] border border-[#EADFCF] dark:border-[var(--saboro-border)] text-[11px] font-bold text-[#1F1713] dark:text-[var(--saboro-text)]"
                    >
                      {useRouletteCoupon ? 'Remover' : 'Aplicar'}
                    </button>
                  </div>
                )}
              </div>

              {/* Resumo de Valores ao Vivo */}
              <div className="mt-3 pt-3 border-t border-[#EADFCF] dark:border-[var(--saboro-border)] space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-[#6F6259] dark:text-[var(--saboro-muted)]">
                  <span>Subtotal</span>
                  <span className="font-bold text-[#1F1713] dark:text-[var(--saboro-text)]">
                    {formatBRL(subtotal)}
                  </span>
                </div>

                {couponEligibility.applied && effectiveCoupon && (
                  <div className="flex justify-between text-[#1E9E55] font-bold">
                    <span>Desconto ({effectiveCoupon.code})</span>
                    <span>-{formatBRL(couponEligibility.discount)}</span>
                  </div>
                )}

                {rouletteCalc.applied && savedWonCoupon && (
                  <div className="flex justify-between text-[#1E9E55] font-bold">
                    <span>Roleta ({savedWonCoupon.code})</span>
                    <span>-{formatBRL(rouletteCalc.discountAmount)}</span>
                  </div>
                )}

                <div className="flex justify-between text-[#6F6259] dark:text-[var(--saboro-muted)]">
                  <span>
                    {deliveryMode === 'retirada'
                      ? 'Taxa (Retirar na loja)'
                      : `Entrega (${neighborhood.label})`}
                  </span>
                  <span
                    className={`font-bold ${
                      effectiveDeliveryFee === 0
                        ? 'text-[#1E9E55]'
                        : 'text-[#1F1713] dark:text-[var(--saboro-text)]'
                    }`}
                  >
                    {effectiveDeliveryFee === 0 ? 'Grátis' : formatBRL(effectiveDeliveryFee)}
                  </span>
                </div>

                <div className="flex justify-between items-center text-[15px] font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] pt-2 border-t border-[#EADFCF] dark:border-[var(--saboro-border)]">
                  <span>Total</span>
                  <span className="text-base">{formatBRL(total)}</span>
                </div>
              </div>
            </>
          )}
        </section>

        {/* 2. Entrega e Seus Dados */}
        <FormularioEntregaSaboro
          restaurantName={restaurant.name}
          deliveryMode={deliveryMode}
          onChangeDeliveryMode={setDeliveryMode}
          neighborhood={neighborhood}
          neighborhoods={neighborhoods}
          hasChosenNeighborhood={hasChosenNeighborhood}
          onSelectNeighborhood={onSelectNeighborhoodId}
          onOpenNeighborhoodModal={onOpenNeighborhoodModal}
          onAlterarDados={(dados) => {
            setCustomerName(dados.nome);
            setCustomerPhone(dados.whatsapp);
            setStreetAddress(dados.enderecoNumero);
            setReferencePoint(dados.referencia);
          }}
        />

        {/* 3. Pagamento e Observações */}
        <section
          aria-label="Pagamento e Observações"
          className="bg-white dark:bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-[0_2px_12px_rgba(31,23,19,0.03)] border border-[#EADFCF] dark:border-[var(--saboro-border)] space-y-3.5"
        >
          <h2 className="text-[15px] font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] tracking-tight">
            Pagamento e Observações
          </h2>

          {/* 3 Botões de Pagamento */}
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Forma de pagamento">
            {[
              { id: 'PIX' as PaymentMethod, label: 'PIX', icon: QrCode },
              { id: 'Cartão' as PaymentMethod, label: 'Cartão', icon: CreditCard },
              { id: 'Dinheiro' as PaymentMethod, label: 'Dinheiro', icon: Banknote },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = paymentMethod === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPaymentMethod(opt.id)}
                  className={`min-h-[52px] px-2 py-2.5 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 text-xs font-extrabold transition active:scale-[0.98] ${
                    active
                      ? 'border-[#D71920] bg-[#FFF0F0] dark:bg-red-950/35 text-[#D71920] dark:text-red-300 shadow-xs'
                      : 'border-[#EADFCF] dark:border-[var(--saboro-border)] bg-[#FFF7EC]/60 dark:bg-[var(--saboro-surface-alt)] text-[#5C4E45] dark:text-[var(--saboro-muted)] hover:border-[#D71920]/40'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Detalhes do método ativo */}
          {paymentMethod === 'PIX' && (
            <div className="rounded-2xl bg-[#FFF7EC]/80 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#6F6259] dark:text-[var(--saboro-muted)]">
                  Chave PIX · Aprovação rápida
                </p>
                <p className="text-xs font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] truncate mt-0.5">
                  pagamento@saboro.app
                </p>
              </div>
              <button
                type="button"
                onClick={() => onCopyText('pagamento@saboro.app', 'Chave PIX copiada!')}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#1E9E55] hover:bg-[#178446] text-white text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 active:scale-95 transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar</span>
              </button>
            </div>
          )}

          {paymentMethod === 'Cartão' && (
            <div className="flex items-center gap-2">
              {(['Crédito', 'Débito'] as CardSubType[]).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setCardSubType(sub)}
                  className={`flex-1 min-h-[42px] py-2 px-3 rounded-2xl border-2 text-xs font-extrabold transition ${
                    cardSubType === sub
                      ? 'border-[#D71920] bg-[#FFF0F0] dark:bg-red-950/35 text-[#D71920]'
                      : 'border-[#EADFCF] dark:border-[var(--saboro-border)] bg-[#FFF7EC]/60 dark:bg-[var(--saboro-surface-alt)] text-[#5C4E45] dark:text-[var(--saboro-text)]'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          )}

          {paymentMethod === 'Dinheiro' && (
            <div className="rounded-2xl bg-[#FFF7EC]/80 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="checkout-troco"
                  className="text-xs font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)]"
                >
                  Troco para quanto?
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setNeedChange((prev) => !prev);
                    if (needChange) setChangeForInput('');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    !needChange
                      ? 'bg-[#D71920] border-[#D71920] text-white'
                      : 'bg-white dark:bg-[var(--saboro-surface)] border-[#EADFCF] dark:border-[var(--saboro-border)] text-[#6F6259] dark:text-[var(--saboro-muted)]'
                  }`}
                >
                  Não preciso de troco
                </button>
              </div>

              {needChange && (
                <div>
                  <input
                    id="checkout-troco"
                    type="text"
                    inputMode="numeric"
                    value={changeForInput}
                    onChange={(e) => setChangeForInput(maskCurrencyInput(e.target.value))}
                    placeholder="Ex: R$ 50,00"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-[var(--saboro-surface)] border border-[#EADFCF] dark:border-[var(--saboro-border)] focus:border-[#D71920] text-base sm:text-xs font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] outline-none tabular-nums"
                  />
                  {changeForInput.trim() && (
                    <p
                      className={`text-[11px] font-bold mt-1.5 tabular-nums ${
                        changeForValue > total ? 'text-[#1E9E55]' : 'text-[#D71920]'
                      }`}
                    >
                      {changeForValue > total
                        ? `Troco que o entregador vai levar: ${formatBRL(changeReturn)}`
                        : `Informe um valor maior que ${formatBRL(total)}`}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Observações opcionais */}
          <div className="space-y-1 pt-0.5">
            <label
              className="block text-[11px] font-bold text-[#6F6259] dark:text-[var(--saboro-muted)] pl-1"
              htmlFor="entrega-observacoes"
            >
              Observações do pedido (opcional)
            </label>
            <input
              id="entrega-observacoes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Sem cebola, caprichar no molho..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-[#FFF7EC]/70 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] focus:border-[#D71920] focus:bg-white dark:focus:bg-[var(--saboro-surface)] text-base sm:text-[13px] font-medium text-[#1F1713] dark:text-[var(--saboro-text)] placeholder:text-[#8E7F74] outline-none transition"
            />
          </div>
        </section>
      </div>

      {/* Barra Inferior Fixa com CTA Verde #1E9E55 */}
      <div className="bg-white/95 dark:bg-[var(--saboro-surface)]/95 backdrop-blur-md border-t border-[#EADFCF] dark:border-[var(--saboro-border)] px-4 pt-3 pb-[calc(14px+env(safe-area-inset-bottom,0px))] shrink-0 shadow-[0_-6px_20px_rgba(31,23,19,0.06)]">
        {isDemoRestaurant && (
          <div className="mb-2.5 px-3 py-2 rounded-xl bg-[#FFF4DC] border border-[#E5B85C] text-[11px] font-extrabold text-[#7A4300] text-center">
            DEMONSTRAÇÃO · Esta empresa não aceita pedidos nem pagamentos reais.
          </div>
        )}
        <button
          type="button"
          disabled={isDemoRestaurant}
          onClick={handleConfirmOrder}
          className="w-full min-h-[54px] py-2.5 px-4 rounded-2xl bg-[#1E9E55] hover:bg-[#178446] active:scale-[0.98] transition text-white font-extrabold shadow-lg shadow-[#1E9E55]/25 flex items-center justify-between gap-3 disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-[#8E7F74]"
        >
          <div className="flex items-center gap-2.5 min-w-0 text-left">
            <svg
              className="w-5 h-5 fill-current shrink-0"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824z" />
            </svg>
            <div className="min-w-0">
              <p className="text-sm leading-tight truncate">Enviar Pedido no WhatsApp</p>
              <p className="text-[11px] font-semibold text-white/90 flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3 shrink-0" />
                <span>{estimatedTimeLabel}</span>
              </p>
            </div>
          </div>

          <span className="bg-black/15 px-3 py-1.5 rounded-xl text-xs font-extrabold tabular-nums shrink-0">
            {formatBRL(total)}
          </span>
        </button>
      </div>
    </div>
  );
};
