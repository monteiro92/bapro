import React, { useMemo, useState } from 'react';
import { formatBRL, getEffectiveDeliveryFee } from '../data/saboroData';
import { FormularioEntregaSaboro } from './FormularioEntregaSaboro';
import {
  CardSubType,
  CartState,
  Coupon,
  Neighborhood,
  OrderRecord,
  PaymentMethod,
  Restaurant,
} from '../types/saboro';

interface CheckoutOverlayProps {
  isOpen: boolean;
  cart: CartState;
  stores: Restaurant[];
  coupons: Coupon[];
  neighborhood: Neighborhood;
  hasChosenNeighborhood?: boolean;
  activeCoupon: Coupon | null;
  onClose: () => void;
  onUpdateQty: (itemId: string, delta: number) => void;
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
  hasChosenNeighborhood = true,
  activeCoupon,
  onClose,
  onUpdateQty,
  onOpenNeighborhoodModal,
  onOpenCouponsTab,
  onCopyText,
  onOrderConfirmed,
  onGoToOrders,
  onToast,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [needChange, setNeedChange] = useState(false);
  const [changeForInput, setChangeForInput] = useState('R$ 100,00');
  const [cardSubType, setCardSubType] = useState<CardSubType>('Crédito');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  const restaurant = useMemo(
    () => stores.find((r) => r.id === cart.restaurantId) || stores[0],
    [stores, cart.restaurantId]
  );

  const subtotal = useMemo(
    () => cart.items.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart.items]
  );

  const deliveryFee = getEffectiveDeliveryFee(restaurant, neighborhood);

  const couponEligibility = useMemo(() => {
    if (!activeCoupon || cart.items.length === 0) {
      return { applied: false, discount: 0, reason: '' };
    }
    if (activeCoupon.restaurantId !== 'all' && activeCoupon.restaurantId !== restaurant.id) {
      return {
        applied: false,
        discount: 0,
        reason: `Cupom ${activeCoupon.code} válido apenas para ${activeCoupon.storeTitle}`,
      };
    }
    if (subtotal < activeCoupon.minOrder) {
      return {
        applied: false,
        discount: 0,
        reason: `Mínimo de ${formatBRL(activeCoupon.minOrder)} para usar ${activeCoupon.code}`,
      };
    }
    const discount =
      activeCoupon.type === 'percent'
        ? (subtotal * activeCoupon.value) / 100
        : Math.min(activeCoupon.value, subtotal);
    return { applied: true, discount, reason: '' };
  }, [activeCoupon, cart.items.length, restaurant.id, subtotal]);

  const total = Math.max(0, subtotal - couponEligibility.discount + deliveryFee);

  const changeForValue = parseCurrencyBRL(changeForInput);
  const changeReturn = needChange ? Math.max(0, changeForValue - total) : 0;

  const paymentSummaryText = useMemo(() => {
    if (paymentMethod === 'PIX') return 'PIX (Chave: pagamento@saboro.app)';
    if (paymentMethod === 'Cartão') return `Cartão na Entrega (${cardSubType})`;
    if (!needChange) return 'Dinheiro (Não precisa de troco)';
    if (changeForValue > total) {
      return `Dinheiro (Troco para ${formatBRL(changeForValue)} • Levar ${formatBRL(changeReturn)})`;
    }
    return `Dinheiro (Troco para ${changeForInput || 'combinar'})`;
  }, [paymentMethod, cardSubType, needChange, changeForValue, total, changeReturn, changeForInput]);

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
      `🏪 *Loja:* ${restaurant.name}`,
      ``,
      `📋 *Itens do Pedido:*`,
      itemLines || '• Sacola vazia',
      ``,
      `💵 *Subtotal:* ${formatBRL(subtotal)}`,
    ];

    if (couponEligibility.applied && activeCoupon) {
      lines.push(`🎟️ *Desconto (${activeCoupon.code}):* -${formatBRL(couponEligibility.discount)}`);
    }

    lines.push(
      `🛵 *Entrega (${neighborhood.label}):* ${deliveryFee === 0 ? 'Grátis' : formatBRL(deliveryFee)}`,
      `✅ *Total a Pagar:* ${formatBRL(total)}`,
      ``,
      `👤 *Cliente:* ${customerName.trim() || 'Não informado'}`,
      `📱 *WhatsApp:* ${customerPhone.trim() || 'Não informado'}`,
      `📍 *Endereço:* ${address.trim() || 'Não informado'} (${neighborhood.cityState})`,
      `💳 *Pagamento:* ${paymentSummaryText}`
    );

    if (notes.trim()) {
      lines.push(`📝 *Observações:* ${notes.trim()}`);
    }

    return lines.join('\n');
  }, [
    cart.items,
    restaurant.name,
    subtotal,
    couponEligibility,
    activeCoupon,
    neighborhood,
    deliveryFee,
    total,
    customerName,
    customerPhone,
    address,
    paymentSummaryText,
    notes,
  ]);

  const whatsappUrl = useMemo(() => {
    return `https://wa.me/${restaurant.whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`;
  }, [restaurant.whatsappNumber, whatsappMessage]);

  if (!isOpen && !confirmedOrder) return null;

  const handleConfirmOrder = () => {
    if (cart.items.length === 0) {
      onToast('Adicione pelo menos 1 item na sacola!');
      return;
    }
    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length < 10 || !address.trim()) {
      onToast('Preencha nome, WhatsApp e endereço completo.');
      return;
    }
    if (paymentMethod === 'Dinheiro' && needChange && changeForValue <= total) {
      onToast('Informe um valor para troco maior que o total.');
      return;
    }

    const orderNum = `SB-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder: OrderRecord = {
      id: orderNum,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      items: [...cart.items],
      subtotal,
      discount: couponEligibility.discount,
      deliveryFee,
      total,
      neighborhood: neighborhood.label,
      address: address.trim(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      paymentLabel: paymentSummaryText,
      whatsappMessage,
      whatsappUrl,
      createdAt: 'Agora mesmo',
      status: 'recebido',
      couponCode: couponEligibility.applied ? activeCoupon?.code : undefined,
    };

    onOrderConfirmed(newOrder);
    setConfirmedOrder(newOrder);
  };

  // Tela de Confirmação após Enviar Pedido
  if (confirmedOrder) {
    return (
      <div className="fixed inset-0 mx-auto w-full max-w-[480px] md:max-w-[560px] md:my-6 md:rounded-3xl bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] z-50 flex flex-col overflow-y-auto no-scrollbar px-5 pt-8 pb-8 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4 shadow-inner">
            <svg className="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 rounded-full">
            Pedido #{confirmedOrder.id} registrado
          </span>
          <h2 className="text-2xl font-extrabold text-[var(--saboro-text)] mt-3 leading-tight">
            Pronto para enviar no WhatsApp!
          </h2>
          <p className="text-xs text-[var(--saboro-muted)] mt-1.5 max-w-xs leading-relaxed">
            Seu pedido em <strong className="text-[var(--saboro-text)]">{confirmedOrder.restaurantName}</strong> foi salvo em Meus Pedidos. Toque abaixo para abrir a conversa com o restaurante.
          </p>
        </div>

        {/* Resumo Compacto */}
        <div className="mt-5 p-4 rounded-2xl bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] space-y-2 text-xs">
          <div className="flex items-center justify-between font-bold text-[var(--saboro-muted)]">
            <span>Total do pedido</span>
            <span className="text-base font-extrabold text-[var(--saboro-text)] tabular-nums">
              {formatBRL(confirmedOrder.total)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[var(--saboro-muted)]">
            <span>Pagamento</span>
            <span className="font-bold text-[var(--saboro-text)] text-right">{confirmedOrder.paymentLabel}</span>
          </div>
          <div className="flex items-center justify-between text-[var(--saboro-muted)]">
            <span>Entrega</span>
            <span className="font-semibold text-[var(--saboro-text)] text-right truncate max-w-[60%]">
              {confirmedOrder.address}
            </span>
          </div>
        </div>

        {/* Prévia da Mensagem */}
        <div className="mt-4 bg-[#ECE5DD] dark:bg-[#1F2C34] p-3 rounded-2xl">
          <div className="bg-[#DCF8C6] dark:bg-[#005C4B] text-gray-900 dark:text-white p-3 rounded-2xl rounded-tr-none text-[11px] leading-relaxed whitespace-pre-line font-medium">
            {confirmedOrder.whatsappMessage}
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <a
            href={confirmedOrder.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-5 rounded-2xl bg-[#25D366] hover:bg-[#1EBE5D] active:scale-[0.98] transition text-white font-extrabold text-sm shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 min-h-[48px]"
          >
            <span>Abrir WhatsApp do Restaurante</span>
          </a>

          <button
            type="button"
            onClick={() => onCopyText(confirmedOrder.whatsappMessage, 'Mensagem do pedido copiada!')}
            className="w-full py-3 px-4 rounded-2xl bg-[var(--saboro-surface-alt)] hover:brightness-95 text-[var(--saboro-text)] font-extrabold text-xs transition min-h-[44px]"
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
            className="w-full py-3 px-4 rounded-2xl bg-[var(--saboro-red)] hover:brightness-95 text-white font-extrabold text-xs transition min-h-[44px]"
          >
            Acompanhar em Meus Pedidos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 mx-auto w-full max-w-[480px] md:max-w-[600px] md:my-4 md:rounded-3xl bg-[var(--saboro-bg)] text-[var(--saboro-text)] border border-[var(--saboro-border)] z-50 flex flex-col overflow-hidden shadow-2xl">
      {/* Cabeçalho */}
      <header className="bg-[var(--saboro-surface)] px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-3.5 border-b border-[var(--saboro-border)] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Voltar"
          className="w-10 h-10 rounded-full bg-[var(--saboro-surface-alt)] hover:brightness-95 text-[var(--saboro-text)] flex items-center justify-center font-extrabold text-sm active:scale-90 transition"
        >
          &lt;
        </button>
        <div className="text-center">
          <h2 className="text-base font-extrabold text-[var(--saboro-text)] leading-none">Finalizar Compra</h2>
          <p className="text-[11px] text-[var(--saboro-muted)] font-semibold mt-0.5">{restaurant.name}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenCouponsTab();
          }}
          className="px-3 py-2 rounded-full bg-red-50 dark:bg-red-950/45 text-[var(--saboro-red)] text-[11px] font-extrabold active:scale-95 transition min-h-[38px]"
        >
          🎟️ Cupom
        </button>
      </header>

      {/* Conteúdo Rolável */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 pt-4 pb-28 space-y-4">
        {/* 1. Resumo da Sacola */}
        <div className="bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-sm border border-[var(--saboro-border)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-[var(--saboro-text)]">Resumo da Sacola</h3>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-extrabold text-[var(--saboro-red)] hover:underline"
            >
              + Adicionar itens
            </button>
          </div>

          {cart.items.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-bold text-[var(--saboro-muted)]">Sua sacola está vazia</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-3 px-4 py-2 rounded-full bg-[var(--saboro-red)] text-white text-xs font-extrabold"
              >
                Explorar cardápios
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {cart.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-[var(--saboro-border)] last:border-none"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-[var(--saboro-text)] truncate">{item.name}</p>
                      <p className="text-[11px] font-bold text-[var(--saboro-muted)] mt-0.5 tabular-nums">
                        {formatBRL(item.price)} un. • {formatBRL(item.price * item.qty)}
                      </p>
                      {item.notes && (
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5 leading-snug break-words">
                          Obs: {item.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 bg-[var(--saboro-surface-alt)] rounded-xl p-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.id, -1)}
                        className="w-7 h-7 rounded-lg bg-[var(--saboro-surface)] text-[var(--saboro-text)] font-extrabold text-xs flex items-center justify-center shadow-xs"
                      >
                        -
                      </button>
                      <span className="w-5 text-center text-xs font-extrabold text-[var(--saboro-text)] tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.id, 1)}
                        className="w-7 h-7 rounded-lg bg-[var(--saboro-red)] text-white font-extrabold text-xs flex items-center justify-center"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Aviso sobre cupom */}
              {activeCoupon && !couponEligibility.applied && couponEligibility.reason && (
                <div className="mt-3 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                  <span>{couponEligibility.reason}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCouponsTab();
                    }}
                    className="text-[var(--saboro-red)] font-extrabold shrink-0"
                  >
                    Trocar
                  </button>
                </div>
              )}

              {/* Totais */}
              <div className="mt-3 pt-3 border-t border-[var(--saboro-border)] space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-[var(--saboro-muted)]">
                  <span>Subtotal</span>
                  <span className="font-bold text-[var(--saboro-text)]">{formatBRL(subtotal)}</span>
                </div>
                {couponEligibility.applied && activeCoupon && (
                  <div className="flex justify-between text-[var(--saboro-green)] font-bold">
                    <span>Cupom {activeCoupon.code}</span>
                    <span>-{formatBRL(couponEligibility.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[var(--saboro-muted)]">
                  <span>Taxa de entrega ({neighborhood.label})</span>
                  <span className="font-bold text-[var(--saboro-green)]">
                    {deliveryFee === 0 ? 'Grátis' : formatBRL(deliveryFee)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-[var(--saboro-text)] pt-1.5 border-t border-[var(--saboro-border)]">
                  <span>Total</span>
                  <span>{formatBRL(total)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* 2. Entrega e Dados do Cliente */}
        <div className="space-y-3">
          <FormularioEntregaSaboro
            dadosIniciais={{
              nome: customerName,
              whatsapp: customerPhone,
              bairroCidade: hasChosenNeighborhood ? neighborhood.label : '',
              enderecoNumero: address,
            }}
            onOpenNeighborhoodModal={onOpenNeighborhoodModal}
            onAlterarDados={(dados) => {
              setCustomerName(dados.nome);
              setCustomerPhone(dados.whatsapp);
              setAddress(
                [dados.enderecoNumero.trim(), dados.referencia.trim()]
                  .filter(Boolean)
                  .join(' - ')
              );
            }}
          />
          <div className="bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-sm border border-[var(--saboro-border)]">
            <label className="block text-[11px] font-bold text-[var(--saboro-muted)] mb-1" htmlFor="entrega-observacoes">
              Observações do pedido (opcional)
            </label>
            <input
              id="entrega-observacoes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Sem cebola, caprichar no molho..."
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] text-xs font-semibold text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)]/75 focus:outline-none focus:border-[var(--saboro-red)]"
            />
          </div>
        </div>

        {/* 3. Forma de Pagamento */}
        <div className="bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-sm border border-[var(--saboro-border)]">
          <h3 className="text-sm font-extrabold text-[var(--saboro-text)] mb-3">Forma de Pagamento</h3>
          <div className="space-y-2.5">
            {/* PIX */}
            <div
              onClick={() => setPaymentMethod('PIX')}
              className={`p-3.5 rounded-2xl border-2 cursor-pointer transition ${
                paymentMethod === 'PIX'
                  ? 'border-[var(--saboro-red)] bg-red-50/40 dark:bg-red-950/25'
                  : 'border-[var(--saboro-border)] bg-[var(--saboro-surface)] hover:border-[var(--saboro-muted)]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-lg font-extrabold shrink-0">
                    ❖
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-extrabold text-[var(--saboro-text)]">PIX</p>
                      <span className="bg-emerald-500 text-white text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase">
                        Aprovação rápida
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--saboro-muted)] mt-0.5">
                      Copie a chave PIX agora ou receba no WhatsApp
                    </p>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    paymentMethod === 'PIX' ? 'border-[var(--saboro-red)]' : 'border-[var(--saboro-border)]'
                  }`}
                >
                  {paymentMethod === 'PIX' && <div className="w-2.5 h-2.5 rounded-full bg-[var(--saboro-red)]" />}
                </div>
              </div>

              {paymentMethod === 'PIX' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-3 pt-2.5 border-t border-red-100 dark:border-red-900/40 flex items-center justify-between gap-2 bg-[var(--saboro-surface)] px-3 py-2 rounded-xl border border-[var(--saboro-border)]"
                >
                  <div className="truncate">
                    <p className="text-[10px] font-bold text-[var(--saboro-muted)] uppercase">Chave PIX Oficial</p>
                    <p className="text-xs font-extrabold text-[var(--saboro-text)] truncate">
                      pagamento@saboro.app
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCopyText('pagamento@saboro.app', 'Chave PIX copiada!')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold shrink-0 active:scale-95 transition"
                  >
                    Copiar Chave
                  </button>
                </div>
              )}
            </div>

            {/* Dinheiro */}
            <div
              onClick={() => setPaymentMethod('Dinheiro')}
              className={`p-3.5 rounded-2xl border-2 cursor-pointer transition ${
                paymentMethod === 'Dinheiro'
                  ? 'border-[var(--saboro-red)] bg-red-50/40 dark:bg-red-950/25'
                  : 'border-[var(--saboro-border)] bg-[var(--saboro-surface)] hover:border-[var(--saboro-muted)]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center text-lg shrink-0">
                    💵
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[var(--saboro-text)]">Dinheiro</p>
                    <p className="text-[11px] text-[var(--saboro-muted)] mt-0.5">Pagamento em espécie na entrega</p>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    paymentMethod === 'Dinheiro' ? 'border-[var(--saboro-red)]' : 'border-[var(--saboro-border)]'
                  }`}
                >
                  {paymentMethod === 'Dinheiro' && (
                    <div className="w-2.5 h-2.5 rounded-full bg-[var(--saboro-red)]" />
                  )}
                </div>
              </div>

              {paymentMethod === 'Dinheiro' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-3 pt-3 border-t border-[var(--saboro-border)] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--saboro-text)]">Precisa de troco?</span>
                    <div className="flex items-center gap-1.5 bg-[var(--saboro-surface-alt)] p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setNeedChange(false)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${
                          !needChange ? 'bg-[var(--saboro-surface)] text-[var(--saboro-text)] shadow-xs' : 'text-[var(--saboro-muted)]'
                        }`}
                      >
                        Não preciso
                      </button>
                      <button
                        type="button"
                        onClick={() => setNeedChange(true)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${
                          needChange ? 'bg-[var(--saboro-surface)] text-[var(--saboro-text)] shadow-xs' : 'text-[var(--saboro-muted)]'
                        }`}
                      >
                        Sim, troco
                      </button>
                    </div>
                  </div>

                  {needChange && (
                    <div>
                      <label className="block text-[11px] font-bold text-[var(--saboro-muted)] mb-1">
                        Vai pagar com qual nota/valor?
                      </label>
                      <input
                        type="text"
                        value={changeForInput}
                        onChange={(e) => setChangeForInput(maskCurrencyInput(e.target.value))}
                        placeholder="R$ 50,00"
                        className="w-full px-3.5 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 text-xs font-extrabold text-[var(--saboro-text)] focus:outline-none focus:border-[var(--saboro-red)] tabular-nums"
                      />
                      <p className="text-[11px] font-extrabold text-[var(--saboro-green)] mt-1.5 tabular-nums">
                        {changeForValue > total
                          ? `Troco que o entregador vai levar: ${formatBRL(changeReturn)}`
                          : 'Informe um valor maior que o total do pedido'}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Cartão na Entrega */}
            <div
              onClick={() => setPaymentMethod('Cartão')}
              className={`p-3.5 rounded-2xl border-2 cursor-pointer transition ${
                paymentMethod === 'Cartão'
                  ? 'border-[var(--saboro-red)] bg-red-50/40 dark:bg-red-950/25'
                  : 'border-[var(--saboro-border)] bg-[var(--saboro-surface)] hover:border-[var(--saboro-muted)]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center text-lg shrink-0">
                    💳
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[var(--saboro-text)]">Cartão na Entrega</p>
                    <p className="text-[11px] text-[var(--saboro-muted)] mt-0.5">
                      Maquininha levada pelo entregador
                    </p>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    paymentMethod === 'Cartão' ? 'border-[var(--saboro-red)]' : 'border-[var(--saboro-border)]'
                  }`}
                >
                  {paymentMethod === 'Cartão' && (
                    <div className="w-2.5 h-2.5 rounded-full bg-[var(--saboro-red)]" />
                  )}
                </div>
              </div>

              {paymentMethod === 'Cartão' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-3 pt-3 border-t border-[var(--saboro-border)] flex items-center gap-2"
                >
                  {(['Crédito', 'Débito'] as CardSubType[]).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setCardSubType(sub)}
                      className={`flex-1 py-2 rounded-xl border-2 text-xs font-extrabold transition ${
                        cardSubType === sub
                          ? 'border-[var(--saboro-red)] bg-red-50 dark:bg-red-950/40 text-[var(--saboro-red)]'
                          : 'border-[var(--saboro-border)] bg-[var(--saboro-surface-alt)] text-[var(--saboro-text)]'
                      }`}
                    >
                      💳 {sub}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. Pré-visualização ao Vivo da Mensagem do WhatsApp */}
        <div className="bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-sm border border-[var(--saboro-border)]">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-extrabold text-[var(--saboro-text)]">Prévia da Mensagem no WhatsApp</h3>
            <span className="text-[10px] font-bold text-[var(--saboro-green)] bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
              Pronta para envio
            </span>
          </div>
          <div className="bg-[#ECE5DD] dark:bg-[#1F2C34] p-3 rounded-2xl">
            <div className="bg-[#DCF8C6] dark:bg-[#005C4B] text-gray-900 dark:text-white p-3 rounded-2xl rounded-tr-none text-[11px] leading-relaxed whitespace-pre-line font-medium shadow-xs">
              {whatsappMessage}
            </div>
          </div>
        </div>

        {/* Sugestões de Cupons Disponíveis */}
        {!activeCoupon && (
          <div className="bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-sm border border-[var(--saboro-border)]">
            <p className="text-xs font-extrabold text-[var(--saboro-text)] mb-2">Tem cupom disponível!</p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-[var(--saboro-muted)]">
                {coupons.find(
                  (c) =>
                    c.active !== false &&
                    (c.restaurantId === restaurant.id || c.restaurantId === 'all')
                )?.description || 'Ative um cupom para economizar.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCouponsTab();
                }}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/45 text-[var(--saboro-red)] text-xs font-extrabold"
              >
                Escolher
              </button>
            </div>
          </div>
        )}
        {/* Acesso rápido ao histórico de pedidos */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToOrders();
            }}
            className="text-xs font-extrabold text-[var(--saboro-muted)] hover:text-[var(--saboro-red)] py-1.5 px-3 rounded-full transition"
          >
            Acompanhar pedidos anteriores →
          </button>
        </div>
      </div>

      {/* Barra Inferior Fixa com Botão Verde WhatsApp */}
      <div className="bg-[var(--saboro-surface)] border-t border-[var(--saboro-border)] px-4 py-3.5 shrink-0 shadow-[0_-6px_20px_rgba(0,0,0,0.06)]">
        <button
          type="button"
          onClick={handleConfirmOrder}
          className="w-full py-3.5 px-5 rounded-2xl bg-[#25D366] hover:bg-[#1EBE5D] active:scale-[0.98] transition text-white font-extrabold text-sm shadow-lg shadow-emerald-500/30 flex items-center justify-between min-h-[48px]"
        >
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824z" />
            </svg>
            <span>Enviar Pedido no WhatsApp</span>
          </div>
          <span className="bg-black/15 px-2.5 py-1 rounded-xl text-xs font-extrabold tabular-nums">
            {formatBRL(total)}
          </span>
        </button>
      </div>
    </div>
  );
};
