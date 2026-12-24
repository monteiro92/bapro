import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  Megaphone,
  Package,
  Power,
  Ticket,
  Upload,
  UtensilsCrossed,
  X,
  XCircle,
} from 'lucide-react';
import {
  mapStorageUploadError,
  processImageForUpload,
  uploadImageToFirebaseStorage,
} from '../utils/imageUpload';

type RestaurantMainTab = 'pedidos' | 'cardapio' | 'cupons' | 'ads';
type AdsOfferSegment = 'unico' | 'pacote';
type SheetStep = 'config' | 'payment' | 'confirmation';
type MyAdStatus = 'pendente' | 'no_ar' | 'recusado';

type AdSpaceKey =
  | 'story_48h'
  | 'card_142x188'
  | 'banner_topo'
  | 'selo_fome_20m'
  | 'vitrine_entrega_gratis'
  | 'pacote_completo';

interface AdSpaceCatalogItem {
  id: Exclude<AdSpaceKey, 'pacote_completo'>;
  name: string;
  description: string;
  price: number | null;
  priceLabel: string;
}

interface SwatchOption {
  id: string;
  label: string;
  hex: string;
  gradientBottom: string;
}

interface ArtPresetOption {
  id: string;
  label: string;
  src: string;
}

interface MyAdItem {
  id: string;
  spaceId: AdSpaceKey;
  spaceName: string;
  title: string;
  price: number | null;
  status: MyAdStatus;
  daysLeft?: number;
  rejectionReason?: string;
  receiptName?: string;
  accentColor: string;
  artSrc: string;
  createdAtLabel: string;
}

interface SampleOrder {
  id: string;
  customer: string;
  itemsSummary: string;
  total: number;
  status: 'novo' | 'preparo' | 'entrega';
  timeLabel: string;
}

interface SampleMenuItem {
  id: string;
  name: string;
  price: number;
  available: boolean;
}

interface SampleCouponItem {
  id: string;
  code: string;
  description: string;
  active: boolean;
}

const ART_VECTOR_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
      <rect width="240" height="180" fill="#2A1810"/>
      <ellipse cx="120" cy="144" rx="82" ry="18" fill="#170D08"/>
      <path d="M54 78C54 44 82 28 120 28C158 28 186 44 186 78H54Z" fill="#D97706"/>
      <path d="M62 75C65 48 89 35 120 35C151 35 175 48 178 75H62Z" fill="#F59E0B"/>
      <ellipse cx="90" cy="52" rx="5" ry="2.6" transform="rotate(-16 90 52)" fill="#FEF3C7"/>
      <ellipse cx="120" cy="46" rx="5" ry="2.6" transform="rotate(8 120 46)" fill="#FEF3C7"/>
      <ellipse cx="148" cy="54" rx="5" ry="2.6" transform="rotate(18 148 54)" fill="#FEF3C7"/>
      <path d="M46 84C56 76 72 78 84 84C96 76 112 78 124 84C136 76 152 78 164 84C176 76 190 78 196 84C190 92 174 94 162 88C148 94 134 92 122 88C108 94 94 92 80 88C66 94 52 92 46 84Z" fill="#22C55E"/>
      <path d="M54 89H186L176 104L154 94L134 106L114 94L92 105L70 95L54 89Z" fill="#FACC15"/>
      <rect x="50" y="96" width="140" height="22" rx="11" fill="#5C2D16"/>
      <path d="M56 121H184V131C184 140 176 147 166 147H74C64 147 56 140 56 131V121Z" fill="#D97706"/>
    </svg>`
  );

const ART_PRESETS: ArtPresetOption[] = [
  {
    id: 'classic',
    label: 'Smash Clássico',
    src: '/src/assets/images/burger_classic_ad_1796909049182.jpg',
  },
  {
    id: 'combo',
    label: 'Combo Fritas',
    src: '/src/assets/images/burger_combo_ad_1796909052573.jpg',
  },
  {
    id: 'bacon',
    label: 'Bacon Cheddar',
    src: '/src/assets/images/burger_bacon_ad_1796909050256.jpg',
  },
  {
    id: 'artesanal',
    label: 'Artesanal Grill',
    src: ART_VECTOR_SVG,
  },
];

const CARD_SWATCHES: SwatchOption[] = [
  {
    id: 'orange',
    label: 'Laranja',
    hex: '#EA580C',
    gradientBottom: '#C2410C',
  },
  {
    id: 'red',
    label: 'Vermelho',
    hex: '#C62F2B',
    gradientBottom: '#991B1B',
  },
  {
    id: 'dark',
    label: 'Grafite',
    hex: '#1F1A17',
    gradientBottom: '#3A312C',
  },
  {
    id: 'amber',
    label: 'Âmbar',
    hex: '#D97706',
    gradientBottom: '#B45309',
  },
];

const CLICK_ACTIONS = [
  'Abrir cardápio de Brasil Burger',
  'Destacar Combo Smash Duplo',
  'Aplicar cupom da loja no carrinho',
  'Ir direto para Mais Pedidos',
];

const SINGLE_SPACES: AdSpaceCatalogItem[] = [
  {
    id: 'story_48h',
    name: 'Story Ads (48h)',
    description: 'Destaque no topo dos Stories do App Cliente durante 48 horas.',
    price: 14.9,
    priceLabel: 'R$ 14,90 / 48h',
  },
  {
    id: 'card_142x188',
    name: 'Card 142x188 (carrossel da Home)',
    description: 'Card exclusivo da loja no carrossel principal da tela inicial.',
    price: 24.9,
    priceLabel: 'R$ 24,90 / 7 dias',
  },
  {
    id: 'banner_topo',
    name: 'Banner em Destaque (Topo)',
    description: 'Banner largo no topo da Home com máxima exposição na cidade.',
    price: 49.99,
    priceLabel: 'R$ 49,99 / 7 dias',
  },
  {
    id: 'selo_fome_20m',
    name: 'Selo & Lista FOME 20m',
    description: 'Selo de entrega expressa e posição garantida na lista FOME 20m.',
    price: 39.9,
    priceLabel: 'R$ 39,90 / 7 dias',
  },
  {
    id: 'vitrine_entrega_gratis',
    name: 'Vitrine Tudo com Entrega Grátis',
    description: 'Exibição na vitrine promocional sem taxa de entrega para clientes.',
    price: 29.9,
    priceLabel: 'R$ 29,90 / 7 dias',
  },
];

const PACKAGE_OLD_PRICE = 144.6;
const PACKAGE_NEW_PRICE = 108.45;
const PACKAGE_SAVINGS = 36.15;

const FAKE_PIX_CODE =
  '00020126580014br.gov.bcb.pix0136master.ads@saboro.app.br5204000053039865802BR5913SABORO MASTER6008REDENCAO62070503***6304B7F9';

const INITIAL_MY_ADS: MyAdItem[] = [
  {
    id: 'my-ad-1',
    spaceId: 'banner_topo',
    spaceName: 'Banner em Destaque (Topo)',
    title: 'Festival Smash com Cheddar',
    price: 49.99,
    status: 'no_ar',
    daysLeft: 5,
    accentColor: '#C62F2B',
    artSrc: ART_PRESETS[0].src,
    createdAtLabel: 'Ativo há 2 dias',
  },
  {
    id: 'my-ad-2',
    spaceId: 'selo_fome_20m',
    spaceName: 'Selo & Lista FOME 20m',
    title: 'Entrega em até 20 minutos',
    price: 39.9,
    status: 'pendente',
    receiptName: 'comprovante_pix_fome20.png',
    accentColor: '#EA580C',
    artSrc: ART_PRESETS[1].src,
    createdAtLabel: 'Enviado hoje',
  },
  {
    id: 'my-ad-3',
    spaceId: 'vitrine_entrega_gratis',
    spaceName: 'Vitrine Tudo com Entrega Grátis',
    title: 'Frete grátis no bairro Centro',
    price: 29.9,
    status: 'recusado',
    rejectionReason: 'Comprovante ilegível',
    accentColor: '#1F1A17',
    artSrc: ART_PRESETS[2].src,
    createdAtLabel: 'Ontem',
  },
];

const INITIAL_ORDERS: SampleOrder[] = [
  {
    id: 'SB-1042',
    customer: 'Mariana Costa',
    itemsSummary: '2x Smash Duplo + 1x Fritas G',
    total: 68.8,
    status: 'novo',
    timeLabel: 'Há 4 min',
  },
  {
    id: 'SB-1041',
    customer: 'Lucas Ferreira',
    itemsSummary: '1x Bacon Cheddar + 1x Refri Lata',
    total: 39.9,
    status: 'preparo',
    timeLabel: 'Há 14 min',
  },
];

const INITIAL_MENU: SampleMenuItem[] = [
  { id: 'menu-1', name: 'Smash Clássico Brasil', price: 24.9, available: true },
  { id: 'menu-2', name: 'Combo Duplo + Fritas', price: 38.9, available: true },
  { id: 'menu-3', name: 'Bacon Cheddar Artesanal', price: 32.9, available: true },
];

const INITIAL_COUPONS: SampleCouponItem[] = [
  {
    id: 'cup-1',
    code: 'BRASIL10',
    description: '10% OFF acima de R$ 40,00',
    active: true,
  },
  {
    id: 'cup-2',
    code: 'FRETEZERO',
    description: 'Entrega grátis na primeira compra',
    active: false,
  },
];

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const SaboroAdsRestaurantPanel: React.FC = () => {
  const [storeOpen, setStoreOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<RestaurantMainTab>('ads');
  const [offerSegment, setOfferSegment] = useState<AdsOfferSegment>('unico');

  const [myAds, setMyAds] = useState<MyAdItem[]>(INITIAL_MY_ADS);
  const [orders, setOrders] = useState<SampleOrder[]>(INITIAL_ORDERS);
  const [menuItems, setMenuItems] = useState<SampleMenuItem[]>(INITIAL_MENU);
  const [coupons, setCoupons] = useState<SampleCouponItem[]>(INITIAL_COUPONS);

  const [activeSheetSpace, setActiveSheetSpace] = useState<{
    id: AdSpaceKey;
    name: string;
    price: number | null;
    priceLabel: string;
  } | null>(null);
  const [sheetStep, setSheetStep] = useState<SheetStep>('config');

  // Creative form state
  const [adTitle, setAdTitle] = useState('Combo Smash Brasil');
  const [selectedSwatchId, setSelectedSwatchId] = useState<string>('orange');
  const [selectedArtId, setSelectedArtId] = useState<string>(ART_PRESETS[0].id);
  const [uploadedArtUrl, setUploadedArtUrl] = useState<string | null>(null);
  const [uploadedArtName, setUploadedArtName] = useState<string>('');
  const [clickAction, setClickAction] = useState<string>(CLICK_ACTIONS[0]);
  const [formError, setFormError] = useState<string>('');

  // Payment step state
  const [pixCopied, setPixCopied] = useState(false);
  const [receiptFileName, setReceiptFileName] = useState<string>('');
  const [paymentError, setPaymentError] = useState<string>('');

  const pngInputRef = useRef<HTMLInputElement | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const prevTitle = document.title;
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.title = 'Saborô Ads - Painel do Restaurante';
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
  }, []);

  const selectedSwatch = useMemo(
    () => CARD_SWATCHES.find((s) => s.id === selectedSwatchId) || CARD_SWATCHES[0],
    [selectedSwatchId]
  );

  const activeArtSrc = useMemo(() => {
    if (selectedArtId === 'custom_upload' && uploadedArtUrl) {
      return uploadedArtUrl;
    }
    return ART_PRESETS.find((a) => a.id === selectedArtId)?.src || ART_PRESETS[0].src;
  }, [selectedArtId, uploadedArtUrl]);

  const isCardSpace = activeSheetSpace?.id === 'card_142x188';
  const maxTitleLength = isCardSpace ? 28 : 42;

  const openPurchaseSheet = (space: {
    id: AdSpaceKey;
    name: string;
    price: number | null;
    priceLabel: string;
  }) => {
    setActiveSheetSpace(space);
    setSheetStep('config');
    setAdTitle(
      space.id === 'card_142x188'
        ? 'Combo Smash Brasil'
        : space.id === 'story_48h'
        ? 'Oferta Relâmpago Hoje'
        : space.id === 'pacote_completo'
        ? 'Semana Smash Brasil Burger'
        : 'Brasil Burger em Destaque'
    );
    setSelectedSwatchId('orange');
    setSelectedArtId(ART_PRESETS[0].id);
    setUploadedArtUrl(null);
    setUploadedArtName('');
    setClickAction(CLICK_ACTIONS[0]);
    setFormError('');
    setPixCopied(false);
    setReceiptFileName('');
    setPaymentError('');
  };

  const closeSheet = () => {
    setActiveSheetSpace(null);
    setFormError('');
    setPaymentError('');
  };

  const handlePngUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processImageForUpload(file);
      try {
        const uploaded = await uploadImageToFirebaseStorage({
          blob: processed.blob,
          prefix: 'story',
        });
        setUploadedArtUrl(uploaded.url);
        setUploadedArtName(file.name);
        setSelectedArtId('custom_upload');
        setFormError('');
      } finally {
        URL.revokeObjectURL(processed.previewUrl);
      }
    } catch (err) {
      setFormError(mapStorageUploadError(err));
    } finally {
      e.target.value = '';
    }
  };

  const handleAdvanceToPayment = () => {
    const trimmed = adTitle.trim();
    if (!trimmed) {
      setFormError('Informe um título para o anúncio antes de continuar.');
      return;
    }
    if (isCardSpace && trimmed.length > 28) {
      setFormError('O título do Card deve ter no máximo 28 caracteres.');
      return;
    }
    if (!activeArtSrc) {
      setFormError('Escolha uma arte ou envie uma imagem PNG.');
      return;
    }
    setFormError('');
    setSheetStep('payment');
  };

  const handleCopyPix = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(FAKE_PIX_CODE);
      }
      setPixCopied(true);
      window.setTimeout(() => setPixCopied(false), 2400);
    } catch {
      setPixCopied(true);
      window.setTimeout(() => setPixCopied(false), 2400);
    }
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptFileName(file.name);
    setPaymentError('');
  };

  const handleConfirmSubmission = () => {
    if (!activeSheetSpace) return;
    if (!receiptFileName.trim()) {
      setPaymentError('Envie o comprovante do PIX para concluir a solicitação.');
      return;
    }

    const newItem: MyAdItem = {
      id: `my-ad-${Date.now()}`,
      spaceId: activeSheetSpace.id,
      spaceName: activeSheetSpace.name,
      title: adTitle.trim(),
      price: activeSheetSpace.price,
      status: 'pendente',
      receiptName: receiptFileName,
      accentColor: selectedSwatch.hex,
      artSrc: activeArtSrc,
      createdAtLabel: 'Agora mesmo',
    };

    setMyAds((prev) => [newItem, ...prev]);
    setPaymentError('');
    setSheetStep('confirmation');
  };

  const handleAdvanceOrder = (orderId: string) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        const nextStatus =
          ord.status === 'novo'
            ? 'preparo'
            : ord.status === 'preparo'
            ? 'entrega'
            : 'entrega';
        return { ...ord, status: nextStatus };
      })
    );
  };

  const handleToggleMenuAvailability = (menuId: string) => {
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === menuId ? { ...item, available: !item.available } : item
      )
    );
  };

  const handleToggleCoupon = (couponId: string) => {
    setCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, active: !c.active } : c))
    );
  };

  const previewDisplayTitle = adTitle.trim() || 'Combo Smash Brasil';

  return (
    <div className="min-h-dvh w-full bg-[#FDF6EC] text-[#1F1A17] font-['Inter',sans-serif] flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh flex flex-col relative">
        {/* Cabeçalho do Restaurante */}
        <header className="sticky top-0 z-30 bg-[#FDF6EC]/95 backdrop-blur-md border-b border-[#E9DCC8] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))]">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-[#1F1A17] truncate">
                Brasil Burger
              </h1>
              <p className="text-xs font-medium text-[#6B5F57] truncate">
                Redenção - PA
              </p>
            </div>

            <button
              type="button"
              onClick={() => setStoreOpen((prev) => !prev)}
              aria-pressed={storeOpen}
              className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                storeOpen
                  ? 'bg-[#C62F2B] hover:bg-[#AE2724] text-white'
                  : 'bg-white border border-[#E9DCC8] text-[#1F1A17]'
              }`}
            >
              <Power className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              <span>{storeOpen ? 'Loja aberta' : 'Loja fechada'}</span>
            </button>
          </div>

          {/* Barra de Abas: Pedidos, Cardápio, Cupons, Ads */}
          <nav
            aria-label="Seções do painel do restaurante"
            className="px-4 pb-3 grid grid-cols-4 gap-1.5"
          >
            {[
              { id: 'pedidos' as const, label: 'Pedidos', Icon: ClipboardList },
              { id: 'cardapio' as const, label: 'Cardápio', Icon: UtensilsCrossed },
              { id: 'cupons' as const, label: 'Cupons', Icon: Ticket },
              { id: 'ads' as const, label: 'Ads', Icon: Megaphone },
            ].map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`min-h-[44px] px-2 py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                    isActive
                      ? 'bg-[#C62F2B] text-white'
                      : 'bg-white border border-[#E9DCC8] text-[#1F1A17] hover:border-[#C62F2B]/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Área Principal */}
        <main className="flex-1 px-4 pt-5 pb-10 space-y-5">
          {/* ABA ADS */}
          {activeTab === 'ads' && (
            <>
              {/* Título e Resumo */}
              <section className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight text-[#1F1A17] text-balance">
                  Impulsionar Brasil Burger no App Cliente
                </h2>
                <p className="text-xs leading-relaxed text-[#6B5F57]">
                  Escolha um espaço, pague via PIX ao Master e envie o comprovante. Ativação por 7 dias.
                </p>
              </section>

              {/* Controle Segmentado */}
              <div
                role="tablist"
                aria-label="Formato de contratação"
                className="bg-white rounded-full border border-[#E9DCC8] p-1 grid grid-cols-2 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={offerSegment === 'unico'}
                  onClick={() => setOfferSegment('unico')}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    offerSegment === 'unico'
                      ? 'bg-[#C62F2B] text-white'
                      : 'text-[#1F1A17] hover:bg-[#FDF6EC]'
                  }`}
                >
                  Espaço único
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={offerSegment === 'pacote'}
                  onClick={() => setOfferSegment('pacote')}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    offerSegment === 'pacote'
                      ? 'bg-[#C62F2B] text-white'
                      : 'text-[#1F1A17] hover:bg-[#FDF6EC]'
                  }`}
                >
                  Pacote completo
                </button>
              </div>

              {/* SEGMENTO 1: ESPAÇO ÚNICO */}
              {offerSegment === 'unico' && (
                <section aria-label="Espaços individuais" className="space-y-3">
                  {SINGLE_SPACES.map((space) => (
                    <article
                      key={space.id}
                      className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-4"
                    >
                      <div className="space-y-1">
                        <h3 className="text-base font-bold text-[#1F1A17]">
                          {space.name}
                        </h3>
                        <p className="text-xs leading-relaxed text-[#6B5F57]">
                          {space.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            space.price === null ? 'text-[#6B5F57]' : 'text-[#1F1A17]'
                          }`}
                        >
                          {space.priceLabel}
                        </p>

                        <button
                          type="button"
                          onClick={() => openPurchaseSheet(space)}
                          className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-xs font-semibold text-white whitespace-nowrap shrink-0 transition cursor-pointer"
                        >
                          Impulsionar
                        </button>
                      </div>
                    </article>
                  ))}
                </section>
              )}

              {/* SEGMENTO 2: PACOTE COMPLETO */}
              {offerSegment === 'pacote' && (
                <section aria-label="Pacote completo">
                  <article className="bg-white rounded-[24px] border-2 border-[#C62F2B] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <h3 className="text-lg font-bold text-[#1F1A17]">
                          Pacote completo
                        </h3>
                        <p className="text-xs font-medium text-[#6B5F57]">
                          Card + Banner + Selo FOME + Vitrine
                        </p>
                      </div>
                      <span className="px-3 py-1.5 rounded-full bg-[#C62F2B]/10 text-[#C62F2B] text-xs font-bold whitespace-nowrap shrink-0 tabular-nums">
                        economize {formatBRL(PACKAGE_SAVINGS)}
                      </span>
                    </div>

                    <div className="rounded-[18px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 flex items-end justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-xs text-[#6B5F57]">
                          Valor avulso
                        </p>
                        <p className="text-sm font-semibold text-[#6B5F57] line-through tabular-nums">
                          {formatBRL(PACKAGE_OLD_PRICE)}
                        </p>
                      </div>

                      <div className="text-right space-y-0.5">
                        <p className="text-xs font-medium text-[#6B5F57]">
                          Por 7 dias no App Cliente
                        </p>
                        <p className="text-2xl font-bold text-[#C62F2B] tabular-nums leading-none">
                          {formatBRL(PACKAGE_NEW_PRICE)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openPurchaseSheet({
                          id: 'pacote_completo',
                          name: 'Pacote completo',
                          price: PACKAGE_NEW_PRICE,
                          priceLabel: `${formatBRL(PACKAGE_NEW_PRICE)} / 7 dias`,
                        })
                      }
                      className="w-full min-h-[44px] px-5 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Package className="w-4 h-4 shrink-0" strokeWidth={2.1} />
                      <span>Contratar pacote</span>
                    </button>
                  </article>
                </section>
              )}

              {/* MEUS ANÚNCIOS */}
              <section aria-label="Meus anúncios" className="space-y-3 pt-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#1F1A17]">
                    Meus anúncios
                  </h3>
                  <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                    {myAds.length} solicitação(ões)
                  </span>
                </div>

                <div className="space-y-3">
                  {myAds.map((item) => (
                    <article
                      key={item.id}
                      className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 flex items-center gap-3.5"
                    >
                      <div
                        className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-[#E9DCC8]"
                        style={{ backgroundColor: item.accentColor }}
                      >
                        <img
                          src={item.artSrc}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-[#1F1A17] truncate">
                            {item.title}
                          </h4>
                          <span className="text-xs font-bold text-[#1F1A17] tabular-nums shrink-0">
                            {item.price !== null ? formatBRL(item.price) : 'a definir'}
                          </span>
                        </div>

                        <p className="text-xs text-[#6B5F57] truncate">
                          {item.spaceName}
                        </p>

                        <div className="flex items-center gap-2 pt-0.5 text-xs">
                          {item.status === 'no_ar' && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#15803D] tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                              <span>
                                No ar ({item.daysLeft ?? 7} dias restantes)
                              </span>
                            </span>
                          )}

                          {item.status === 'pendente' && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
                              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                              <span>Pendente</span>
                            </span>
                          )}

                          {item.status === 'recusado' && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#C62F2B]">
                              <XCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                              <span>
                                Recusado
                                {item.rejectionReason ? ` · ${item.rejectionReason}` : ''}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* ABA PEDIDOS (Exemplo funcional para Brasil Burger) */}
          {activeTab === 'pedidos' && (
            <section aria-label="Pedidos recentes" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#1F1A17]">
                  Pedidos de hoje
                </h2>
                <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                  {orders.length} pedido(s)
                </span>
              </div>

              {orders.map((ord) => (
                <article
                  key={ord.id}
                  className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-[#6B5F57] tabular-nums">
                        {ord.id} · {ord.timeLabel}
                      </p>
                      <h3 className="text-sm font-bold text-[#1F1A17] mt-0.5">
                        {ord.customer}
                      </h3>
                      <p className="text-xs text-[#6B5F57] mt-0.5">
                        {ord.itemsSummary}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#1F1A17] tabular-nums shrink-0">
                      {formatBRL(ord.total)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-semibold text-[#C62F2B]">
                      {ord.status === 'novo'
                        ? 'Novo pedido'
                        : ord.status === 'preparo'
                        ? 'Em preparo'
                        : 'Saiu para entrega'}
                    </span>

                    {ord.status !== 'entrega' && (
                      <button
                        type="button"
                        onClick={() => handleAdvanceOrder(ord.id)}
                        className="min-h-[44px] px-4 py-2 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-semibold text-white transition cursor-pointer"
                      >
                        {ord.status === 'novo' ? 'Aceitar pedido' : 'Despachar'}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </section>
          )}

          {/* ABA CARDÁPIO */}
          {activeTab === 'cardapio' && (
            <section aria-label="Cardápio da loja" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#1F1A17]">
                  Cardápio Brasil Burger
                </h2>
                <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                  {menuItems.filter((m) => m.available).length} ativo(s)
                </span>
              </div>

              <div className="bg-white rounded-[24px] border border-[#E9DCC8] divide-y divide-[#E9DCC8] overflow-hidden">
                {menuItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#1F1A17] truncate">
                        {item.name}
                      </h3>
                      <p className="text-xs font-semibold text-[#6B5F57] tabular-nums mt-0.5">
                        {formatBRL(item.price)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleMenuAvailability(item.id)}
                      className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                        item.available
                          ? 'bg-[#C62F2B] text-white'
                          : 'bg-[#FDF6EC] border border-[#E9DCC8] text-[#6B5F57]'
                      }`}
                    >
                      {item.available ? 'Disponível' : 'Pausado'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ABA CUPONS */}
          {activeTab === 'cupons' && (
            <section aria-label="Cupons da loja" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#1F1A17]">
                  Cupons de desconto
                </h2>
                <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                  {coupons.filter((c) => c.active).length} ativo(s)
                </span>
              </div>

              <div className="space-y-3">
                {coupons.map((cup) => (
                  <article
                    key={cup.id}
                    className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1F1A17]">
                        {cup.code}
                      </p>
                      <p className="text-xs text-[#6B5F57] mt-0.5">
                        {cup.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleCoupon(cup.id)}
                      className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                        cup.active
                          ? 'bg-[#C62F2B] text-white'
                          : 'bg-[#FDF6EC] border border-[#E9DCC8] text-[#6B5F57]'
                      }`}
                    >
                      {cup.active ? 'Ativo' : 'Inativo'}
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}
        </main>

        {/* BOTTOM SHEET DE CONFIGURAÇÃO, PAGAMENTO E CONFIRMAÇÃO */}
        {activeSheetSpace && (
          <div
            onClick={closeSheet}
            role="dialog"
            aria-modal="true"
            aria-label={activeSheetSpace.name}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end justify-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] max-h-[90dvh] bg-white rounded-t-[24px] border-t border-x border-[#E9DCC8] flex flex-col overflow-hidden shadow-2xl"
            >
              {/* Alça e Cabeçalho do Bottom Sheet */}
              <div className="px-4 pt-2.5 pb-3 border-b border-[#E9DCC8] shrink-0">
                <div className="w-10 h-1 rounded-full bg-[#E9DCC8] mx-auto mb-2.5" />
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#C62F2B]">
                      {sheetStep === 'config'
                        ? 'Etapa 1 de 2 · Personalizar anúncio'
                        : sheetStep === 'payment'
                        ? 'Etapa 2 de 2 · Pagamento PIX'
                        : 'Solicitação enviada'}
                    </p>
                    <h3 className="text-base font-bold text-[#1F1A17] truncate">
                      {activeSheetSpace.name}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={closeSheet}
                    aria-label="Fechar painel de impulsionamento"
                    className="min-h-[44px] min-w-[44px] rounded-full bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" strokeWidth={2.2} />
                  </button>
                </div>
              </div>

              {/* Corpo Rolável do Bottom Sheet */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                {sheetStep === 'config' && (
                  <>
                    {/* FORMULÁRIO ESPECIAL PARA CARD 142x188 + PREVIEW EXATO AO LADO */}
                    {isCardSpace ? (
                      <div className="grid grid-cols-[minmax(0,1fr)_142px] gap-3 items-start">
                        {/* Coluna Esquerda: Formulário */}
                        <div className="space-y-3.5 min-w-0">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <label
                                htmlFor="ad-card-title"
                                className="text-xs font-semibold text-[#1F1A17]"
                              >
                                Título
                              </label>
                              <span className="text-[11px] font-medium text-[#6B5F57] tabular-nums">
                                {adTitle.length}/28
                              </span>
                            </div>
                            <input
                              id="ad-card-title"
                              type="text"
                              maxLength={28}
                              value={adTitle}
                              onChange={(e) => {
                                setAdTitle(e.target.value.slice(0, 28));
                                if (formError) setFormError('');
                              }}
                              placeholder="Ex: Combo Smash"
                              className="w-full min-h-[44px] px-3.5 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <span className="text-xs font-semibold text-[#1F1A17] block">
                              Cor do fundo
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {CARD_SWATCHES.map((swatch) => {
                                const isSelected = selectedSwatchId === swatch.id;
                                return (
                                  <button
                                    key={swatch.id}
                                    type="button"
                                    onClick={() => setSelectedSwatchId(swatch.id)}
                                    aria-label={`Cor ${swatch.label}`}
                                    aria-pressed={isSelected}
                                    className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition cursor-pointer ${
                                      isSelected
                                        ? 'ring-2 ring-[#1F1A17] ring-offset-2 ring-offset-white'
                                        : 'border border-[#E9DCC8]'
                                    }`}
                                    style={{ backgroundColor: swatch.hex }}
                                  >
                                    {isSelected && (
                                      <Check className="w-4 h-4 text-white" strokeWidth={2.5} />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="ad-card-action"
                              className="text-xs font-semibold text-[#1F1A17] block"
                            >
                              Ação ao clicar
                            </label>
                            <div className="relative">
                              <select
                                id="ad-card-action"
                                value={clickAction}
                                onChange={(e) => setClickAction(e.target.value)}
                                className="w-full min-h-[44px] pl-3.5 pr-8 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] appearance-none focus:outline-none focus:border-[#C62F2B]"
                              >
                                {CLICK_ACTIONS.map((act) => (
                                  <option key={act} value={act}>
                                    {act}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown
                                className="w-4 h-4 text-[#6B5F57] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                                strokeWidth={2}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Coluna Direita: Pré-visualização exata 142x188 px */}
                        <div className="space-y-1.5 shrink-0">
                          <span className="text-[11px] font-semibold text-[#6B5F57] block text-center tabular-nums">
                            Prévia 142x188 px
                          </span>
                          <div
                            className="w-[142px] h-[188px] rounded-[20px] overflow-hidden flex flex-col justify-between shadow-sm border border-[#E9DCC8]"
                            style={{
                              background: `linear-gradient(180deg, ${selectedSwatch.hex} 0%, ${selectedSwatch.gradientBottom} 100%)`,
                            }}
                          >
                            <div className="px-3 pt-3 space-y-1">
                              <p className="text-[10px] font-semibold text-white/85 truncate">
                                Brasil Burger
                              </p>
                              <p className="text-sm font-bold leading-tight text-white break-words">
                                {previewDisplayTitle}
                              </p>
                            </div>

                            <div className="mt-auto px-2 pb-2">
                              <div className="w-full h-[94px] rounded-[14px] overflow-hidden bg-black/15">
                                <img
                                  src={activeArtSrc}
                                  alt="Pré-visualização do anúncio"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* FORMULÁRIO PARA OUTROS ESPAÇOS + PRÉVIA AO VIVO */
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="ad-generic-title"
                              className="text-xs font-semibold text-[#1F1A17]"
                            >
                              Título do anúncio
                            </label>
                            <span className="text-[11px] font-medium text-[#6B5F57] tabular-nums">
                              {adTitle.length}/{maxTitleLength}
                            </span>
                          </div>
                          <input
                            id="ad-generic-title"
                            type="text"
                            maxLength={maxTitleLength}
                            value={adTitle}
                            onChange={(e) => {
                              setAdTitle(e.target.value.slice(0, maxTitleLength));
                              if (formError) setFormError('');
                            }}
                            placeholder="Digite o título em destaque"
                            className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="ad-generic-action"
                            className="text-xs font-semibold text-[#1F1A17] block"
                          >
                            Ação ao clicar
                          </label>
                          <div className="relative">
                            <select
                              id="ad-generic-action"
                              value={clickAction}
                              onChange={(e) => setClickAction(e.target.value)}
                              className="w-full min-h-[44px] pl-4 pr-9 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] appearance-none focus:outline-none focus:border-[#C62F2B]"
                            >
                              {CLICK_ACTIONS.map((act) => (
                                <option key={act} value={act}>
                                  {act}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              className="w-4 h-4 text-[#6B5F57] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                              strokeWidth={2}
                            />
                          </div>
                        </div>

                        {/* Pré-visualização ao vivo adaptada ao espaço */}
                        <div className="space-y-1.5">
                          <span className="text-xs font-semibold text-[#1F1A17] block">
                            Prévia no App Cliente
                          </span>

                          {activeSheetSpace.id === 'story_48h' ? (
                            <div className="w-[152px] h-[230px] mx-auto rounded-[24px] overflow-hidden relative border border-[#E9DCC8] bg-[#1F1A17]">
                              <img
                                src={activeArtSrc}
                                alt={previewDisplayTitle}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/45 p-3 flex flex-col justify-between">
                                <span className="text-[10px] font-semibold text-white">
                                  Brasil Burger · Story 48h
                                </span>
                                <p className="text-xs font-bold text-white leading-snug">
                                  {previewDisplayTitle}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="rounded-[20px] border border-[#E9DCC8] bg-[#1F1A17] overflow-hidden relative h-[126px]">
                              <img
                                src={activeArtSrc}
                                alt={previewDisplayTitle}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover opacity-80"
                              />
                              <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent p-4 flex flex-col justify-between">
                                <span className="text-[11px] font-semibold text-[#FDBA74]">
                                  Brasil Burger · {activeSheetSpace.name}
                                </span>
                                <p className="text-sm font-bold text-white max-w-[230px] leading-snug">
                                  {previewDisplayTitle}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Escolha de Arte (4 Miniaturas + Upload PNG) */}
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#1F1A17]">
                          Escolha a arte
                        </span>
                        <input
                          ref={pngInputRef}
                          type="file"
                          accept="image/png,image/*"
                          onChange={handlePngUpload}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          onClick={() => pngInputRef.current?.click()}
                          className="min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#C62F2B]" strokeWidth={2.2} />
                          <span>Upload PNG</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-2">
                        {ART_PRESETS.map((art) => {
                          const isSelected = selectedArtId === art.id;
                          return (
                            <button
                              key={art.id}
                              type="button"
                              onClick={() => setSelectedArtId(art.id)}
                              aria-label={art.label}
                              aria-pressed={isSelected}
                              className={`min-h-[44px] rounded-2xl overflow-hidden border-2 transition cursor-pointer flex flex-col bg-[#FDF6EC] ${
                                isSelected
                                  ? 'border-[#C62F2B]'
                                  : 'border-[#E9DCC8] hover:border-[#C62F2B]/40'
                              }`}
                            >
                              <div className="w-full aspect-[4/3] overflow-hidden bg-[#1F1A17]">
                                <img
                                  src={art.src}
                                  alt={art.label}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <span className="text-[10px] font-medium text-[#1F1A17] px-1 py-1 truncate w-full text-center">
                                {art.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {uploadedArtName && selectedArtId === 'custom_upload' && (
                        <p className="text-xs font-medium text-[#15803D] truncate">
                          Arquivo selecionado: {uploadedArtName}
                        </p>
                      )}
                    </div>

                    {formError && (
                      <p className="text-xs font-semibold text-[#C62F2B]">
                        {formError}
                      </p>
                    )}
                  </>
                )}

                {/* ETAPA DE PAGAMENTO PIX */}
                {sheetStep === 'payment' && (
                  <div className="space-y-4">
                    <div className="rounded-[20px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#6B5F57]">
                          Valor a pagar ao Master
                        </p>
                        <p className="text-2xl font-bold text-[#1F1A17] tabular-nums mt-0.5">
                          {activeSheetSpace.price !== null
                            ? formatBRL(activeSheetSpace.price)
                            : 'A definir'}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#6B5F57]">
                        {activeSheetSpace.id === 'story_48h' ? '48h ativos' : '7 dias ativos'}
                      </span>
                    </div>

                    <div className="rounded-[20px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#1F1A17]">
                        Código PIX Copia e Cola
                      </p>
                      <p className="text-[11px] font-mono text-[#6B5F57] break-all bg-white rounded-2xl border border-[#E9DCC8] p-3">
                        {FAKE_PIX_CODE}
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyPix}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        {pixCopied ? (
                          <>
                            <Check className="w-4 h-4 text-[#15803D]" strokeWidth={2.2} />
                            <span>Código copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 text-[#C62F2B]" strokeWidth={2} />
                            <span>Copiar código</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="rounded-[20px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-2.5">
                      <p className="text-xs font-semibold text-[#1F1A17]">
                        Comprovante de pagamento
                      </p>
                      <input
                        ref={receiptInputRef}
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleReceiptUpload}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        onClick={() => receiptInputRef.current?.click()}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Upload className="w-4 h-4 text-[#C62F2B]" strokeWidth={2} />
                        <span>
                          {receiptFileName ? 'Trocar comprovante' : 'Enviar comprovante'}
                        </span>
                      </button>

                      {receiptFileName && (
                        <p className="text-xs font-medium text-[#15803D] truncate text-center">
                          Anexado: {receiptFileName}
                        </p>
                      )}

                      {paymentError && (
                        <p className="text-xs font-semibold text-[#C62F2B]">
                          {paymentError}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* ETAPA DE CONFIRMAÇÃO */}
                {sheetStep === 'confirmation' && (
                  <div className="py-5 text-center space-y-4">
                    <div className="w-12 h-12 rounded-full bg-[#B45309]/10 text-[#B45309] flex items-center justify-center mx-auto">
                      <Clock className="w-6 h-6" strokeWidth={2} />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-lg font-bold text-[#1F1A17]">
                        Aguardando aprovação do Master
                      </h4>
                      <p className="text-xs text-[#6B5F57] leading-relaxed">
                        Seu comprovante foi enviado e já aparece na lista Meus anúncios com status Pendente.
                      </p>
                    </div>
                    <div className="rounded-[20px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 text-left space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#6B5F57]">Espaço</span>
                        <span className="font-semibold text-[#1F1A17] text-right">
                          {activeSheetSpace.name}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#6B5F57]">Título</span>
                        <span className="font-semibold text-[#1F1A17] text-right truncate max-w-[200px]">
                          {adTitle.trim()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#6B5F57]">Valor</span>
                        <span className="font-bold text-[#1F1A17] tabular-nums">
                          {activeSheetSpace.price !== null
                            ? formatBRL(activeSheetSpace.price)
                            : 'a definir'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Rodapé do Bottom Sheet */}
              <div className="px-4 py-3 border-t border-[#E9DCC8] bg-white pb-[calc(12px+env(safe-area-inset-bottom,0px))] shrink-0">
                {sheetStep === 'config' && (
                  <button
                    type="button"
                    onClick={handleAdvanceToPayment}
                    className="w-full min-h-[44px] px-5 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-sm font-semibold text-white transition cursor-pointer"
                  >
                    Continuar para PIX
                  </button>
                )}

                {sheetStep === 'payment' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSheetStep('config')}
                      className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] transition cursor-pointer"
                    >
                      Voltar
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSubmission}
                      className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-semibold text-white transition cursor-pointer"
                    >
                      Concluir pedido
                    </button>
                  </div>
                )}

                {sheetStep === 'confirmation' && (
                  <button
                    type="button"
                    onClick={closeSheet}
                    className="w-full min-h-[44px] px-5 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-sm font-semibold text-white transition cursor-pointer"
                  >
                    Ver em Meus anúncios
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
