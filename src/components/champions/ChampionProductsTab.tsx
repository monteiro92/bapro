import React, { useState } from 'react';
import { AlertCircle, Flame, Megaphone, Trophy } from 'lucide-react';
import type { Coupon, MenuItem } from '../../types/saboro';
import { AnalyticsPeriod, StoreAnalyticsResult } from '../../hooks/useStoreAnalytics';
import { QuickPromotionModal } from './QuickPromotionModal';

interface ChampionProductsTabProps {
  storeId: string;
  storeName: string;
  analytics: StoreAnalyticsResult;
  period: AnalyticsPeriod;
  onChangePeriod: (period: AnalyticsPeriod) => void;
  onApplyMenuOffer: (itemId: string, patch: { isOfferActive: boolean; offerPrice?: number; offerLabel?: string }) => void;
  onSaveStoreCoupon: (coupon: Coupon) => Promise<void> | void;
  onOpenTurbinar: () => void;
  onToast: (msg: string) => void;
}

export const ChampionProductsTab: React.FC<ChampionProductsTabProps> = ({
  storeId,
  storeName,
  analytics,
  period,
  onChangePeriod,
  onApplyMenuOffer,
  onSaveStoreCoupon,
  onOpenTurbinar,
  onToast,
}) => {
  const [promoTarget, setPromoTarget] = useState<{ name: string; menuItem?: MenuItem } | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#1F1A17] inline-flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#C62F2B]" />
            Produtos Campeões
          </h2>
          <p className="text-xs text-[#6B5D52] mt-0.5">
            Ranking baseado em {analytics.orderCount} pedidos válidos (sem cancelados ou duplicados).
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF7F2] border border-[#E9DCC8]">
          {([
            ['7d', '7 dias'],
            ['30d', '30 dias'],
            ['all', 'Todo período'],
          ] as Array<[AnalyticsPeriod, string]>).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onChangePeriod(key)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                period === key
                  ? 'bg-[#C62F2B] text-white'
                  : 'text-[#5C4E44] hover:text-[#1F1A17]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Top 10 Mais Vendidos */}
      <section className="rounded-2xl border border-[#E9DCC8] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFE3D1]">
          <h3 className="text-sm font-bold text-[#1F1A17] inline-flex items-center gap-1.5">
            <Flame className="h-4 w-4 text-[#EA580C]" />
            Top 10 Mais Vendidos
          </h3>
          <span className="text-xs text-[#6B5D52] tabular-nums">
            Faturamento: R$ {analytics.totalRevenue.toFixed(2).replace('.', ',')}
          </span>
        </div>

        {analytics.topProducts.length === 0 ? (
          <div className="py-6 text-center space-y-1">
            <p className="text-sm font-semibold text-[#1F1A17]">Sem vendas registradas neste período</p>
            <p className="text-xs text-[#6B5D52]">
              Quando os pedidos entrarem no painel, os itens mais vendidos aparecerão aqui automaticamente.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F3ECE0]">
            {analytics.topProducts.map((item, idx) => (
              <div
                key={item.key}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-7 w-7 rounded-lg bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-extrabold text-[#C62F2B] flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1F1A17] truncate">
                      {item.name}
                      {item.menuItem?.isOfferActive && (
                        <span className="ml-2 text-xs font-semibold text-emerald-700">
                          · Oferta ativa
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[#6B5D52] tabular-nums">
                      {item.category} · {item.quantitySold} vendidos · {item.sharePct}% das saídas · R${' '}
                      {item.revenue.toFixed(2).replace('.', ',')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPromoTarget({ name: item.name, menuItem: item.menuItem })}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#DECDB6] hover:border-[#C62F2B] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Megaphone className="h-3.5 w-3.5 text-[#C62F2B]" />
                  Promover
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Precisam de Atenção */}
      <section className="rounded-2xl border border-[#E9DCC8] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFE3D1]">
          <h3 className="text-sm font-bold text-[#1F1A17] inline-flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            Precisam de Atenção
          </h3>
          <span className="text-xs text-[#6B5D52]">Itens do cardápio com menor giro</span>
        </div>

        {analytics.attentionProducts.length === 0 ? (
          <p className="text-xs text-[#6B5D52] py-3">
            Cadastre seus itens no cardápio para acompanhar quais produtos precisam de impulso.
          </p>
        ) : (
          <div className="divide-y divide-[#F3ECE0]">
            {analytics.attentionProducts.map((item) => (
              <div
                key={item.key}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1F1A17] truncate">{item.name}</p>
                  <p className="text-xs text-[#6B5D52] tabular-nums">
                    {item.category} · {item.quantitySold} vendas no período · Preço R${' '}
                    {(item.menuItem?.price || 0).toFixed(2).replace('.', ',')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setPromoTarget({ name: item.name, menuItem: item.menuItem })}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-xs font-bold text-amber-900 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Megaphone className="h-3.5 w-3.5" />
                  Criar oferta
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <QuickPromotionModal
        open={Boolean(promoTarget)}
        productName={promoTarget?.name || ''}
        menuItem={promoTarget?.menuItem}
        storeId={storeId}
        storeName={storeName}
        onClose={() => setPromoTarget(null)}
        onApplyMenuOffer={onApplyMenuOffer}
        onSaveStoreCoupon={onSaveStoreCoupon}
        onOpenTurbinar={onOpenTurbinar}
        onToast={onToast}
      />
    </div>
  );
};
