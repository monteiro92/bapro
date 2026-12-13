import React, { useEffect, useState } from 'react';
import { Megaphone, Sparkles, Tag, Ticket, X } from 'lucide-react';
import type { Coupon, MenuItem } from '../../types/saboro';

interface QuickPromotionModalProps {
  open: boolean;
  productName: string;
  menuItem?: MenuItem;
  storeId: string;
  storeName: string;
  onClose: () => void;
  onApplyMenuOffer: (itemId: string, patch: { isOfferActive: boolean; offerPrice?: number; offerLabel?: string }) => void;
  onSaveStoreCoupon: (coupon: Coupon) => Promise<void> | void;
  onOpenTurbinar: () => void;
  onToast: (msg: string) => void;
}

export const QuickPromotionModal: React.FC<QuickPromotionModalProps> = ({
  open,
  productName,
  menuItem,
  storeId,
  storeName,
  onClose,
  onApplyMenuOffer,
  onSaveStoreCoupon,
  onOpenTurbinar,
  onToast,
}) => {
  const [offerPrice, setOfferPrice] = useState('');
  const [offerLabel, setOfferLabel] = useState('Oferta do dia');
  const [couponCode, setCouponCode] = useState('CAMPEAO10');
  const [couponDiscountPct, setCouponDiscountPct] = useState(10);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (menuItem) {
      const suggested = Math.max(1, Math.round(menuItem.price * 0.85 * 100) / 100);
      setOfferPrice(String(menuItem.offerPrice ?? suggested));
      setOfferLabel(menuItem.offerLabel || 'Oferta do dia');
    }
    const slug = productName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 6);
    setCouponCode(`${slug || 'SABORO'}10`);
  }, [open, menuItem, productName]);

  if (!open) return null;

  const handleActivateMenuOffer = () => {
    if (!menuItem) {
      onToast('Este item não está vinculado a um produto ativo do cardápio.');
      return;
    }
    const parsed = Number(offerPrice.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= menuItem.price) {
      onToast('Informe um preço promocional menor que o preço original.');
      return;
    }
    onApplyMenuOffer(menuItem.id, {
      isOfferActive: true,
      offerPrice: Math.round(parsed * 100) / 100,
      offerLabel: offerLabel.trim() || 'Oferta do dia',
    });
    onToast(`Oferta ativada para "${menuItem.name}".`);
    onClose();
  };

  const handleSaveCoupon = async () => {
    const cleanCode = couponCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
    if (cleanCode.length < 3) {
      onToast('Informe um código com pelo menos 3 caracteres.');
      return;
    }
    setSaving(true);
    try {
      await onSaveStoreCoupon({
        id: `store-${storeId}`,
        code: cleanCode,
        restaurantId: storeId,
        storeTitle: storeName,
        storeSub: `Especial ${productName}`.slice(0, 80),
        discountLabel: `${couponDiscountPct}%`,
        discountSuffix: 'OFF',
        conditionLabel: 'Válido na loja',
        description: `Desconto de ${couponDiscountPct}% para divulgar ${productName}.`,
        type: 'percent',
        value: couponDiscountPct,
        minOrder: 0,
        leftBg: '#C62F2B',
        accentText: 'text-[#C62F2B]',
        emoji: '🎟️',
        active: true,
        isPopup: false,
      });
      onToast(`Cupom ${cleanCode} ativado para ${storeName}.`);
      onClose();
    } catch {
      onToast('Não foi possível salvar o cupom agora.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Promover ${productName}`}
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#FDF6EC] border border-[#E9DCC8] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#C62F2B]">Promover produto</p>
            <h3 className="text-base font-extrabold text-[#1F1A17] mt-0.5">{productName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full bg-white border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action 1: Menu Offer */}
        <div className="rounded-2xl bg-white border border-[#E9DCC8] p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1F1A17]">
            <Tag className="h-4 w-4 text-[#C62F2B]" />
            <span>1. Preço promocional no cardápio</span>
          </div>
          {menuItem ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
                  <span>Preço oferta (orig. R$ {menuItem.price.toFixed(2).replace('.', ',')})</span>
                  <input
                    type="text"
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-[#FCF9F4] text-xs text-[#1F1A17] tabular-nums"
                  />
                </label>
                <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
                  <span>Selo da oferta</span>
                  <input
                    type="text"
                    maxLength={24}
                    value={offerLabel}
                    onChange={(e) => setOfferLabel(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-[#FCF9F4] text-xs text-[#1F1A17]"
                  />
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleActivateMenuOffer}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#C62F2B] hover:bg-[#A92420] text-white text-xs font-bold cursor-pointer"
                >
                  Ativar oferta no cardápio
                </button>
                {menuItem.isOfferActive && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyMenuOffer(menuItem.id, { isOfferActive: false });
                      onToast(`Oferta removida de "${menuItem.name}".`);
                      onClose();
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-[#D8C9B4] text-xs font-semibold text-[#5C4E44] hover:text-[#1F1A17] cursor-pointer"
                  >
                    Desativar
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-[#6B5D52]">
              Item histórico sem vínculo direto com produto ativo do cardápio.
            </p>
          )}
        </div>

        {/* Action 2: Store Coupon */}
        <div className="rounded-2xl bg-white border border-[#E9DCC8] p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1F1A17]">
            <Ticket className="h-4 w-4 text-emerald-700" />
            <span>2. Criar ou atualizar cupom da loja</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
              <span>Código do cupom</span>
              <input
                type="text"
                maxLength={20}
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-[#FCF9F4] text-xs font-mono text-[#1F1A17]"
              />
            </label>
            <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
              <span>Desconto (%)</span>
              <input
                type="number"
                min={5}
                max={60}
                value={couponDiscountPct}
                onChange={(e) =>
                  setCouponDiscountPct(Math.min(60, Math.max(5, Number(e.target.value) || 10)))
                }
                className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-[#FCF9F4] text-xs text-[#1F1A17] tabular-nums"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveCoupon}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Salvando cupom...' : 'Publicar cupom na loja'}
          </button>
        </div>

        {/* Action 3: Turbinar Paid Highlight */}
        <div className="rounded-2xl bg-white border border-[#E9DCC8] p-4 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#1F1A17] inline-flex items-center gap-1.5">
              <Megaphone className="h-4 w-4 text-[#EA580C]" />
              3. Destaque pago na Home (Turbinar)
            </p>
            <p className="text-xs text-[#6B5D52]">
              Anuncie este produto em Stories 48h ou Cards da página inicial.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenTurbinar();
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#D8C9B4] hover:border-[#C62F2B] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C62F2B]" />
            Ir para Turbinar
          </button>
        </div>
      </div>
    </div>
  );
};
