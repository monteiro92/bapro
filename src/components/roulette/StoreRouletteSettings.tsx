import React, { useEffect, useMemo, useState } from 'react';
import { Lock, MessageCircle, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  createDefaultRouletteConfig,
  DEFAULT_ROULETTE_SLICES,
  getRouletteAccessStatus,
  RouletteSlice,
  SliceRewardType,
  StoreRouletteConfig,
} from '../../types/saboro-modules';

interface StoreRouletteSettingsProps {
  storeId: string;
  storeName: string;
  config?: StoreRouletteConfig;
  onSaveConfig: (nextConfig: StoreRouletteConfig) => Promise<void> | void;
  onToast: (message: string) => void;
  masterWhatsApp?: string;
}

const SLICE_TYPE_LABELS: Record<SliceRewardType, string> = {
  free_shipping: 'Frete grátis',
  percent_discount: 'Desconto (%)',
  fixed_discount: 'Desconto fixo (R$)',
  try_again: 'Tente novamente',
};

export const StoreRouletteSettings: React.FC<StoreRouletteSettingsProps> = ({
  storeId,
  storeName,
  config,
  onSaveConfig,
  onToast,
  masterWhatsApp = '5594999999999',
}) => {
  const baseConfig = useMemo(() => config || createDefaultRouletteConfig(), [config]);
  const accessStatus = getRouletteAccessStatus(baseConfig.adminAccess);

  const [enabled, setEnabled] = useState(baseConfig.storeSettings.enabled);
  const [slices, setSlices] = useState<RouletteSlice[]>(baseConfig.storeSettings.slices);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(baseConfig.storeSettings.enabled);
    setSlices(baseConfig.storeSettings.slices);
  }, [baseConfig]);

  const totalWeight = useMemo(
    () => slices.reduce((sum, slice) => sum + Math.max(0, Number(slice.probabilityWeight) || 0), 0),
    [slices]
  );

  const handleUpdateSlice = (index: number, patch: Partial<RouletteSlice>) => {
    setSlices((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handleAddSlice = () => {
    if (slices.length >= 8) {
      onToast('Limite de 8 fatias na roleta para manter boa leitura no celular.');
      return;
    }
    const palette = ['#D71920', '#EA580C', '#15803D', '#B45309', '#64748B', '#0F766E'];
    setSlices((prev) => [
      ...prev,
      {
        id: `slice-${Date.now()}`,
        label: '5% OFF',
        type: 'percent_discount',
        value: 5,
        color: palette[prev.length % palette.length],
        probabilityWeight: 10,
        minOrderValue: 35,
        maxDiscount: 12,
      },
    ]);
  };

  const handleRemoveSlice = (index: number) => {
    if (slices.length <= 2) {
      onToast('A roleta precisa de pelo menos 2 fatias.');
      return;
    }
    setSlices((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    if (totalWeight <= 0) {
      onToast('Defina peso de probabilidade maior que zero em pelo menos uma fatia.');
      return;
    }
    setSaving(true);
    try {
      const nextConfig: StoreRouletteConfig = {
        adminAccess: baseConfig.adminAccess,
        storeSettings: {
          enabled,
          slices,
          updatedAt: new Date().toISOString(),
        },
      };
      await onSaveConfig(nextConfig);
      onToast('Configurações da roleta salvas com sucesso.');
    } catch {
      onToast('Não foi possível salvar a roleta agora.');
    } finally {
      setSaving(false);
    }
  };

  if (accessStatus !== 'Liberada') {
    const cleanPhone = masterWhatsApp.replace(/\D/g, '') || '5594999999999';
    const whatsappMessage = encodeURIComponent(
      `Olá! Quero ativar o módulo Roleta de Cupons (Ads / Destaque) para a loja ${storeName} (ID: ${storeId}) no Saborô.`
    );
    return (
      <div className="rounded-2xl border border-[#E9DCC8] bg-white p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center shrink-0">
            <Lock className="h-5 w-5 text-[#C62F2B]" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#1F1A17]">
              Roleta de Cupons · {accessStatus === 'Vencida' ? 'Acesso vencido' : 'Disponível no plano Ads / Destaque'}
            </h3>
            <p className="text-sm text-[#5C4E44] leading-relaxed">
              Aumente a conversão de pedidos sem pagar comissão por venda ao Saborô. Você define as travas de pedido mínimo, desconto máximo e quais prêmios deseja oferecer (frete grátis ou descontos custeados pela loja).
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE3D1] p-3.5 text-xs text-[#5C4E44] space-y-1">
          <p className="font-semibold text-[#1F1A17]">Como funciona na prática:</p>
          <p>1. O Master Admin libera a roleta na aba Ads / Destaque para a sua loja.</p>
          <p>2. Seus clientes giram 1x por dia na página da loja e aplicam o cupom direto no checkout PIX ou WhatsApp.</p>
          <p>3. Saborô continua com comissão zero: nenhum centavo é cobrado sobre seus pedidos.</p>
        </div>

        <a
          href={`https://wa.me/${cleanPhone}?text=${whatsappMessage}`}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#C62F2B] hover:bg-[#A92420] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <MessageCircle className="h-4 w-4" />
          Solicitar liberação no WhatsApp do Saborô
        </a>
      </div>
    );
  }

  const expiryText = baseConfig.adminAccess.expiresAt
    ? new Date(baseConfig.adminAccess.expiresAt).toLocaleDateString('pt-BR')
    : 'Acesso contínuo';

  return (
    <div className="rounded-2xl border border-[#E9DCC8] bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFE3D1]">
        <div>
          <h3 className="text-base font-bold text-[#1F1A17]">Roleta de Cupons da Loja</h3>
          <p className="text-xs text-[#6B5D52] mt-0.5">
            Acesso liberado · Validade: <span className="font-semibold tabular-nums">{expiryText}</span> · Comissão zero Saborô
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEnabled((prev) => !prev)}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            enabled
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-[#FAF7F2] border border-[#D8C9B4] text-[#1F1A17] hover:bg-[#EFE7DA]'
          }`}
        >
          {enabled ? 'Roleta Ativa na Vitrine' : 'Roleta Pausada'}
        </button>
      </div>

      <div className="rounded-xl bg-[#FAF7F2] border border-[#EFE3D1] p-3 text-xs text-[#5C4E44]">
        Os prêmios sorteados na roleta (frete grátis e descontos) são custeados pelo restaurante e obedecem às travas de pedido mínimo e desconto máximo abaixo.
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#1F1A17]">
            Fatias da roleta ({slices.length}) · Soma dos pesos: <span className="tabular-nums">{totalWeight}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSlices(DEFAULT_ROULETTE_SLICES.map((s) => ({ ...s })))}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E2D4BF] text-xs font-semibold text-[#5C4E44] hover:text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar padrão
            </button>
            <button
              type="button"
              onClick={handleAddSlice}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#D8C9B4] text-xs font-bold text-[#1F1A17] hover:bg-[#EFE7DA] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar fatia
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {slices.map((slice, index) => {
            const pct = totalWeight > 0 ? Math.round((slice.probabilityWeight / totalWeight) * 100) : 0;
            return (
              <div
                key={slice.id}
                className="rounded-xl border border-[#E9DCC8] bg-[#FCF9F4] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="color"
                      value={slice.color}
                      onChange={(e) => handleUpdateSlice(index, { color: e.target.value })}
                      className="h-8 w-8 rounded-lg border border-[#D8C9B4] cursor-pointer shrink-0"
                      aria-label={`Cor da fatia ${index + 1}`}
                    />
                    <span className="text-xs font-bold text-[#1F1A17] truncate">
                      Fatia {index + 1} · {pct}% chance
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveSlice(index)}
                    className="min-h-[36px] min-w-[36px] rounded-lg text-rose-700 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                    aria-label="Remover fatia"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
                    <span>Texto exibido</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={slice.label}
                      onChange={(e) => handleUpdateSlice(index, { label: e.target.value })}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-white text-xs text-[#1F1A17]"
                    />
                  </label>

                  <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
                    <span>Tipo de prêmio</span>
                    <select
                      value={slice.type}
                      onChange={(e) =>
                        handleUpdateSlice(index, { type: e.target.value as SliceRewardType })
                      }
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-white text-xs text-[#1F1A17]"
                    >
                      {Object.entries(SLICE_TYPE_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {slice.type !== 'try_again' && slice.type !== 'free_shipping' && (
                    <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
                      <span>{slice.type === 'percent_discount' ? 'Desconto (%)' : 'Valor (R$)'}</span>
                      <input
                        type="number"
                        min={1}
                        max={slice.type === 'percent_discount' ? 90 : 500}
                        value={slice.value}
                        onChange={(e) =>
                          handleUpdateSlice(index, { value: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-white text-xs text-[#1F1A17] tabular-nums"
                      />
                    </label>
                  )}

                  <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
                    <span>Peso na roleta</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={slice.probabilityWeight}
                      onChange={(e) =>
                        handleUpdateSlice(index, {
                          probabilityWeight: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-white text-xs text-[#1F1A17] tabular-nums"
                    />
                  </label>

                  {slice.type !== 'try_again' && (
                    <>
                      <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
                        <span>Pedido mínimo (R$)</span>
                        <input
                          type="number"
                          min={0}
                          max={2000}
                          value={slice.minOrderValue}
                          onChange={(e) =>
                            handleUpdateSlice(index, {
                              minOrderValue: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-white text-xs text-[#1F1A17] tabular-nums"
                        />
                      </label>

                      <label className="text-[11px] font-semibold text-[#5C4E44] space-y-1">
                        <span>Desconto máximo (R$)</span>
                        <input
                          type="number"
                          min={0}
                          max={2000}
                          value={slice.maxDiscount}
                          onChange={(e) =>
                            handleUpdateSlice(index, {
                              maxDiscount: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#DECDB6] bg-white text-xs text-[#1F1A17] tabular-nums"
                        />
                      </label>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C62F2B] hover:bg-[#A92420] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar configurações da roleta'}
        </button>
      </div>
    </div>
  );
};
