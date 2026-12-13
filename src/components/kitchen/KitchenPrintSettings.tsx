import React, { useEffect, useState } from 'react';
import { Bell, Printer, Save, Volume2 } from 'lucide-react';
import {
  createDefaultKitchenPrintConfig,
  KitchenPrintConfig,
  KitchenPrintTemplate,
} from '../../types/saboro-modules';
import { playKitchenOrderChime } from '../../hooks/useKitchenOrderListener';

interface KitchenPrintSettingsProps {
  config?: KitchenPrintConfig;
  onSaveConfig: (nextConfig: KitchenPrintConfig) => Promise<void> | void;
  onTestPrint: (draftConfig: KitchenPrintConfig) => void;
  onToast: (msg: string) => void;
}

export const KitchenPrintSettings: React.FC<KitchenPrintSettingsProps> = ({
  config,
  onSaveConfig,
  onTestPrint,
  onToast,
}) => {
  const [draft, setDraft] = useState<KitchenPrintConfig>(
    config || createDefaultKitchenPrintConfig()
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(config || createDefaultKitchenPrintConfig());
  }, [config]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveConfig({
        ...draft,
        updatedAt: new Date().toISOString(),
      });
      onToast('Configurações da impressora térmica salvas.');
    } catch {
      onToast('Não foi possível salvar as configurações da cozinha.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E9DCC8] bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFE3D1]">
        <div>
          <h2 className="text-base font-extrabold text-[#1F1A17] inline-flex items-center gap-2">
            <Printer className="h-5 w-5 text-[#C62F2B]" />
            Impressão Automática na Cozinha
          </h2>
          <p className="text-xs text-[#6B5D52] mt-0.5">
            Ao receber um novo pedido confirmado, o Saborô abre a comanda térmica automaticamente 1 única vez.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            draft.enabled
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-[#FAF7F2] border border-[#D8C9B4] text-[#1F1A17]'
          }`}
        >
          {draft.enabled ? 'Auto-impressão Ativada' : 'Auto-impressão Desligada'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#E9DCC8] bg-[#FCF9F4] p-4 space-y-2.5">
          <p className="text-xs font-bold text-[#1F1A17]">Largura da bobina térmica</p>
          <div className="flex gap-2">
            {(['80mm', '58mm'] as const).map((width) => (
              <button
                key={width}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, paperWidth: width }))}
                className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                  draft.paperWidth === width
                    ? 'bg-[#1F1A17] text-white border-[#1F1A17]'
                    : 'bg-white text-[#5C4E44] border-[#DECDB6]'
                }`}
              >
                Bobina {width}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#6B5D52]">
            80mm é o padrão de balcão; 58mm para impressoras Bluetooth portáteis.
          </p>
        </div>

        <div className="rounded-xl border border-[#E9DCC8] bg-[#FCF9F4] p-4 space-y-2.5">
          <p className="text-xs font-bold text-[#1F1A17]">Modelo padrão da comanda</p>
          <div className="flex gap-2">
            {([
              ['kitchen_only', 'Só Cozinha'],
              ['full_receipt', 'Caixa / Completo'],
            ] as Array<[KitchenPrintTemplate, string]>).map(([tpl, label]) => (
              <button
                key={tpl}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, defaultTemplate: tpl }))}
                className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  draft.defaultTemplate === tpl
                    ? 'bg-[#C62F2B] text-white border-[#C62F2B]'
                    : 'bg-white text-[#5C4E44] border-[#DECDB6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#6B5D52]">
            “Só Cozinha” oculta preços para agilizar o preparo; “Caixa / Completo” inclui endereço, valores e pagamento.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#E9DCC8] bg-[#FCF9F4] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bell className="h-4 w-4 text-[#C62F2B] shrink-0" />
          <div>
            <p className="text-xs font-bold text-[#1F1A17]">Alerta sonoro ao entrar pedido</p>
            <p className="text-[11px] text-[#6B5D52]">
              Toca um aviso curto antes de abrir a tela de impressão.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDraft((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
            draft.soundEnabled
              ? 'bg-emerald-600 text-white'
              : 'bg-white border border-[#DECDB6] text-[#5C4E44]'
          }`}
        >
          {draft.soundEnabled ? 'Som ligado' : 'Som desligado'}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playKitchenOrderChime();
              onToast('Alerta sonoro reproduzido.');
            }}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F2] border border-[#DECDB6] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="h-4 w-4 text-[#C62F2B]" />
            Testar som
          </button>

          <button
            type="button"
            onClick={() => onTestPrint(draft)}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F2] border border-[#DECDB6] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#C62F2B]" />
            Testar comanda ({draft.paperWidth})
          </button>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="min-h-[44px] px-5 rounded-xl bg-[#C62F2B] hover:bg-[#A92420] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar configurações'}
        </button>
      </div>
    </div>
  );
};
