import React, { useEffect, useState } from 'react';

export interface DadosEntregaSaboro {
  nome: string;
  whatsapp: string;
  bairroCidade: string;
  enderecoNumero: string;
  referencia: string;
}

interface FormularioEntregaSaboroProps {
  dadosIniciais?: Partial<DadosEntregaSaboro>;
  onAlterarDados: (dados: DadosEntregaSaboro) => void;
  onOpenNeighborhoodModal: () => void;
}

const formatarWhatsapp = (valor: string) => {
  const nums = valor.replace(/\D/g, '').slice(0, 11);
  if (nums.length <= 2) return nums;
  if (nums.length <= 7) return `(${nums.slice(0, 2)}) ${nums.slice(2)}`;
  return `(${nums.slice(0, 2)}) ${nums.slice(2, 7)}-${nums.slice(7)}`;
};

export const FormularioEntregaSaboro: React.FC<FormularioEntregaSaboroProps> = ({
  dadosIniciais = {},
  onAlterarDados,
  onOpenNeighborhoodModal,
}) => {
  const [form, setForm] = useState<DadosEntregaSaboro>({
    nome: dadosIniciais.nome || '',
    whatsapp: dadosIniciais.whatsapp || '',
    bairroCidade: dadosIniciais.bairroCidade || '',
    enderecoNumero: dadosIniciais.enderecoNumero || '',
    referencia: dadosIniciais.referencia || '',
  });

  useEffect(() => {
    setForm((atual) => ({ ...atual, bairroCidade: dadosIniciais.bairroCidade || '' }));
  }, [dadosIniciais.bairroCidade]);

  const atualizarCampo = (campo: keyof DadosEntregaSaboro, valor: string) => {
    const valorFinal = campo === 'whatsapp' ? formatarWhatsapp(valor) : valor;
    const novoForm = { ...form, [campo]: valorFinal };
    setForm(novoForm);
    onAlterarDados(novoForm);
  };

  return (
    <section className="bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-sm border border-[var(--saboro-border)] space-y-3">
      <h2 className="font-extrabold text-[var(--saboro-text)] text-[16px] tracking-tight">
        Entrega e Seus Dados
      </h2>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1 min-w-0">
          <label className="text-[11px] font-bold text-[var(--saboro-muted)] block pl-1" htmlFor="entrega-nome">
            Seu Nome *
          </label>
          <input
            id="entrega-nome"
            type="text"
            required
            autoComplete="name"
            placeholder="Ex: Maria Silva"
            value={form.nome}
            onChange={(e) => atualizarCampo('nome', e.target.value)}
            className="w-full min-w-0 bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] focus:border-[var(--saboro-red)] focus:bg-[var(--saboro-surface)] rounded-2xl px-3 py-2.5 text-[13px] font-semibold text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)]/75 outline-none transition"
          />
        </div>

        <div className="space-y-1 min-w-0">
          <label className="text-[11px] font-bold text-[var(--saboro-muted)] block pl-1" htmlFor="entrega-whatsapp">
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
            className="w-full min-w-0 bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] focus:border-[var(--saboro-red)] focus:bg-[var(--saboro-surface)] rounded-2xl px-3 py-2.5 text-[13px] font-semibold text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)]/75 outline-none transition"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1 min-w-0">
          <label className="text-[11px] font-bold text-[var(--saboro-muted)] block pl-1" htmlFor="entrega-bairro">
            Bairro / Cidade *
          </label>
          <div className="flex items-center gap-2 bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] rounded-2xl px-3 py-2.5">
            <input
              id="entrega-bairro"
              type="text"
              readOnly
              required
              value={form.bairroCidade}
              placeholder="Selecione o bairro"
              className="flex-1 min-w-0 bg-transparent text-[13px] font-semibold text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)]/75 outline-none"
            />
            <button
              type="button"
              onClick={onOpenNeighborhoodModal}
              aria-label="Alterar bairro e cidade"
              className="shrink-0 text-[var(--saboro-red)] text-xs font-extrabold hover:underline"
            >
              Alterar
            </button>
          </div>
        </div>

        <div className="space-y-1 min-w-0">
          <label className="text-[11px] font-bold text-[var(--saboro-muted)] block pl-1" htmlFor="entrega-endereco">
            Rua e Número *
          </label>
          <input
            id="entrega-endereco"
            type="text"
            required
            autoComplete="street-address"
            placeholder="Rua Principal, 120"
            value={form.enderecoNumero}
            onChange={(e) => atualizarCampo('enderecoNumero', e.target.value)}
            className="w-full min-w-0 bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] focus:border-[var(--saboro-red)] focus:bg-[var(--saboro-surface)] rounded-2xl px-3 py-2.5 text-[13px] font-semibold text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)]/75 outline-none transition"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-bold text-[var(--saboro-muted)] block pl-1" htmlFor="entrega-referencia">
          Ponto de Referência (opcional)
        </label>
        <input
          id="entrega-referencia"
          type="text"
          autoComplete="address-line2"
          placeholder="Ex: Próximo à praça / portão preto"
          value={form.referencia}
          onChange={(e) => atualizarCampo('referencia', e.target.value)}
          className="w-full bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] focus:border-[var(--saboro-red)] focus:bg-[var(--saboro-surface)] rounded-2xl px-3.5 py-2.5 text-[13px] font-medium text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)]/75 outline-none transition"
        />
      </div>
    </section>
  );
};
