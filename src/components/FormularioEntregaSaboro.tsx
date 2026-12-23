import React, { useEffect, useState } from 'react';
import { Bike, MapPin, Store } from 'lucide-react';
import { Neighborhood } from '../types/saboro';

export type DeliveryMode = 'entrega' | 'retirada';

export interface DadosEntregaSaboro {
  deliveryMode: DeliveryMode;
  nome: string;
  whatsapp: string;
  bairroCidade: string;
  enderecoNumero: string;
  referencia: string;
}

const CUSTOMER_STORAGE_KEY = 'saboro_checkout_customer_v1';

interface SavedCustomerFields {
  nome?: string;
  whatsapp?: string;
  enderecoNumero?: string;
  referencia?: string;
}

function loadSavedCustomerFields(): SavedCustomerFields {
  try {
    const raw = localStorage.getItem(CUSTOMER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedCustomerFields;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

interface FormularioEntregaSaboroProps {
  restaurantName: string;
  deliveryMode: DeliveryMode;
  onChangeDeliveryMode: (mode: DeliveryMode) => void;
  neighborhood: Neighborhood;
  neighborhoods?: Neighborhood[];
  hasChosenNeighborhood?: boolean;
  onSelectNeighborhood?: (neighborhoodId: string) => void;
  onOpenNeighborhoodModal: () => void;
  dadosIniciais?: Partial<DadosEntregaSaboro>;
  onAlterarDados: (dados: DadosEntregaSaboro) => void;
}

const formatarWhatsapp = (valor: string) => {
  const nums = valor.replace(/\D/g, '').slice(0, 11);
  if (nums.length <= 2) return nums;
  if (nums.length <= 7) return `(${nums.slice(0, 2)}) ${nums.slice(2)}`;
  return `(${nums.slice(0, 2)}) ${nums.slice(2, 7)}-${nums.slice(7)}`;
};

export const FormularioEntregaSaboro: React.FC<FormularioEntregaSaboroProps> = ({
  restaurantName,
  deliveryMode,
  onChangeDeliveryMode,
  neighborhood,
  neighborhoods = [],
  hasChosenNeighborhood = true,
  onSelectNeighborhood,
  onOpenNeighborhoodModal,
  dadosIniciais = {},
  onAlterarDados,
}) => {
  const [form, setForm] = useState<DadosEntregaSaboro>(() => {
    const saved = loadSavedCustomerFields();
    return {
      deliveryMode,
      nome: saved.nome || dadosIniciais.nome || '',
      whatsapp: saved.whatsapp || dadosIniciais.whatsapp || '',
      bairroCidade: hasChosenNeighborhood ? neighborhood.label : '',
      enderecoNumero: saved.enderecoNumero || dadosIniciais.enderecoNumero || '',
      referencia: saved.referencia || dadosIniciais.referencia || '',
    };
  });

  useEffect(() => {
    onAlterarDados({
      ...form,
      deliveryMode,
      bairroCidade: neighborhood.label,
    });
    // Sincroniza os dados salvos do localStorage com o CheckoutOverlay na montagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setForm((atual) => {
      const updated: DadosEntregaSaboro = {
        ...atual,
        deliveryMode,
        bairroCidade: neighborhood.label,
      };
      onAlterarDados(updated);
      return updated;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveryMode, neighborhood.label]);

  useEffect(() => {
    const syncFromSaved = () => {
      const saved = loadSavedCustomerFields();
      setForm((atual) => {
        const nextStreet = saved.enderecoNumero ?? atual.enderecoNumero;
        const nextRef = saved.referencia ?? atual.referencia;
        if (nextStreet === atual.enderecoNumero && nextRef === atual.referencia) {
          return atual;
        }
        const updated: DadosEntregaSaboro = {
          ...atual,
          enderecoNumero: nextStreet,
          referencia: nextRef,
        };
        onAlterarDados(updated);
        return updated;
      });
    };
    window.addEventListener('saboro:customer-address-updated', syncFromSaved);
    return () => window.removeEventListener('saboro:customer-address-updated', syncFromSaved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistCustomerFields = (nextForm: DadosEntregaSaboro) => {
    try {
      const payload: SavedCustomerFields = {
        nome: nextForm.nome,
        whatsapp: nextForm.whatsapp,
        enderecoNumero: nextForm.enderecoNumero,
        referencia: nextForm.referencia,
      };
      localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(payload));
      window.dispatchEvent(new CustomEvent('saboro:customer-address-updated', { detail: payload }));
    } catch {
      // ignore storage errors
    }
  };

  const atualizarCampo = (
    campo: 'nome' | 'whatsapp' | 'enderecoNumero' | 'referencia',
    valor: string
  ) => {
    const valorFinal = campo === 'whatsapp' ? formatarWhatsapp(valor) : valor;
    const novoForm: DadosEntregaSaboro = {
      ...form,
      deliveryMode,
      bairroCidade: neighborhood.label,
      [campo]: valorFinal,
    };
    setForm(novoForm);
    persistCustomerFields(novoForm);
    onAlterarDados(novoForm);
  };

  return (
    <section
      aria-label="Entrega e Seus Dados"
      className="bg-white dark:bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-[0_2px_12px_rgba(31,23,19,0.03)] border border-[#EADFCF] dark:border-[var(--saboro-border)] space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-extrabold text-[#1F1713] dark:text-[var(--saboro-text)] text-[15px] tracking-tight">
          Entrega e Seus Dados
        </h2>
        <span className="text-[11px] font-semibold text-[#7A6B60] dark:text-[var(--saboro-muted)]">
          Dados salvos no aparelho
        </span>
      </div>

      {/* Controle Segmentado Entrega / Retirar na loja */}
      <div
        role="tablist"
        aria-label="Tipo de recebimento"
        className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#FFF7EC] dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={deliveryMode === 'entrega'}
          onClick={() => onChangeDeliveryMode('entrega')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
            deliveryMode === 'entrega'
              ? 'bg-[#D71920] text-white shadow-xs'
              : 'text-[#5C4E45] dark:text-[var(--saboro-muted)] hover:text-[#1F1713] dark:hover:text-[var(--saboro-text)]'
          }`}
        >
          <Bike className="w-4 h-4 shrink-0" />
          <span>Entrega</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={deliveryMode === 'retirada'}
          onClick={() => onChangeDeliveryMode('retirada')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
            deliveryMode === 'retirada'
              ? 'bg-[#D71920] text-white shadow-xs'
              : 'text-[#5C4E45] dark:text-[var(--saboro-muted)] hover:text-[#1F1713] dark:hover:text-[var(--saboro-text)]'
          }`}
        >
          <Store className="w-4 h-4 shrink-0" />
          <span>Retirar na loja</span>
        </button>
      </div>

      {/* Nome e WhatsApp */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1 min-w-0">
          <label
            className="text-[11px] font-bold text-[#6F6259] dark:text-[var(--saboro-muted)] block pl-1"
            htmlFor="entrega-nome"
          >
            Nome *
          </label>
          <input
            id="entrega-nome"
            type="text"
            required
            autoComplete="name"
            placeholder="Ex: Maria Silva"
            value={form.nome}
            onChange={(e) => atualizarCampo('nome', e.target.value)}
            className="w-full min-w-0 min-h-[44px] bg-[#FFF7EC]/70 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] focus:border-[#D71920] focus:bg-white dark:focus:bg-[var(--saboro-surface)] rounded-2xl px-3.5 py-2.5 text-base sm:text-[13px] font-semibold text-[#1F1713] dark:text-[var(--saboro-text)] placeholder:text-[#8E7F74] outline-none transition"
          />
        </div>

        <div className="space-y-1 min-w-0">
          <label
            className="text-[11px] font-bold text-[#6F6259] dark:text-[var(--saboro-muted)] block pl-1"
            htmlFor="entrega-whatsapp"
          >
            WhatsApp *
          </label>
          <input
            id="entrega-whatsapp"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            maxLength={15}
            required
            placeholder="(99) 99999-9999"
            value={form.whatsapp}
            onChange={(e) => atualizarCampo('whatsapp', e.target.value)}
            className="w-full min-w-0 min-h-[44px] bg-[#FFF7EC]/70 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] focus:border-[#D71920] focus:bg-white dark:focus:bg-[var(--saboro-surface)] rounded-2xl px-3.5 py-2.5 text-base sm:text-[13px] font-semibold text-[#1F1713] dark:text-[var(--saboro-text)] placeholder:text-[#8E7F74] outline-none transition tabular-nums"
          />
        </div>
      </div>

      {deliveryMode === 'retirada' ? (
        <div className="rounded-2xl bg-[#ECFDF3] dark:bg-emerald-950/35 border border-[#BCECD0] dark:border-emerald-800/60 px-3.5 py-3 flex items-start gap-2.5">
          <Store className="w-4 h-4 text-[#1E9E55] shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-extrabold text-[#14532D] dark:text-emerald-200">
              Retirada no balcão · Taxa R$ 0,00
            </p>
            <p className="text-[11px] font-medium text-[#166534] dark:text-emerald-300 mt-0.5">
              Você retira diretamente em {restaurantName} após a confirmação pelo WhatsApp.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Bairro / Cidade editável */}
          <div className="space-y-1 min-w-0">
            <div className="flex items-center justify-between pl-1 pr-1">
              <label
                className="text-[11px] font-bold text-[#6F6259] dark:text-[var(--saboro-muted)]"
                htmlFor="entrega-bairro"
              >
                Bairro e Cidade *
              </label>
              <button
                type="button"
                onClick={onOpenNeighborhoodModal}
                className="text-[11px] font-extrabold text-[#D71920] hover:underline"
              >
                Ver mapa / cidades
              </button>
            </div>

            {neighborhoods.length > 0 && onSelectNeighborhood ? (
              <div className="relative flex items-center min-h-[44px] bg-[#FFF7EC]/70 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] focus-within:border-[#D71920] focus-within:bg-white rounded-2xl px-3.5 transition">
                <MapPin className="w-4 h-4 text-[#D71920] mr-2 shrink-0" />
                <select
                  id="entrega-bairro"
                  value={neighborhood.id}
                  onChange={(e) => onSelectNeighborhood(e.target.value)}
                  className="w-full bg-transparent py-2.5 text-base sm:text-[13px] font-bold text-[#1F1713] dark:text-[var(--saboro-text)] outline-none cursor-pointer"
                >
                  {neighborhoods.map((item) => (
                    <option key={item.id} value={item.id} className="text-gray-900">
                      {item.label} ({item.cityState})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-h-[44px] bg-[#FFF7EC]/70 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] rounded-2xl px-3.5 py-2">
                <MapPin className="w-4 h-4 text-[#D71920] shrink-0" />
                <input
                  id="entrega-bairro"
                  type="text"
                  readOnly
                  required
                  value={form.bairroCidade || neighborhood.label}
                  className="flex-1 min-w-0 bg-transparent text-base sm:text-[13px] font-bold text-[#1F1713] dark:text-[var(--saboro-text)] outline-none"
                />
                <button
                  type="button"
                  onClick={onOpenNeighborhoodModal}
                  className="shrink-0 text-[#D71920] text-xs font-extrabold hover:underline"
                >
                  Alterar
                </button>
              </div>
            )}
          </div>

          {/* Rua e Número + Ponto de Referência */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1 min-w-0">
              <label
                className="text-[11px] font-bold text-[#6F6259] dark:text-[var(--saboro-muted)] block pl-1"
                htmlFor="entrega-endereco"
              >
                Rua e Número *
              </label>
              <input
                id="entrega-endereco"
                type="text"
                required
                autoComplete="street-address"
                placeholder="Ex: Rua Principal, 120"
                value={form.enderecoNumero}
                onChange={(e) => atualizarCampo('enderecoNumero', e.target.value)}
                className="w-full min-w-0 min-h-[44px] bg-[#FFF7EC]/70 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] focus:border-[#D71920] focus:bg-white dark:focus:bg-[var(--saboro-surface)] rounded-2xl px-3.5 py-2.5 text-base sm:text-[13px] font-semibold text-[#1F1713] dark:text-[var(--saboro-text)] placeholder:text-[#8E7F74] outline-none transition"
              />
            </div>

            <div className="space-y-1 min-w-0">
              <label
                className="text-[11px] font-bold text-[#6F6259] dark:text-[var(--saboro-muted)] block pl-1"
                htmlFor="entrega-referencia"
              >
                Ponto de Referência
              </label>
              <input
                id="entrega-referencia"
                type="text"
                autoComplete="address-line2"
                placeholder="Ex: Próx. à praça / portão preto"
                value={form.referencia}
                onChange={(e) => atualizarCampo('referencia', e.target.value)}
                className="w-full min-w-0 min-h-[44px] bg-[#FFF7EC]/70 dark:bg-[var(--saboro-surface-alt)] border border-[#EADFCF] dark:border-[var(--saboro-border)] focus:border-[#D71920] focus:bg-white dark:focus:bg-[var(--saboro-surface)] rounded-2xl px-3.5 py-2.5 text-base sm:text-[13px] font-medium text-[#1F1713] dark:text-[var(--saboro-text)] placeholder:text-[#8E7F74] outline-none transition"
              />
            </div>
          </div>
        </>
      )}
    </section>
  );
};
