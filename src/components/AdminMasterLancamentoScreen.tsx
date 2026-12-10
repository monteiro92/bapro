import React, { useEffect, useState } from 'react';
import {
  Building2,
  LayoutDashboard,
  MapPin,
  Rocket,
  Settings,
  ShoppingBag,
} from 'lucide-react';
import { SaboroBrandLogo } from './SaboroBrandLogo';

type SidebarSectionId =
  | 'painel'
  | 'cidades'
  | 'lancamento'
  | 'empresas'
  | 'pedidos'
  | 'configuracoes';

interface LaunchHistoryEntry {
  id: string;
  date: string;
  adminName: string;
  action: 'Lançamento ativado' | 'Lançamento desativado';
}

interface ActiveModalState {
  targetFrame: 'off-preview' | 'on-preview';
  nextEnabled: boolean;
}

const SIDEBAR_ITEMS: {
  id: SidebarSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'painel', label: 'Painel', icon: LayoutDashboard },
  { id: 'cidades', label: 'Cidades', icon: MapPin },
  { id: 'lancamento', label: 'Lançamento', icon: Rocket },
  { id: 'empresas', label: 'Empresas', icon: Building2 },
  { id: 'pedidos', label: 'Pedidos', icon: ShoppingBag },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
];

const INITIAL_HISTORY: LaunchHistoryEntry[] = [
  {
    id: 'hist-1',
    date: '09/12/2026',
    adminName: 'Kácio Master',
    action: 'Lançamento desativado',
  },
  {
    id: 'hist-2',
    date: '05/12/2026',
    adminName: 'Kácio Master',
    action: 'Lançamento ativado',
  },
  {
    id: 'hist-3',
    date: '01/12/2026',
    adminName: 'Kácio Master',
    action: 'Lançamento desativado',
  },
];

function formatCurrentPtBrDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

interface LaunchCityStateCardProps {
  frameLabel: string;
  cityLabel: string;
  isLaunched: boolean;
  hasUnsavedChange: boolean;
  onRequestToggle: (nextValue: boolean) => void;
  onSave: () => void;
  onCancel: () => void;
}

const LaunchCityStateCard: React.FC<LaunchCityStateCardProps> = ({
  frameLabel,
  cityLabel,
  isLaunched,
  hasUnsavedChange,
  onRequestToggle,
  onSave,
  onCancel,
}) => {
  return (
    <div className="bg-white rounded-[16px] border border-[#E8E2DC] p-6 shadow-[0_2px_10px_rgba(36,27,25,0.03)] flex flex-col gap-5">
      {/* Cabeçalho da Cidade + Selo de Status */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#756B67]">
            {frameLabel}
          </p>
          <h2 className="mt-1 text-[22px] leading-tight font-black text-[#241B19]">
            {cityLabel}
          </h2>
        </div>

        <span
          className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 ${
            isLaunched
              ? 'bg-[#16A34A] text-white'
              : 'bg-[#F2B632] text-[#241B19]'
          }`}
        >
          {isLaunched ? 'Lançado' : 'Pré-lançamento'}
        </span>
      </div>

      {/* Controle Toggle Switch */}
      <div className="rounded-[16px] bg-[#F8F6F2] border border-[#E8E2DC] p-4">
        <div className="flex items-center justify-between gap-4">
          <label
            htmlFor={`toggle-${frameLabel.replace(/\s+/g, '-').toLowerCase()}`}
            className="text-[15px] font-extrabold text-[#241B19] cursor-pointer"
          >
            Ativar lançamento
          </label>

          <button
            id={`toggle-${frameLabel.replace(/\s+/g, '-').toLowerCase()}`}
            type="button"
            role="switch"
            aria-checked={isLaunched}
            onClick={() => onRequestToggle(!isLaunched)}
            className={`relative inline-flex h-9 w-[64px] shrink-0 items-center rounded-full p-1 transition-colors duration-200 cursor-pointer ${
              isLaunched ? 'bg-[#16A34A]' : 'bg-[#D6CEC7]'
            }`}
          >
            <span
              className={`inline-block h-7 w-7 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                isLaunched ? 'translate-x-7' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <p className="mt-2.5 text-xs font-semibold text-[#6B625E] leading-relaxed">
          Desligado: o app mostra a tela de pré-lançamento só para empresas. Ligado: o app abre para os clientes.
        </p>
      </div>

      {/* Linha Somente Leitura */}
      <div className="py-3 border-y border-[#EFEAE4] flex items-center justify-between gap-3">
        <span className="text-sm font-bold text-[#241B19] tabular-nums">
          Ano previsto: 2027
        </span>
        {hasUnsavedChange && (
          <span className="text-xs font-extrabold text-[#C62828] whitespace-nowrap">
            Alteração pendente
          </span>
        )}
      </div>

      {/* Botões de Ação */}
      <div className="flex items-center gap-3 pt-0.5">
        <button
          type="button"
          onClick={onSave}
          className="min-h-[44px] px-5 py-2.5 rounded-[12px] bg-[#C62828] hover:bg-[#AE2121] active:scale-[0.99] text-white text-sm font-extrabold transition cursor-pointer whitespace-nowrap"
        >
          Salvar alterações
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] px-4 py-2.5 rounded-[12px] text-[#6B625E] hover:text-[#241B19] hover:bg-[#F8F6F2] text-sm font-bold transition cursor-pointer whitespace-nowrap"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
};

interface InlineModalPreviewCardProps {
  variant: 'activate' | 'deactivate';
  onConfirm: () => void;
  onBack: () => void;
}

const InlineModalPreviewCard: React.FC<InlineModalPreviewCardProps> = ({
  variant,
  onConfirm,
  onBack,
}) => {
  const isActivate = variant === 'activate';

  return (
    <div className="bg-white rounded-[16px] border border-[#E8E2DC] p-5 shadow-[0_10px_28px_rgba(36,27,25,0.08)]">
      <h3 className="text-base font-black text-[#241B19]">
        {isActivate ? 'Ativar lançamento em Redenção?' : 'Desativar lançamento?'}
      </h3>
      <p className="mt-1.5 text-xs font-semibold text-[#6B625E] leading-relaxed">
        {isActivate
          ? 'Os clientes passarão a ver o app completo e poderão fazer pedidos.'
          : 'O app volta para a tela de pré-lançamento e os clientes não poderão fazer pedidos.'}
      </p>
      <div className="mt-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onConfirm}
          className="min-h-[40px] px-4 py-2 rounded-[10px] bg-[#C62828] hover:bg-[#AE2121] text-white text-xs font-extrabold transition cursor-pointer whitespace-nowrap"
        >
          Confirmar
        </button>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-4 py-2 rounded-[10px] border border-[#D5CCC4] bg-white hover:bg-[#F8F6F2] text-[#241B19] text-xs font-bold transition cursor-pointer whitespace-nowrap"
        >
          Voltar
        </button>
      </div>
    </div>
  );
};

interface AdminMasterLancamentoScreenProps {
  onToast?: (msg: string) => void;
}

export const AdminMasterLancamentoScreen: React.FC<AdminMasterLancamentoScreenProps> = ({
  onToast,
}) => {
  const [activeSidebar, setActiveSidebar] = useState<SidebarSectionId>('lancamento');
  const [offFrameEnabled, setOffFrameEnabled] = useState<boolean>(false);
  const [onFrameEnabled, setOnFrameEnabled] = useState<boolean>(true);
  const [offSavedValue, setOffSavedValue] = useState<boolean>(false);
  const [onSavedValue, setOnSavedValue] = useState<boolean>(true);
  const [activeModal, setActiveModal] = useState<ActiveModalState | null>(null);
  const [history, setHistory] = useState<LaunchHistoryEntry[]>(INITIAL_HISTORY);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const notify = (msg: string) => {
    setFeedbackMessage(msg);
    onToast?.(msg);
  };

  const appendHistory = (activated: boolean) => {
    const newEntry: LaunchHistoryEntry = {
      id: `hist-${Date.now()}`,
      date: formatCurrentPtBrDate(),
      adminName: 'Kácio Master',
      action: activated ? 'Lançamento ativado' : 'Lançamento desativado',
    };
    setHistory((prev) => [newEntry, ...prev].slice(0, 6));
  };

  const handleConfirmModal = () => {
    if (!activeModal) return;
    const { targetFrame, nextEnabled } = activeModal;
    if (targetFrame === 'off-preview') {
      setOffFrameEnabled(nextEnabled);
    } else {
      setOnFrameEnabled(nextEnabled);
    }
    appendHistory(nextEnabled);
    setActiveModal(null);
    notify(
      nextEnabled
        ? 'Lançamento ativado em Redenção - PA.'
        : 'Lançamento desativado em Redenção - PA.'
    );
  };

  const handleSaveFrame = (targetFrame: 'off-preview' | 'on-preview') => {
    if (targetFrame === 'off-preview') {
      setOffSavedValue(offFrameEnabled);
      appendHistory(offFrameEnabled);
      notify(
        offFrameEnabled
          ? 'Alterações salvas: Redenção - PA em Lançado.'
          : 'Alterações salvas: Redenção - PA em Pré-lançamento.'
      );
    } else {
      setOnSavedValue(onFrameEnabled);
      appendHistory(onFrameEnabled);
      notify(
        onFrameEnabled
          ? 'Alterações salvas: Redenção - PA em Lançado.'
          : 'Alterações salvas: Redenção - PA em Pré-lançamento.'
      );
    }
  };

  const handleCancelFrame = (targetFrame: 'off-preview' | 'on-preview') => {
    if (targetFrame === 'off-preview') {
      setOffFrameEnabled(offSavedValue);
    } else {
      setOnFrameEnabled(onSavedValue);
    }
    notify('Alterações não salvas descartadas.');
  };

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.documentElement.style.backgroundColor = '#F8F6F2';
    document.body.style.backgroundColor = '#F8F6F2';
    if (metaTheme) {
      metaTheme.setAttribute('content', '#FFFFFF');
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, []);

  return (
    <div className="min-h-dvh w-full bg-[#F8F6F2] text-[#241B19] font-['Nunito',sans-serif] flex flex-col lg:flex-row">
      {/* Barra Lateral Esquerda */}
      <aside className="w-full lg:w-[248px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E8E2DC] flex flex-col justify-between pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-top-pad,0px))] lg:pt-0">
        <div className="p-5 lg:p-6">
          <div className="px-1 pb-5 lg:pb-7 border-b border-[#F0EAE4]">
            <SaboroBrandLogo size="md" />
          </div>

          <nav
            aria-label="Navegação Admin Master"
            className="mt-4 flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar"
          >
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSidebar === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSidebar(item.id)}
                  className={`min-h-[44px] px-3.5 py-2.5 rounded-[12px] flex items-center gap-3 text-sm transition whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#FFF0EE] text-[#C62828] font-extrabold'
                      : 'text-[#5C534E] hover:bg-[#F8F6F2] hover:text-[#241B19] font-bold'
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      isActive ? 'text-[#C62828]' : 'text-[#756B67]'
                    }`}
                    strokeWidth={2.2}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block px-6 py-5 border-t border-[#F0EAE4]">
          <p className="text-xs font-bold text-[#756B67]">Redenção - PA</p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#8C827D] tabular-nums">
            Ano previsto: 2027
          </p>
        </div>
      </aside>

      {/* Área Direita: Top Bar + Conteúdo Principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-[#E8E2DC] px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <h2 className="text-base sm:text-lg font-black text-[#241B19] whitespace-nowrap">
            Admin Master
          </h2>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs font-bold text-[#6B625E]">
              Kácio Master
            </span>
            <div
              aria-label="Perfil do administrador"
              className="w-9 h-9 rounded-full bg-[#241B19] text-[#FFF6E6] text-xs font-black flex items-center justify-center shrink-0 select-none"
            >
              KM
            </div>
          </div>
        </header>

        {/* Conteúdo Principal */}
        <main className="flex-1 w-full max-w-[1192px] mx-auto px-5 sm:px-8 pt-7 pb-[calc(env(safe-area-inset-bottom,0px)+28px)] space-y-6">
          {activeSidebar !== 'lancamento' ? (
            <section className="bg-white rounded-[16px] border border-[#E8E2DC] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-[24px] font-black text-[#241B19]">
                    {SIDEBAR_ITEMS.find((i) => i.id === activeSidebar)?.label}
                  </h1>
                  <p className="mt-1 text-sm font-semibold text-[#6B625E]">
                    Área administrativa exclusiva do proprietário da plataforma Saborô.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSidebar('lancamento')}
                  className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[#C62828] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  Ir para Lançamento
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* 1. Título e Subtítulo */}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-[26px] leading-tight font-black text-[#241B19]">
                    Lançamento
                  </h1>
                  <p className="mt-1 text-sm font-semibold text-[#6B625E]">
                    Controle quando o Saborô abre para os clientes em cada cidade.
                  </p>
                </div>

                {feedbackMessage && (
                  <p
                    role="status"
                    className="text-xs font-extrabold text-[#166534] bg-[#DCFCE7] border border-[#BBF7D0] px-3.5 py-2 rounded-[12px]"
                  >
                    {feedbackMessage}
                  </p>
                )}
              </div>

              {/* 2 e 3. Dois Estados Lado a Lado: Pré-lançamento (OFF) e Lançado (ON) */}
              <section
                aria-label="Estados de lançamento da cidade"
                className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start"
              >
                {/* Quadro 1: Desligado (Pré-lançamento) */}
                <div className="space-y-4">
                  <LaunchCityStateCard
                    frameLabel="Estado 1 · Desligado"
                    cityLabel="Redenção - PA"
                    isLaunched={offFrameEnabled}
                    hasUnsavedChange={offFrameEnabled !== offSavedValue}
                    onRequestToggle={(nextVal) =>
                      setActiveModal({ targetFrame: 'off-preview', nextEnabled: nextVal })
                    }
                    onSave={() => handleSaveFrame('off-preview')}
                    onCancel={() => handleCancelFrame('off-preview')}
                  />

                  <InlineModalPreviewCard
                    variant="activate"
                    onConfirm={() => {
                      setOffFrameEnabled(true);
                      appendHistory(true);
                      notify('Lançamento ativado em Redenção - PA.');
                    }}
                    onBack={() => {
                      setOffFrameEnabled(false);
                      notify('Ação cancelada. Redenção - PA permanece em pré-lançamento.');
                    }}
                  />
                </div>

                {/* Quadro 2: Ligado (Lançado) */}
                <div className="space-y-4">
                  <LaunchCityStateCard
                    frameLabel="Estado 2 · Ligado"
                    cityLabel="Redenção - PA"
                    isLaunched={onFrameEnabled}
                    hasUnsavedChange={onFrameEnabled !== onSavedValue}
                    onRequestToggle={(nextVal) =>
                      setActiveModal({ targetFrame: 'on-preview', nextEnabled: nextVal })
                    }
                    onSave={() => handleSaveFrame('on-preview')}
                    onCancel={() => handleCancelFrame('on-preview')}
                  />

                  <InlineModalPreviewCard
                    variant="deactivate"
                    onConfirm={() => {
                      setOnFrameEnabled(false);
                      appendHistory(false);
                      notify('Lançamento desativado em Redenção - PA.');
                    }}
                    onBack={() => {
                      setOnFrameEnabled(true);
                      notify('Ação cancelada. Redenção - PA permanece lançada.');
                    }}
                  />
                </div>
              </section>

              {/* 4. Card Histórico */}
              <section
                aria-label="Histórico de alterações"
                className="bg-white rounded-[16px] border border-[#E8E2DC] p-5 shadow-[0_2px_10px_rgba(36,27,25,0.03)]"
              >
                <h2 className="text-base font-black text-[#241B19]">Histórico</h2>

                <div className="mt-3 divide-y divide-[#F0EAE4]">
                  {history.map((entry) => {
                    const isActivated = entry.action === 'Lançamento ativado';
                    return (
                      <div
                        key={entry.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span className="text-xs font-bold text-[#6B625E] tabular-nums shrink-0">
                            {entry.date}
                          </span>
                          <span className="font-extrabold text-[#241B19] truncate">
                            {entry.adminName}
                          </span>
                        </div>

                        <span
                          className={`text-xs font-extrabold whitespace-nowrap shrink-0 ${
                            isActivated ? 'text-[#16A34A]' : 'text-[#B45309]'
                          }`}
                        >
                          {entry.action}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </main>
      </div>

      {/* Modal de Confirmação Interativo ao Alternar o Switch */}
      {activeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-launch-modal-title"
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] bg-white rounded-[16px] border border-[#E8E2DC] p-6 shadow-2xl space-y-4"
          >
            <h3
              id="confirm-launch-modal-title"
              className="text-lg font-black text-[#241B19]"
            >
              {activeModal.nextEnabled
                ? 'Ativar lançamento em Redenção?'
                : 'Desativar lançamento?'}
            </h3>

            <p className="text-sm font-semibold text-[#6B625E] leading-relaxed">
              {activeModal.nextEnabled
                ? 'Os clientes passarão a ver o app completo e poderão fazer pedidos.'
                : 'O app volta para a tela de pré-lançamento e os clientes não poderão fazer pedidos.'}
            </p>

            <div className="pt-1 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="min-h-[44px] px-4 py-2 rounded-[12px] border border-[#D5CCC4] bg-white hover:bg-[#F8F6F2] text-[#241B19] text-sm font-bold transition cursor-pointer whitespace-nowrap"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmModal}
                className="min-h-[44px] px-5 py-2 rounded-[12px] bg-[#C62828] hover:bg-[#AE2121] text-white text-sm font-extrabold transition cursor-pointer whitespace-nowrap"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
