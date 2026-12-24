import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Eye,
  History,
  LayoutGrid,
  LogOut,
  Pause,
  Pencil,
  Percent,
  Play,
  Radio,
  Receipt,
  Tag,
  X,
} from 'lucide-react';

type AdsTabKey = 'painel' | 'fila' | 'valores' | 'no_ar';

type AdSpaceId =
  | 'story_48h'
  | 'card_142x188'
  | 'banner_topo'
  | 'selo_fome_20m'
  | 'vitrine_entrega_gratis';

interface AdSpacePriceItem {
  id: AdSpaceId;
  name: string;
  historyLabel: string;
  price: number | null;
  active: boolean;
  isPackageMember: boolean;
}

interface PendingPixRequest {
  id: string;
  restaurant: string;
  spaceId: AdSpaceId;
  spaceName: string;
  value: number;
  submittedAt: string;
  pixReference: string;
  payerName: string;
}

interface RunningAdItem {
  id: string;
  restaurant: string;
  spaceId: AdSpaceId;
  spaceName: string;
  value: number;
  timeRemainingLabel: string;
  paused: boolean;
}

interface SaboroAdsOwnerPanelProps {
  onGoToClientApp: () => void;
  embedded?: boolean;
  initialTab?: AdsTabKey;
  onOpenFullScreen?: () => void;
  sharedPricing?: {
    story48hPrice: number | null;
    cardPrice: number;
    bannerPrice: number;
    fomePrice: number;
    vitrinePrice: number;
    discountPct: number;
  };
  onSyncSpacePrice?: (spaceId: AdSpaceId, price: number) => void;
  onSyncDiscountPct?: (discountPct: number) => void;
}

const INITIAL_SPACES: AdSpacePriceItem[] = [
  {
    id: 'story_48h',
    name: 'Story Ads (48h)',
    historyLabel: 'Story Ads (48h)',
    price: 14.9,
    active: true,
    isPackageMember: false,
  },
  {
    id: 'card_142x188',
    name: 'Card 142x188',
    historyLabel: 'Card 142x188',
    price: 24.9,
    active: true,
    isPackageMember: true,
  },
  {
    id: 'banner_topo',
    name: 'Banner em Destaque (Topo)',
    historyLabel: 'Banner',
    price: 49.99,
    active: true,
    isPackageMember: true,
  },
  {
    id: 'selo_fome_20m',
    name: 'Selo & Lista FOME 20m',
    historyLabel: 'Selo FOME 20m',
    price: 39.9,
    active: true,
    isPackageMember: true,
  },
  {
    id: 'vitrine_entrega_gratis',
    name: 'Vitrine Entrega Grátis',
    historyLabel: 'Vitrine Entrega Grátis',
    price: 29.9,
    active: true,
    isPackageMember: true,
  },
];

const INITIAL_PENDING_REQUESTS: PendingPixRequest[] = [
  {
    id: 'pix-req-1',
    restaurant: 'Brasa Burger',
    spaceId: 'banner_topo',
    spaceName: 'Banner em Destaque (Topo)',
    value: 49.99,
    submittedAt: 'Hoje, 14:12',
    pixReference: 'E00416968202612101412BR',
    payerName: 'Brasa Burger Lanches LTDA',
  },
  {
    id: 'pix-req-2',
    restaurant: 'Pizzaria Bella Massa',
    spaceId: 'selo_fome_20m',
    spaceName: 'Selo & Lista FOME 20m',
    value: 39.9,
    submittedAt: 'Hoje, 13:48',
    pixReference: 'E18236120202612101348PM',
    payerName: 'Bella Massa Forneria ME',
  },
  {
    id: 'pix-req-3',
    restaurant: 'Açaí Tropical',
    spaceId: 'card_142x188',
    spaceName: 'Card 142x188',
    value: 24.9,
    submittedAt: 'Hoje, 12:35',
    pixReference: 'E60701190202612101235AT',
    payerName: 'Tropical Açaí & Cia',
  },
];

const INITIAL_RUNNING_ADS: RunningAdItem[] = [
  {
    id: 'ad-run-1',
    restaurant: 'Sabor & Brasa',
    spaceId: 'banner_topo',
    spaceName: 'Banner em Destaque (Topo)',
    value: 49.99,
    timeRemainingLabel: '5 dias restantes',
    paused: false,
  },
  {
    id: 'ad-run-2',
    restaurant: 'Cantina Paulista',
    spaceId: 'vitrine_entrega_gratis',
    spaceName: 'Vitrine Entrega Grátis',
    value: 29.9,
    timeRemainingLabel: '3 dias restantes',
    paused: false,
  },
];

const INITIAL_PRICE_HISTORY: string[] = ['Banner: R$ 39,90 para R$ 49,90'];

function formatCurrencyBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parsePositiveDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized || !/^\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
}

const PixReceiptThumb: React.FC<{
  request: PendingPixRequest;
  onInspect: () => void;
}> = ({ request, onInspect }) => {
  return (
    <button
      type="button"
      onClick={onInspect}
      aria-label={`Ver comprovante PIX de ${request.restaurant}`}
      className="group relative w-[68px] h-[84px] min-h-[44px] rounded-2xl border border-[#E9DCC8] bg-[#FDF6EC] p-2 flex flex-col justify-between text-left shrink-0 hover:border-[#C62F2B]/50 active:scale-[0.98] transition cursor-pointer"
    >
      <div className="flex items-center justify-between gap-1">
        <Receipt className="w-3.5 h-3.5 text-[#C62F2B]" strokeWidth={2} />
        <Eye className="w-3 h-3 text-[#7A6F67] group-hover:text-[#1F1A17]" strokeWidth={2} />
      </div>
      <div className="space-y-1">
        <div className="h-1.5 w-9 rounded-full bg-[#E9DCC8]" />
        <div className="h-1.5 w-11 rounded-full bg-[#E9DCC8]" />
        <p className="text-[10px] font-semibold text-[#1F1A17] tabular-nums leading-tight truncate">
          {formatCurrencyBRL(request.value)}
        </p>
      </div>
      <span className="text-[9px] font-semibold text-[#7A6F67] leading-none">
        PIX
      </span>
    </button>
  );
};

export const SaboroAdsOwnerPanel: React.FC<SaboroAdsOwnerPanelProps> = ({
  onGoToClientApp,
  embedded = false,
  initialTab = 'painel',
  onOpenFullScreen,
  sharedPricing,
  onSyncSpacePrice,
  onSyncDiscountPct,
}) => {
  const [activeTab, setActiveTab] = useState<AdsTabKey>(initialTab);
  const [signedOut, setSignedOut] = useState(false);

  const [weeklyRevenue, setWeeklyRevenue] = useState<number>(79.8);
  const [pendingRequests, setPendingRequests] =
    useState<PendingPixRequest[]>(INITIAL_PENDING_REQUESTS);
  const [runningAds, setRunningAds] = useState<RunningAdItem[]>(INITIAL_RUNNING_ADS);
  const [spaces, setSpaces] = useState<AdSpacePriceItem[]>(() => {
    if (!sharedPricing) return INITIAL_SPACES;
    return INITIAL_SPACES.map((sp) => {
      if (sp.id === 'story_48h') return { ...sp, price: sharedPricing.story48hPrice };
      if (sp.id === 'card_142x188') return { ...sp, price: sharedPricing.cardPrice };
      if (sp.id === 'banner_topo') return { ...sp, price: sharedPricing.bannerPrice };
      if (sp.id === 'selo_fome_20m') return { ...sp, price: sharedPricing.fomePrice };
      if (sp.id === 'vitrine_entrega_gratis') return { ...sp, price: sharedPricing.vitrinePrice };
      return sp;
    });
  });
  const [priceHistory, setPriceHistory] = useState<string[]>(INITIAL_PRICE_HISTORY);

  const [editingSpaceId, setEditingSpaceId] = useState<AdSpaceId | null>(null);
  const [editingPriceInput, setEditingPriceInput] = useState('');
  const [priceValidationError, setPriceValidationError] = useState('');

  const [discountPct, setDiscountPct] = useState<number>(sharedPricing?.discountPct ?? 25);
  const [previousDiscountPct, setPreviousDiscountPct] = useState<number>(
    sharedPricing?.discountPct ?? 25
  );
  const [editingDiscount, setEditingDiscount] = useState(false);
  const [discountInput, setDiscountInput] = useState(String(sharedPricing?.discountPct ?? 25));
  const [discountError, setDiscountError] = useState('');

  const [inspectedReceipt, setInspectedReceipt] = useState<PendingPixRequest | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (embedded) return;
    const prevTitle = document.title;
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.title = 'Saborô Ads - Painel do Dono';
    document.documentElement.style.backgroundColor = '#FDF6EC';
    document.body.style.backgroundColor = '#FDF6EC';
    if (metaTheme) {
      metaTheme.setAttribute('content', '#FDF6EC');
    }

    return () => {
      document.title = prevTitle;
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, [embedded]);

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = window.setTimeout(() => setFeedbackMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  const activeRunningCount = useMemo(
    () => runningAds.filter((ad) => !ad.paused).length,
    [runningAds]
  );

  const packageSingleSum = useMemo(() => {
    return spaces
      .filter((space) => space.isPackageMember)
      .reduce((sum, space) => sum + (space.price ?? 0), 0);
  }, [spaces]);

  const effectiveDiscountPct = useMemo(() => {
    if (!editingDiscount) return discountPct;
    const normalized = discountInput.trim().replace(',', '.');
    const parsed = Number(normalized);
    if (normalized && Number.isFinite(parsed) && parsed > 0 && parsed < 100) {
      return Math.round(parsed * 100) / 100;
    }
    return discountPct;
  }, [editingDiscount, discountInput, discountPct]);

  const packageFinalPrice = useMemo(() => {
    const multiplier = Math.max(0, 100 - effectiveDiscountPct) / 100;
    return Math.round(packageSingleSum * multiplier * 100) / 100;
  }, [packageSingleSum, effectiveDiscountPct]);

  const handleApproveRequest = (req: PendingPixRequest) => {
    const isStory = req.spaceId === 'story_48h';
    const newRunningAd: RunningAdItem = {
      id: `ad-live-${Date.now()}-${req.id}`,
      restaurant: req.restaurant,
      spaceId: req.spaceId,
      spaceName: req.spaceName,
      value: req.value,
      timeRemainingLabel: isStory ? '48h restantes' : '7 dias restantes',
      paused: false,
    };

    setPendingRequests((prev) => prev.filter((item) => item.id !== req.id));
    setRunningAds((prev) => [newRunningAd, ...prev]);
    setWeeklyRevenue((prev) => Math.round((prev + req.value) * 100) / 100);
    if (inspectedReceipt?.id === req.id) {
      setInspectedReceipt(null);
    }
    setFeedbackMessage(`${req.restaurant} aprovado e publicado em No ar.`);
  };

  const handleRejectRequest = (req: PendingPixRequest) => {
    setPendingRequests((prev) => prev.filter((item) => item.id !== req.id));
    if (inspectedReceipt?.id === req.id) {
      setInspectedReceipt(null);
    }
    setFeedbackMessage(`Solicitação de ${req.restaurant} recusada.`);
  };

  const handleStartEditPrice = (space: AdSpacePriceItem) => {
    setEditingSpaceId(space.id);
    setEditingPriceInput(
      space.price !== null ? space.price.toFixed(2).replace('.', ',') : ''
    );
    setPriceValidationError('');
  };

  const handleCancelEditPrice = () => {
    setEditingSpaceId(null);
    setEditingPriceInput('');
    setPriceValidationError('');
  };

  const handleSaveSpacePrice = (space: AdSpacePriceItem) => {
    const parsed = parsePositiveDecimalInput(editingPriceInput);
    if (parsed === null) {
      setPriceValidationError('Informe um valor válido acima de R$ 0,00.');
      return;
    }

    const oldLabel =
      space.price !== null ? formatCurrencyBRL(space.price) : 'sem valor';
    const newLabel = formatCurrencyBRL(parsed);

    setSpaces((prev) =>
      prev.map((item) =>
        item.id === space.id ? { ...item, price: parsed } : item
      )
    );
    onSyncSpacePrice?.(space.id, parsed);

    if (space.price !== parsed) {
      setPriceHistory((prev) => [
        `${space.historyLabel}: ${oldLabel} para ${newLabel}`,
        ...prev,
      ]);
    }

    setEditingSpaceId(null);
    setEditingPriceInput('');
    setPriceValidationError('');
    setFeedbackMessage(`Valor de ${space.name} salvo.`);
  };

  const handleToggleSpaceActive = (spaceId: AdSpaceId) => {
    setSpaces((prev) =>
      prev.map((item) =>
        item.id === spaceId ? { ...item, active: !item.active } : item
      )
    );
  };

  const handleSaveDiscount = () => {
    const normalized = discountInput.trim().replace(',', '.');
    const parsed = Number(normalized);
    if (!normalized || !Number.isFinite(parsed) || parsed <= 0 || parsed >= 100) {
      setDiscountError('Informe um desconto entre 1% e 99%.');
      return;
    }
    const cleanDiscount = Math.round(parsed * 100) / 100;
    setDiscountPct(cleanDiscount);
    setPreviousDiscountPct(cleanDiscount);
    onSyncDiscountPct?.(cleanDiscount);
    setDiscountInput(String(cleanDiscount).replace('.', ','));
    setEditingDiscount(false);
    setDiscountError('');
    setFeedbackMessage('Desconto do pacote atualizado.');
  };

  const handleToggleRunningAdPause = (adId: string) => {
    setRunningAds((prev) =>
      prev.map((ad) => (ad.id === adId ? { ...ad, paused: !ad.paused } : ad))
    );
  };

  const navItems = [
    { id: 'painel' as const, label: 'Painel', Icon: LayoutGrid },
    { id: 'fila' as const, label: 'Fila', Icon: Clock },
    { id: 'valores' as const, label: 'Valores', Icon: Tag },
    { id: 'no_ar' as const, label: 'No ar', Icon: Radio },
  ];

  return (
    <div
      className={
        embedded
          ? "w-full flex justify-center font-['Inter',sans-serif] text-[#1F1A17]"
          : "min-h-dvh w-full bg-[#FDF6EC] text-[#1F1A17] font-['Inter',sans-serif] flex justify-center"
      }
    >
      <div
        className={
          embedded
            ? 'w-full max-w-[430px] bg-[#FDF6EC] rounded-[24px] border border-[#E9DCC8] p-4 sm:p-5 flex flex-col relative space-y-4'
            : 'w-full max-w-[430px] min-h-dvh flex flex-col relative'
        }
      >
        {/* Barra Superior */}
        {!embedded && (
          <header className="sticky top-0 z-30 bg-[#FDF6EC]/95 backdrop-blur-md border-b border-[#E9DCC8] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))]">
            <div className="px-4 h-16 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onGoToClientApp}
                className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/40 active:scale-[0.98] text-xs font-semibold text-[#1F1A17] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#1F1A17] shrink-0" strokeWidth={2} />
                <span>App Cliente</span>
              </button>

              <span className="px-3.5 py-1.5 rounded-full bg-[#1F1A17] text-[#FDF6EC] text-xs font-semibold tracking-tight whitespace-nowrap shrink-0">
                Dono
              </span>

              <button
                type="button"
                onClick={() => setSignedOut(true)}
                className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/40 active:scale-[0.98] text-xs font-semibold text-[#C62F2B] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>Sair</span>
              </button>
            </div>
          </header>
        )}

        {/* Feedback Inline Discreto */}
        {feedbackMessage && (
          <div
            role="status"
            className="fixed top-[calc(env(safe-area-inset-top,0px)+72px)] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[398px] bg-[#1F1A17] text-[#FDF6EC] pl-4 pr-1.5 py-1 rounded-full shadow-lg flex items-center justify-between gap-2 text-xs font-medium"
          >
            <span className="truncate">{feedbackMessage}</span>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              aria-label="Fechar aviso"
              className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center shrink-0 text-[#FDF6EC]/80 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        )}

        {!embedded && signedOut ? (
          <main className="flex-1 px-4 py-8 flex flex-col justify-center">
            <section className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 text-center space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#7A6F67]">
                  Saborô Ads - Painel do Dono
                </p>
                <h1 className="text-xl font-bold text-[#1F1A17] tracking-tight">
                  Sessão encerrada
                </h1>
                <p className="text-sm text-[#6B5F57] leading-relaxed">
                  Você saiu do painel administrativo de anúncios. Volte quando quiser gerenciar preços e aprovações.
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setSignedOut(false)}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-white text-sm font-semibold transition cursor-pointer"
                >
                  Entrar novamente no Painel
                </button>
                <button
                  type="button"
                  onClick={onGoToClientApp}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/40 text-[#1F1A17] text-sm font-semibold transition cursor-pointer"
                >
                  Ir para o App Cliente
                </button>
              </div>
            </section>
          </main>
        ) : (
          <>
            {/* Área Principal */}
            <div
              className={
                embedded
                  ? 'space-y-4'
                  : 'flex-1 px-4 pt-5 pb-[calc(92px+env(safe-area-inset-bottom,0px))] space-y-5'
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <h2 className="text-xl font-bold tracking-tight text-[#1F1A17]">
                    Saborô Ads - Painel do Dono
                  </h2>
                  <p className="text-xs text-[#6B5F57]">
                    Gestão comercial de espaços patrocinados para restaurantes
                  </p>
                </div>
                {embedded && onOpenFullScreen && (
                  <button
                    type="button"
                    onClick={onOpenFullScreen}
                    className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] whitespace-nowrap shrink-0 transition cursor-pointer"
                  >
                    Tela cheia
                  </button>
                )}
              </div>

              {embedded && (
                <div
                  role="tablist"
                  aria-label="Navegação do Saborô Ads"
                  className="grid grid-cols-4 gap-1.5 bg-white rounded-full border border-[#E9DCC8] p-1"
                >
                  {navItems.map(({ id, label, Icon }) => {
                    const isActive = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveTab(id)}
                        className={`min-h-[44px] px-2 py-2 rounded-full text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer ${
                          isActive
                            ? 'bg-[#C62F2B] text-white'
                            : 'text-[#7A6F67] hover:text-[#1F1A17]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ABA 1: PAINEL */}
              {activeTab === 'painel' && (
                <section aria-label="Resumo do painel" className="space-y-4">
                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-1">
                    <p className="text-xs font-medium text-[#6B5F57]">
                      Receita da semana
                    </p>
                    <p className="text-3xl font-bold tracking-tight text-[#1F1A17] tabular-nums">
                      {formatCurrencyBRL(weeklyRevenue)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('no_ar')}
                      className="min-h-[44px] bg-white rounded-[24px] border border-[#E9DCC8] p-5 text-left hover:border-[#C62F2B]/45 active:scale-[0.99] transition cursor-pointer space-y-1"
                    >
                      <p className="text-xs font-medium text-[#6B5F57]">
                        Anúncios ativos
                      </p>
                      <p className="text-2xl font-bold text-[#1F1A17] tabular-nums">
                        {activeRunningCount}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('fila')}
                      className="min-h-[44px] bg-white rounded-[24px] border border-[#E9DCC8] p-5 text-left hover:border-[#C62F2B]/45 active:scale-[0.99] transition cursor-pointer space-y-1"
                    >
                      <p className="text-xs font-medium text-[#6B5F57]">
                        PIX para aprovar
                      </p>
                      <p className="text-2xl font-bold text-[#C62F2B] tabular-nums">
                        {pendingRequests.length}
                      </p>
                    </button>
                  </div>

                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] divide-y divide-[#E9DCC8] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setActiveTab('fila')}
                      className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FDF6EC]/70 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1F1A17]">
                          Fila de aprovação
                        </p>
                        <p className="text-xs text-[#6B5F57]">
                          {pendingRequests.length === 0
                            ? 'Nenhum comprovante pendente'
                            : `${pendingRequests.length} comprovante(s) aguardando revisão`}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#7A6F67] shrink-0" strokeWidth={2} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('valores')}
                      className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FDF6EC]/70 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1F1A17]">
                          Valores dos espaços
                        </p>
                        <p className="text-xs text-[#6B5F57] tabular-nums">
                          Pacote completo por {formatCurrencyBRL(packageFinalPrice)}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#7A6F67] shrink-0" strokeWidth={2} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('no_ar')}
                      className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FDF6EC]/70 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1F1A17]">
                          No ar agora
                        </p>
                        <p className="text-xs text-[#6B5F57] tabular-nums">
                          {runningAds.length} campanha(s) cadastrada(s)
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#7A6F67] shrink-0" strokeWidth={2} />
                    </button>
                  </div>
                </section>
              )}

              {/* ABA 2: FILA DE APROVAÇÃO */}
              {activeTab === 'fila' && (
                <section aria-label="Fila de aprovação" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#1F1A17]">
                      Fila de aprovação
                    </h2>
                    <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                      {pendingRequests.length} pendente(s)
                    </span>
                  </div>

                  {pendingRequests.length === 0 ? (
                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-7 text-center space-y-1.5">
                      <p className="text-sm font-semibold text-[#1F1A17]">
                        Nenhum PIX para aprovar
                      </p>
                      <p className="text-xs text-[#6B5F57]">
                        Novas solicitações de anúncio dos restaurantes aparecerão aqui.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {pendingRequests.map((req) => (
                        <article
                          key={req.id}
                          className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <h3 className="text-base font-bold text-[#1F1A17] truncate">
                                {req.restaurant}
                              </h3>
                              <p className="text-xs font-medium text-[#6B5F57]">
                                {req.spaceName}
                              </p>
                              <div className="flex items-center gap-2 pt-0.5 text-xs text-[#6B5F57]">
                                <span className="text-sm font-bold text-[#1F1A17] tabular-nums">
                                  {formatCurrencyBRL(req.value)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{req.submittedAt}</span>
                              </div>
                            </div>

                            <PixReceiptThumb
                              request={req}
                              onInspect={() => setInspectedReceipt(req)}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleRejectRequest(req)}
                              className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/40 active:scale-[0.98] text-xs font-semibold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
                            >
                              <X className="w-4 h-4 shrink-0" strokeWidth={2} />
                              <span>Recusar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleApproveRequest(req)}
                              className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
                            >
                              <Check className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                              <span>Aprovar</span>
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* ABA 3: VALORES DOS ESPAÇOS */}
              {activeTab === 'valores' && (
                <section aria-label="Valores dos espaços" className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#1F1A17]">
                      Valores dos espaços
                    </h2>
                    <span className="text-xs font-medium text-[#6B5F57]">
                      Edição rápida
                    </span>
                  </div>

                  {/* Lista de Espaços */}
                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] divide-y divide-[#E9DCC8] overflow-hidden">
                    {spaces.map((space) => {
                      const isEditing = editingSpaceId === space.id;
                      return (
                        <div key={space.id} className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-sm font-semibold text-[#1F1A17] truncate">
                                {space.name}
                              </p>
                              <p
                                className={`text-sm tabular-nums ${
                                  space.price === null
                                    ? 'font-medium text-[#C62F2B]'
                                    : 'font-bold text-[#1F1A17]'
                                }`}
                              >
                                {space.price === null
                                  ? 'defina o valor'
                                  : formatCurrencyBRL(space.price)}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing
                                    ? handleCancelEditPrice()
                                    : handleStartEditPrice(space)
                                }
                                aria-label={`Editar valor de ${space.name}`}
                                className="min-h-[44px] min-w-[44px] rounded-full border border-[#E9DCC8] bg-[#FDF6EC] hover:border-[#C62F2B]/50 flex items-center justify-center text-[#1F1A17] transition cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" strokeWidth={2} />
                              </button>

                              <button
                                type="button"
                                role="switch"
                                aria-checked={space.active}
                                aria-label={`${space.name}: ${
                                  space.active ? 'Ativo' : 'Pausado'
                                }`}
                                onClick={() => handleToggleSpaceActive(space.id)}
                                className="min-h-[44px] px-2.5 rounded-full border border-[#E9DCC8] bg-white inline-flex items-center gap-2 cursor-pointer"
                              >
                                <span
                                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                    space.active ? 'bg-[#C62F2B]' : 'bg-[#D6C9B6]'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                                      space.active ? 'translate-x-6' : 'translate-x-1'
                                    }`}
                                  />
                                </span>
                                <span className="text-[11px] font-semibold text-[#1F1A17] whitespace-nowrap">
                                  {space.active ? 'Ativo' : 'Pausado'}
                                </span>
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="pt-1 space-y-2">
                              <div className="flex items-center gap-2">
                                <label
                                  htmlFor={`price-input-${space.id}`}
                                  className="sr-only"
                                >
                                  Novo valor para {space.name}
                                </label>
                                <div className="relative flex-1">
                                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#6B5F57]">
                                    R$
                                  </span>
                                  <input
                                    id={`price-input-${space.id}`}
                                    type="text"
                                    inputMode="decimal"
                                    value={editingPriceInput}
                                    onChange={(e) => {
                                      setEditingPriceInput(e.target.value);
                                      if (priceValidationError) {
                                        setPriceValidationError('');
                                      }
                                    }}
                                    placeholder="0,00"
                                    className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-semibold text-[#1F1A17] tabular-nums focus:outline-none focus:border-[#C62F2B]"
                                  />
                                </div>
                              </div>

                              {priceValidationError && (
                                <p className="text-xs font-medium text-[#C62F2B]">
                                  {priceValidationError}
                                </p>
                              )}

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveSpacePrice(space)}
                                  className="flex-1 min-h-[44px] px-4 py-2 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-white text-xs font-semibold transition cursor-pointer"
                                >
                                  Salvar
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCancelEditPrice}
                                  className="flex-1 min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-[#1F1A17] text-xs font-semibold transition cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Card Pacote Completo */}
                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <h3 className="text-base font-bold text-[#1F1A17]">
                          Pacote completo
                        </h3>
                        <p className="text-xs text-[#6B5F57]">
                          Card + Banner + Selo FOME + Vitrine
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (editingDiscount) {
                            setDiscountPct(previousDiscountPct);
                            setEditingDiscount(false);
                            setDiscountError('');
                          } else {
                            setPreviousDiscountPct(discountPct);
                            setDiscountInput(String(discountPct).replace('.', ','));
                            setDiscountError('');
                            setEditingDiscount(true);
                          }
                        }}
                        aria-label="Editar desconto do pacote completo"
                        className="min-h-[44px] px-3.5 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer tabular-nums"
                      >
                        <Percent className="w-3.5 h-3.5 text-[#C62F2B]" strokeWidth={2} />
                        <span>{effectiveDiscountPct}% OFF</span>
                        <Pencil className="w-3.5 h-3.5 text-[#6B5F57]" strokeWidth={2} />
                      </button>
                    </div>

                    {editingDiscount && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label="Percentual de desconto"
                            value={discountInput}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setDiscountInput(nextVal);
                              const parsed = Number(nextVal.trim().replace(',', '.'));
                              if (
                                nextVal.trim() &&
                                Number.isFinite(parsed) &&
                                parsed > 0 &&
                                parsed < 100
                              ) {
                                setDiscountPct(Math.round(parsed * 100) / 100);
                                if (discountError) setDiscountError('');
                              }
                            }}
                            placeholder="25"
                            className="flex-1 min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-semibold text-[#1F1A17] tabular-nums focus:outline-none focus:border-[#C62F2B]"
                          />
                          <button
                            type="button"
                            onClick={handleSaveDiscount}
                            className="min-h-[44px] px-5 py-2 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-white text-xs font-semibold whitespace-nowrap transition cursor-pointer"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDiscountPct(previousDiscountPct);
                              setEditingDiscount(false);
                              setDiscountError('');
                            }}
                            className="min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-[#1F1A17] text-xs font-semibold whitespace-nowrap transition cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                        {discountError && (
                          <p className="text-xs font-medium text-[#C62F2B]">
                            {discountError}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="pt-3 border-t border-[#E9DCC8] flex items-end justify-between gap-4">
                      <div>
                        <p className="text-xs text-[#6B5F57]">
                          Soma avulsa
                        </p>
                        <p className="text-sm font-semibold text-[#6B5F57] line-through tabular-nums mt-0.5">
                          {formatCurrencyBRL(packageSingleSum)}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-xs font-medium text-[#6B5F57]">
                          Valor do pacote ({effectiveDiscountPct}% desconto)
                        </p>
                        <p className="text-2xl font-bold text-[#C62F2B] tabular-nums mt-0.5">
                          {formatCurrencyBRL(packageFinalPrice)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Histórico de Alteração de Preços */}
                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-[#6B5F57]" strokeWidth={2} />
                      <h3 className="text-sm font-bold text-[#1F1A17]">
                        Histórico de alterações
                      </h3>
                    </div>

                    <ul className="space-y-2 text-xs text-[#6B5F57] tabular-nums">
                      {priceHistory.map((entry, idx) => (
                        <li
                          key={`${entry}-${idx}`}
                          className="pb-2 last:pb-0 border-b last:border-b-0 border-[#E9DCC8]/60"
                        >
                          {entry}
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}

              {/* ABA 4: NO AR AGORA */}
              {activeTab === 'no_ar' && (
                <section aria-label="No ar agora" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#1F1A17]">
                      No ar agora
                    </h2>
                    <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                      {activeRunningCount} ativo(s)
                    </span>
                  </div>

                  {runningAds.length === 0 ? (
                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-7 text-center space-y-1.5">
                      <p className="text-sm font-semibold text-[#1F1A17]">
                        Nenhum anúncio em veiculação
                      </p>
                      <p className="text-xs text-[#6B5F57]">
                        Aprove solicitações na fila para publicar novos anúncios.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {runningAds.map((ad) => (
                        <article
                          key={ad.id}
                          className={`rounded-[24px] border border-[#E9DCC8] p-4 flex items-center justify-between gap-3 transition ${
                            ad.paused
                              ? 'bg-[#F3ECE1] opacity-65'
                              : 'bg-white'
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-bold text-[#1F1A17] truncate">
                                {ad.restaurant}
                              </h3>
                              <span
                                className={`text-[11px] font-semibold whitespace-nowrap ${
                                  ad.paused ? 'text-[#6B5F57]' : 'text-[#C62F2B]'
                                }`}
                              >
                                {ad.paused ? 'Pausado' : 'No ar'}
                              </span>
                            </div>
                            <p className="text-xs text-[#6B5F57] truncate">
                              {ad.spaceName}
                            </p>
                            <p className="text-xs font-medium text-[#1F1A17] tabular-nums">
                              {ad.timeRemainingLabel} · {formatCurrencyBRL(ad.value)}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleRunningAdPause(ad.id)}
                            className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                              ad.paused
                                ? 'bg-[#C62F2B] hover:bg-[#AE2724] text-white'
                                : 'bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-[#1F1A17]'
                            }`}
                          >
                            {ad.paused ? (
                              <>
                                <Play className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                                <span>Retomar</span>
                              </>
                            ) : (
                              <>
                                <Pause className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                                <span>Pausar</span>
                              </>
                            )}
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Barra Inferior Fixa (4 Abas) */}
            {!embedded && (
              <nav
                aria-label="Navegação do Painel do Dono"
                className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-white/95 backdrop-blur-md border-t border-[#E9DCC8] pb-[env(safe-area-inset-bottom,0px)]"
              >
                <div className="grid grid-cols-4 h-16 px-2">
                  {navItems.map(({ id, label, Icon }) => {
                    const isActive = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveTab(id)}
                        className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-full transition cursor-pointer ${
                          isActive
                            ? 'text-[#C62F2B]'
                            : 'text-[#7A6F67] hover:text-[#1F1A17]'
                        }`}
                      >
                        <Icon className="w-5 h-5 shrink-0" strokeWidth={isActive ? 2.4 : 1.9} />
                        <span
                          className={`text-[11px] leading-none whitespace-nowrap ${
                            isActive ? 'font-bold' : 'font-medium'
                          }`}
                        >
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </nav>
            )}
          </>
        )}

        {/* Modal de Visualização do Comprovante PIX */}
        {inspectedReceipt && (
          <div
            onClick={() => setInspectedReceipt(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Comprovante PIX"
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[390px] bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-4 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#6B5F57]">
                    Comprovante PIX recebido
                  </p>
                  <h3 className="text-base font-bold text-[#1F1A17] mt-0.5">
                    {inspectedReceipt.restaurant}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedReceipt(null)}
                  aria-label="Fechar comprovante"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>

              <div className="rounded-[20px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B5F57]">Valor transferido</span>
                  <span className="text-base font-bold text-[#1F1A17] tabular-nums">
                    {formatCurrencyBRL(inspectedReceipt.value)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B5F57]">Espaço contratado</span>
                  <span className="font-semibold text-[#1F1A17] text-right">
                    {inspectedReceipt.spaceName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B5F57]">Pagador</span>
                  <span className="font-semibold text-[#1F1A17] text-right">
                    {inspectedReceipt.payerName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B5F57]">Horário</span>
                  <span className="font-medium text-[#1F1A17] tabular-nums">
                    {inspectedReceipt.submittedAt}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E9DCC8] space-y-0.5">
                  <span className="text-[#6B5F57] block">ID da transação</span>
                  <span className="font-mono text-[11px] text-[#1F1A17] break-all">
                    {inspectedReceipt.pixReference}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleRejectRequest(inspectedReceipt)}
                  className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] transition cursor-pointer"
                >
                  Recusar
                </button>
                <button
                  type="button"
                  onClick={() => handleApproveRequest(inspectedReceipt)}
                  className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-semibold text-white transition cursor-pointer"
                >
                  Aprovar PIX
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
