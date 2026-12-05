import React, { useState } from 'react';
import { Minus, Plus, Ticket, X } from 'lucide-react';
import { formatBRL, getMenuItemFallbackImage, resolveMenuItemImage } from '../data/saboroData';
import { CartState, Coupon, MenuItem, Restaurant } from '../types/saboro';
import { StoreAvatarBadge } from './StoreAvatarBadge';

interface RestaurantMenuSheetProps {
  restaurant: Restaurant | null;
  cart: CartState;
  effectiveDeliveryFee?: number;
  storeCoupons?: Coupon[];
  activeCouponId?: string | null;
  onActivateCoupon?: (couponId: string, clientX?: number, clientY?: number) => void;
  onClose: () => void;
  onAddItem: (
    restaurant: Restaurant,
    item: MenuItem,
    replaceCart?: boolean,
    quantity?: number,
    notes?: string
  ) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onOpenCheckout: () => void;
}

interface PendingReplacePayload {
  item: MenuItem;
  qty: number;
  notes?: string;
}

export const RestaurantMenuSheet: React.FC<RestaurantMenuSheetProps> = ({
  restaurant,
  cart,
  effectiveDeliveryFee,
  storeCoupons = [],
  activeCouponId = null,
  onActivateCoupon,
  onClose,
  onAddItem,
  onUpdateQty,
  onOpenCheckout,
}) => {
  const [pendingReplace, setPendingReplace] = useState<PendingReplacePayload | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<MenuItem | null>(null);
  const [detailQty, setDetailQty] = useState(1);
  const [detailNotes, setDetailNotes] = useState('');

  if (!restaurant) return null;

  const isDifferentRestaurant =
    cart.restaurantId !== null && cart.restaurantId !== restaurant.id && cart.items.length > 0;

  const totalQty = cart.items.reduce((acc, i) => acc + i.qty, 0);
  const totalValue = cart.items.reduce((acc, i) => acc + i.price * i.qty, 0);

  const getItemQty = (itemId: string) => {
    if (cart.restaurantId !== restaurant.id) return 0;
    return cart.items.find((i) => i.id === itemId)?.qty || 0;
  };

  const handleAddClick = (item: MenuItem, qty = 1, notes = '') => {
    if (isDifferentRestaurant) {
      setPendingReplace({ item, qty, notes });
      setSelectedProduct(null);
      return;
    }
    onAddItem(restaurant, item, false, qty, notes);
    setSelectedProduct(null);
  };

  const openProductDetail = (item: MenuItem) => {
    const existing = cart.restaurantId === restaurant.id
      ? cart.items.find((i) => i.id === item.id)
      : undefined;
    setDetailQty(1);
    setDetailNotes(existing?.notes || '');
    setSelectedProduct(item);
  };

  const closeProductDetail = () => {
    setSelectedProduct(null);
  };

  const isStoreAvailableForOrders = !restaurant.bloqueada && restaurant.isOpen;

  const selectedCanOrder = selectedProduct
    ? isStoreAvailableForOrders && selectedProduct.available !== false
    : false;

  const exclusiveStoreCoupons = storeCoupons.filter(
    (c) => c.active !== false && c.restaurantId === restaurant.id && c.isPopup !== true
  );

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Cardápio de ${restaurant.name}`}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] md:max-w-[520px] bg-white dark:bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-3xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
      >
        <div className="px-5 pt-5 shrink-0">

          {/* Cabeçalho do Restaurante */}
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--saboro-border)]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[22px] font-extrabold text-[var(--saboro-text)] leading-tight truncate">
                  {restaurant.name}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--saboro-muted)] mt-1 tabular-nums">
                <span className="text-amber-500">★</span>
                <span className="font-bold text-[var(--saboro-text)]">{restaurant.rating.toFixed(1)}</span>
                <span aria-hidden="true">•</span>
                <span>
                  Entrega {(effectiveDeliveryFee ?? restaurant.deliveryFee) === 0 ? 'Grátis' : formatBRL(effectiveDeliveryFee ?? restaurant.deliveryFee)}
                </span>
                <span aria-hidden="true">•</span>
                <span>{restaurant.eta}</span>
              </div>
            </div>
            <StoreAvatarBadge store={restaurant} size="lg" animated />
          </div>
        </div>

        {/* Aviso de troca de restaurante na sacola */}
        {pendingReplace && (
          <div className="mx-5 mt-3 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 shrink-0">
            <p className="text-xs font-extrabold text-[var(--saboro-text)]">
              Você já tem itens de outro restaurante na sacola.
            </p>
            <p className="text-[11px] text-[var(--saboro-muted)] mt-0.5">
              Deseja limpar a sacola atual e adicionar <strong>{pendingReplace.qty}x {pendingReplace.item.name}</strong>?
            </p>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={() => setPendingReplace(null)}
                className="flex-1 py-2 rounded-xl bg-[var(--saboro-surface)] border border-[var(--saboro-border)] text-xs font-bold text-[var(--saboro-text)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddItem(
                    restaurant,
                    pendingReplace.item,
                    true,
                    pendingReplace.qty,
                    pendingReplace.notes
                  );
                  setPendingReplace(null);
                }}
                className="flex-1 py-2 rounded-xl bg-[var(--saboro-red)] text-white text-xs font-extrabold"
              >
                Limpar e adicionar
              </button>
            </div>
          </div>
        )}

        {/* Aviso de loja bloqueada ou fechada */}
        {restaurant.bloqueada ? (
          <div className="mx-5 mt-3 p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs font-extrabold text-[var(--saboro-red)] shrink-0">
            Esta loja está temporariamente indisponível na plataforma.
          </div>
        ) : !restaurant.isOpen && (
          <div className="mx-5 mt-3 p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs font-extrabold text-[var(--saboro-red)] shrink-0">
            Loja fechada no momento. Aguarde a reabertura para fazer novos pedidos.
          </div>
        )}

        {/* Cupom Exclusivo desta Loja (visível somente nesta página) */}
        {exclusiveStoreCoupons.length > 0 && (
          <div className="mx-5 mt-3 space-y-2 shrink-0">
            {exclusiveStoreCoupons.map((coupon) => {
              const isSelected = activeCouponId === coupon.id;
              return (
                <div
                  key={coupon.id}
                  className="rounded-2xl p-3 bg-[#FFF7EC] border border-[#EADFCF] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#D71920] text-white flex items-center justify-center shrink-0">
                      <Ticket className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-extrabold text-[#D71920]">
                          {coupon.code}
                        </span>
                        <span className="text-xs font-extrabold text-[#1F1713]">
                          • {coupon.discountLabel} {coupon.discountSuffix}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6E5C52] truncate">
                        {coupon.conditionLabel} · Exclusivo desta loja
                      </p>
                    </div>
                  </div>
                  {onActivateCoupon && (
                    <button
                      type="button"
                      onClick={(e) => onActivateCoupon(coupon.id, e.clientX, e.clientY)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 transition ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#D71920] hover:bg-[#B8141A] text-white'
                      }`}
                    >
                      {isSelected ? 'Ativo ✓' : 'Usar cupom'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Lista de Pratos */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-3 pb-28 space-y-3">
          {restaurant.menu.length === 0 ? (
            <div className="py-8 text-center text-xs font-bold text-[var(--saboro-muted)]">
              Esta loja ainda está montando o cardápio.
            </div>
          ) : (
            restaurant.menu.map((item) => {
              const qty = getItemQty(item.id);
              const isAvailable = item.available !== false;
              const canOrder = isStoreAvailableForOrders && isAvailable;
              const imgSrc = resolveMenuItemImage(item, restaurant.category);
              const fallbackImg = getMenuItemFallbackImage(item, restaurant.category);

              return (
                <div
                  key={item.id}
                  onClick={() => openProductDetail(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openProductDetail(item);
                    }
                  }}
                  aria-label={`Ver detalhes de ${item.name}`}
                  className={`p-4 rounded-2xl bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] flex items-center justify-between gap-3 cursor-pointer hover:border-[#D92027]/40 active:scale-[0.99] transition ${
                    !isAvailable ? 'opacity-65' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[15px] font-bold text-[var(--saboro-text)] leading-snug">
                        {item.name}
                      </h3>
                      {item.tag && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                          {item.tag}
                        </span>
                      )}
                      {!isAvailable && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--saboro-border)] text-[var(--saboro-muted)] text-[10px] font-extrabold">
                          Esgotado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--saboro-muted)] leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                    <p className="text-[15px] font-black text-[var(--saboro-text)] pt-1 tabular-nums">
                      {formatBRL(item.price)}
                    </p>
                  </div>

                  <div className="w-[88px] shrink-0 flex flex-col items-center gap-2">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-[var(--saboro-placeholder)] border border-[var(--saboro-border)] shadow-sm">
                      <img
                        src={imgSrc}
                        alt={item.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (target.src !== fallbackImg) {
                            target.src = fallbackImg;
                          }
                        }}
                        className="w-20 h-20 rounded-xl object-cover"
                      />
                    </div>
                    {!canOrder ? (
                      <span
                        onClick={(e) => e.stopPropagation()}
                        className="w-full text-center px-2 py-2 rounded-lg bg-[var(--saboro-border)] text-[var(--saboro-muted)] text-[11px] font-extrabold"
                      >
                        {!restaurant.isOpen ? 'Fechada' : 'Esgotado'}
                      </span>
                    ) : qty === 0 ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddClick(item);
                        }}
                        className="w-full min-h-[36px] bg-[#D92027] hover:bg-[#B91C1C] text-white font-bold text-[11px] py-1.5 px-2.5 rounded-lg flex items-center justify-center gap-1 shadow-sm active:scale-95 transition"
                      >
                        <Plus className="w-3 h-3 shrink-0" />
                        <span>Adicionar</span>
                      </button>
                    ) : (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full flex items-center justify-between gap-1 bg-[var(--saboro-surface)] border border-[var(--saboro-border)] rounded-lg p-1 shadow-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, -1)}
                          aria-label={`Diminuir quantidade de ${item.name}`}
                          className="w-7 h-7 rounded-md bg-[var(--saboro-surface-alt)] hover:brightness-95 text-[var(--saboro-text)] font-extrabold flex items-center justify-center active:scale-90 transition"
                        >
                          -
                        </button>
                        <span className="text-xs font-extrabold text-[var(--saboro-text)] tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, 1)}
                          aria-label={`Aumentar quantidade de ${item.name}`}
                          className="w-7 h-7 rounded-md bg-[#D92027] text-white font-extrabold flex items-center justify-center active:scale-90 transition"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Rodapé Fixo Seguro com Botão Verde Finalizar Pedido */}
        {totalQty > 0 && (
          <div className="p-4 pb-6 bg-white/95 dark:bg-[var(--saboro-surface)]/95 backdrop-blur border-t border-[var(--saboro-border)] shrink-0 shadow-[0_-8px_24px_rgba(15,23,42,0.08)]">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCheckout();
              }}
              className="w-full min-h-[52px] py-3.5 px-4 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm flex items-center justify-between active:scale-[0.98] transition shadow-lg shadow-emerald-600/25"
            >
              <span className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-black/20 text-white text-xs font-extrabold flex items-center justify-center tabular-nums">
                  {totalQty}
                </span>
                <span>Finalizar Pedido</span>
              </span>
              <span className="font-black text-white tabular-nums">{formatBRL(totalValue)}</span>
            </button>
          </div>
        )}
      </div>

      {/* Modal / Bottom Sheet Completo de 1 Produto */}
      {selectedProduct && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            closeProductDetail();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={selectedProduct.name}
          className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] bg-white dark:bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-3xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="overflow-y-auto no-scrollbar p-5 space-y-4">
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={closeProductDetail}
                  aria-label="Fechar detalhes do produto"
                  className="w-8 h-8 rounded-full bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] flex items-center justify-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative overflow-hidden rounded-2xl bg-[var(--saboro-placeholder)] border border-[var(--saboro-border)]">
                <img
                  src={resolveMenuItemImage(selectedProduct, restaurant.category)}
                  alt={selectedProduct.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget;
                    const fallback = getMenuItemFallbackImage(selectedProduct, restaurant.category);
                    if (target.src !== fallback) {
                      target.src = fallback;
                    }
                  }}
                  className="w-full h-52 object-cover rounded-2xl"
                />
                {selectedProduct.tag && (
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-sm text-amber-300 text-[11px] font-extrabold">
                    {selectedProduct.tag}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-xl font-extrabold text-[var(--saboro-text)] leading-snug">
                    {selectedProduct.name}
                  </h3>
                </div>
                <p className="text-lg font-black text-[#D92027] tabular-nums">
                  {formatBRL(selectedProduct.price)}
                </p>
                <p className="text-sm text-[var(--saboro-muted)] leading-relaxed">
                  {selectedProduct.description}
                </p>
              </div>

              <div className="pt-1">
                <label
                  htmlFor="produto-observacao"
                  className="block text-xs font-extrabold text-[var(--saboro-text)] mb-1.5"
                >
                  Alguma observação?
                </label>
                <textarea
                  id="produto-observacao"
                  rows={3}
                  value={detailNotes}
                  onChange={(e) => setDetailNotes(e.target.value)}
                  maxLength={180}
                  placeholder="Alguma observação? (ex: sem cebola, maionese à parte, ponto da carne)"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] text-sm text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)]/80 resize-none focus:outline-none focus:border-[#D92027]"
                />
              </div>
            </div>

            <div className="p-4 pb-6 bg-[var(--saboro-surface)] border-t border-[var(--saboro-border)] flex items-center gap-3 shrink-0 shadow-[0_-8px_24px_rgba(15,23,42,0.08)]">
              <div className="flex items-center gap-2 bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] rounded-2xl p-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!selectedCanOrder || detailQty <= 1}
                  onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                  aria-label="Diminuir quantidade"
                  className="w-9 h-9 rounded-xl bg-[var(--saboro-surface)] text-[var(--saboro-text)] font-extrabold flex items-center justify-center disabled:opacity-40 active:scale-90 transition"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-7 text-center text-sm font-black text-[var(--saboro-text)] tabular-nums">
                  {detailQty}
                </span>
                <button
                  type="button"
                  disabled={!selectedCanOrder}
                  onClick={() => setDetailQty((q) => Math.min(20, q + 1))}
                  aria-label="Aumentar quantidade"
                  className="w-9 h-9 rounded-xl bg-[#D92027] text-white font-extrabold flex items-center justify-center disabled:opacity-40 active:scale-90 transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!selectedCanOrder}
                onClick={() => handleAddClick(selectedProduct, detailQty, detailNotes)}
                className="flex-1 min-h-[50px] py-3 px-4 rounded-2xl bg-[#D92027] hover:bg-[#B91C1C] disabled:bg-gray-300 disabled:text-gray-600 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-red-600/20 active:scale-[0.98] transition tabular-nums"
              >
                {selectedCanOrder ? (
                  <span>Adicionar • {formatBRL(selectedProduct.price * detailQty)}</span>
                ) : (
                  <span>{!restaurant.isOpen ? 'Loja fechada' : 'Item esgotado'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

