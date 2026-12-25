import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  History,
  KeyRound,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  Phone,
  Power,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { signInWithGoogle } from '../firebase';
import { formatarTelefoneDDI } from '../utils/whatsappOrder';

type MotoboyTabKey = 'entregas' | 'ganhos' | 'historico' | 'perfil';
type ActiveStepIndex = 0 | 1 | 2 | 3;
type PaymentStatus = 'aguardando_pix' | 'recebido';

interface CourierProfile {
  name: string;
  photoUrl: string;
  plate: string;
  phone: string;
  pixKey: string;
  city: string;
}

interface AvailableDelivery {
  id: string;
  orderNumber: string;
  restaurantName: string;
  restaurantAddress: string;
  restaurantPhone: string;
  pickupNeighborhood: string;
  deliveryNeighborhood: string;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  distanceKm: number;
  baseEarnings: number;
  isFome20: boolean;
  bonus: number;
}

interface RestaurantPaymentItem {
  id: string;
  restaurantName: string;
  orderNumber: string;
  value: number;
  status: PaymentStatus;
  dateLabel: string;
  baseEarnings: number;
  bonus: number;
  isToday: boolean;
}

const DEFAULT_COURIER_PROFILE: CourierProfile = {
  name: 'Rafael Silva',
  photoUrl: '/src/assets/images/motoboy_avatar_1796909681238.jpg',
  plate: 'QWE-4B89',
  phone: '(94) 99142-3810',
  pixKey: '94991423810',
  city: 'Redenção - PA',
};

const INITIAL_AVAILABLE_DELIVERIES: AvailableDelivery[] = [
  {
    id: 'del-1',
    orderNumber: '#SB-1048',
    restaurantName: 'Brasil Burger',
    restaurantAddress: 'Av. Brasil, 845 - Centro',
    restaurantPhone: '(94) 99120-4143',
    pickupNeighborhood: 'Centro',
    deliveryNeighborhood: 'Alto Paraná',
    customerName: 'Mariana Costa',
    customerAddress: 'Rua Guarani, 412 - Alto Paraná',
    customerPhone: '(94) 99214-7780',
    distanceKm: 2.4,
    baseEarnings: 6.0,
    isFome20: true,
    bonus: 2.0,
  },
  {
    id: 'del-2',
    orderNumber: '#SB-1049',
    restaurantName: 'Pizzaria Bella Massa',
    restaurantAddress: 'Rua Marechal Rondon, 210 - Centro',
    restaurantPhone: '(94) 99188-2211',
    pickupNeighborhood: 'Centro',
    deliveryNeighborhood: 'Park dos Buritis',
    customerName: 'Lucas Ferreira',
    customerAddress: 'Av. dos Buritis, 185 - Park dos Buritis',
    customerPhone: '(94) 99235-9012',
    distanceKm: 3.1,
    baseEarnings: 7.5,
    isFome20: false,
    bonus: 0,
  },
  {
    id: 'del-3',
    orderNumber: '#SB-1050',
    restaurantName: 'Açaí do Vale',
    restaurantAddress: 'Av. Araguaia, 512 - Setor Oeste',
    restaurantPhone: '(94) 99164-3090',
    pickupNeighborhood: 'Setor Oeste',
    deliveryNeighborhood: 'Jardim Bela Vista',
    customerName: 'Camila Ribeiro',
    customerAddress: 'Rua das Palmeiras, 94 - Jardim Bela Vista',
    customerPhone: '(94) 99270-5518',
    distanceKm: 1.8,
    baseEarnings: 6.0,
    isFome20: true,
    bonus: 2.0,
  },
];

const INITIAL_PAYMENTS: RestaurantPaymentItem[] = [
  {
    id: 'pay-1',
    restaurantName: 'Brasil Burger',
    orderNumber: '#SB-1045',
    value: 8.0,
    baseEarnings: 6.0,
    bonus: 2.0,
    status: 'aguardando_pix',
    dateLabel: 'Hoje, 12:48',
    isToday: true,
  },
  {
    id: 'pay-2',
    restaurantName: 'Restaurante Bom Sabor',
    orderNumber: '#SB-1042',
    value: 7.5,
    baseEarnings: 7.5,
    bonus: 0,
    status: 'recebido',
    dateLabel: 'Hoje, 11:55',
    isToday: true,
  },
  {
    id: 'pay-3',
    restaurantName: 'Açaí do Vale',
    orderNumber: '#SB-1039',
    value: 8.0,
    baseEarnings: 6.0,
    bonus: 2.0,
    status: 'recebido',
    dateLabel: 'Hoje, 11:12',
    isToday: true,
  },
  {
    id: 'pay-4',
    restaurantName: 'Pizzaria Bella Massa',
    orderNumber: '#SB-1028',
    value: 10.5,
    baseEarnings: 8.5,
    bonus: 2.0,
    status: 'recebido',
    dateLabel: 'Ontem, 20:35',
    isToday: false,
  },
];

const STEP_LABELS = [
  'Indo até o restaurante',
  'No restaurante',
  'Em rota até o cliente',
  'No endereço do cliente',
];

const STEP_BUTTON_LABELS = [
  'Cheguei no restaurante',
  'Peguei o pedido',
  'Cheguei no cliente',
  'Entreguei',
];

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatKm(km: number): string {
  return `${km.toFixed(1).replace('.', ',')} km`;
}

function buildMotoboyWhatsAppUrl(
  rawPhone: string | undefined,
  message: string
): string | null {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const normalized = formatarTelefoneDDI(digits);
  if (!normalized.startsWith('55') || normalized.length < 12) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function openWhatsAppDirect(url: string): void {
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

interface SaboroMotoboyAppProps {
  onExitToApp?: () => void;
}

export const SaboroMotoboyApp: React.FC<SaboroMotoboyAppProps> = ({
  onExitToApp,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  // Authenticated courier state
  const [profile, setProfile] = useState<CourierProfile>(DEFAULT_COURIER_PROFILE);
  const [activeTab, setActiveTab] = useState<MotoboyTabKey>('entregas');
  const [isOnline, setIsOnline] = useState<boolean>(true);

  const [availableDeliveries, setAvailableDeliveries] = useState<AvailableDelivery[]>(
    INITIAL_AVAILABLE_DELIVERIES
  );
  const [activeDelivery, setActiveDelivery] = useState<AvailableDelivery | null>(null);
  const [activeStep, setActiveStep] = useState<ActiveStepIndex>(0);

  const [paymentsList, setPaymentsList] =
    useState<RestaurantPaymentItem[]>(INITIAL_PAYMENTS);

  // PIX key edit inline
  const [isEditingPixKey, setIsEditingPixKey] = useState<boolean>(false);
  const [pixKeyInput, setPixKeyInput] = useState<string>(DEFAULT_COURIER_PROFILE.pixKey);
  const [pixKeyError, setPixKeyError] = useState<string>('');

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    const prevTitle = document.title;
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.title = 'Saborô Motoboy';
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

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = window.setTimeout(() => setFeedbackMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  const pendingPixTotal = useMemo(() => {
    return paymentsList
      .filter((item) => item.status === 'aguardando_pix')
      .reduce((sum, item) => sum + item.value, 0);
  }, [paymentsList]);

  const receivedTodayTotal = useMemo(() => {
    return paymentsList
      .filter((item) => item.status === 'recebido' && item.isToday)
      .reduce((sum, item) => sum + item.value, 0);
  }, [paymentsList]);

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setAuthError('');
    setIsSigningIn(true);
    try {
      const user = await signInWithGoogle();
      setProfile((prev) => ({
        ...prev,
        name: user.displayName?.trim() || prev.name,
        photoUrl: user.photoURL || prev.photoUrl,
      }));
      setIsAuthenticated(true);
      setActiveTab('entregas');
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code || '')
          : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setAuthError('Login com Google cancelado. Tente novamente.');
      } else {
        setAuthError('Não foi possível entrar com o Google. Tente novamente.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleToggleOnline = () => {
    if (activeDelivery && isOnline) {
      setFeedbackMessage('Finalize a entrega em andamento antes de ficar offline.');
      return;
    }
    setIsOnline((prev) => {
      const next = !prev;
      setFeedbackMessage(
        next ? 'Você está online para novas entregas.' : 'Modo offline ativado.'
      );
      return next;
    });
  };

  const handleAcceptDelivery = (delivery: AvailableDelivery) => {
    const cleanOrderNumber = (delivery.orderNumber || '').replace(/^#/, '').trim();
    const message = `Oi! Aceitei o pedido #${cleanOrderNumber} e tô indo buscar.`;
    const waUrl = buildMotoboyWhatsAppUrl(delivery.restaurantPhone, message);
    if (waUrl) {
      openWhatsAppDirect(waUrl);
    }

    setAvailableDeliveries((prev) => prev.filter((item) => item.id !== delivery.id));
    setActiveDelivery(delivery);
    setActiveStep(0);
    setFeedbackMessage(
      waUrl
        ? `Entrega ${delivery.orderNumber} aceita.`
        : `Entrega ${delivery.orderNumber} aceita. Restaurante sem telefone para abrir o WhatsApp.`
    );
  };

  const handleRejectDelivery = (delivery: AvailableDelivery) => {
    setAvailableDeliveries((prev) => prev.filter((item) => item.id !== delivery.id));
    setFeedbackMessage(`Entrega de ${delivery.restaurantName} recusada.`);
  };

  const handleAdvanceActiveStep = () => {
    if (!activeDelivery) return;

    if (activeStep === 2) {
      const customerName = activeDelivery.customerName.trim() || 'cliente';
      const message = `Oi, ${customerName}! Cheguei com seu pedido, tô aqui na frente.`;
      const waUrl = buildMotoboyWhatsAppUrl(activeDelivery.customerPhone, message);
      if (waUrl) {
        openWhatsAppDirect(waUrl);
      } else {
        setFeedbackMessage('Cliente sem telefone para abrir o WhatsApp.');
      }
      setActiveStep(3);
      return;
    }

    if (activeStep < 3) {
      setActiveStep((prev) => (prev + 1) as ActiveStepIndex);
      return;
    }

    const totalEarned =
      Math.round((activeDelivery.baseEarnings + activeDelivery.bonus) * 100) / 100;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    const newPaymentEntry: RestaurantPaymentItem = {
      id: `pay-done-${Date.now()}`,
      restaurantName: activeDelivery.restaurantName,
      orderNumber: activeDelivery.orderNumber,
      value: totalEarned,
      baseEarnings: activeDelivery.baseEarnings,
      bonus: activeDelivery.bonus,
      status: 'aguardando_pix',
      dateLabel: `Hoje, ${hh}:${mm}`,
      isToday: true,
    };

    setPaymentsList((prev) => [newPaymentEntry, ...prev]);
    setFeedbackMessage(
      `Entrega concluída! ${formatBRL(totalEarned)} adicionado em Aguardando PIX.`
    );
    setActiveDelivery(null);
    setActiveStep(0);
    setActiveTab('ganhos');
  };

  const handleSavePixKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pixKeyInput.trim();
    if (!trimmed) {
      setPixKeyError('Informe uma chave PIX válida.');
      return;
    }
    setProfile((prev) => ({ ...prev, pixKey: trimmed }));
    setIsEditingPixKey(false);
    setPixKeyError('');
    setFeedbackMessage('Chave PIX atualizada com sucesso.');
  };

  const handleCopyPixKey = async () => {
    try {
      await navigator.clipboard.writeText(profile.pixKey);
      setFeedbackMessage('Chave PIX copiada.');
    } catch {
      setFeedbackMessage(`Chave PIX: ${profile.pixKey}`);
    }
  };

  const handleMarkPaymentReceived = (paymentId: string) => {
    setPaymentsList((prev) =>
      prev.map((item) =>
        item.id === paymentId ? { ...item, status: 'recebido' } : item
      )
    );
    setFeedbackMessage('Recebimento PIX confirmado.');
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setAuthError('');
  };

  return (
    <div className="min-h-dvh w-full bg-[#FDF6EC] text-[#1F1A17] font-['Inter',sans-serif] flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh flex flex-col relative">
        {/* Feedback Inline Discreto */}
        {feedbackMessage && (
          <div
            role="status"
            className="fixed top-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+12px)] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[398px] bg-[#1F1A17] text-[#FDF6EC] pl-4 pr-1.5 py-1 rounded-full shadow-lg flex items-center justify-between gap-2 text-xs font-medium"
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

        {!isAuthenticated ? (
          /* ======================== TELA DE LOGIN / CADASTRO ======================== */
          <main className="flex-1 px-4 py-8 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+24px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)] flex flex-col justify-center">
            {onExitToApp && (
              <div className="mb-4">
                <button
                  type="button"
                  onClick={onExitToApp}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" strokeWidth={2} />
                  <span>Voltar ao Saborô</span>
                </button>
              </div>
            )}

            <section className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 space-y-6">
              <div className="space-y-1.5 text-center">
                <p className="text-2xl font-extrabold tracking-tight text-[#C62F2B]">
                  Saborô<span className="text-[#D97706]">.</span>
                </p>
                <h1 className="text-xl font-bold text-[#1F1A17] tracking-tight">
                  Entrar como motoboy
                </h1>
                <p className="text-sm text-[#5A5048]">
                  Receba entregas e acompanhe seus ganhos.
                </p>
              </div>

              {authError && (
                <p role="alert" className="text-xs font-semibold text-[#C62F2B] text-center">
                  {authError}
                </p>
              )}

              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[56px] px-6 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] disabled:opacity-60 text-base font-bold text-white inline-flex items-center justify-center gap-2.5 transition cursor-pointer"
              >
                <svg
                  className="w-5 h-5 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  fill="currentColor"
                >
                  <path d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.09v2.57h3.3c1.93-1.78 3.04-4.4 3.04-7.47Z" />
                  <path d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.57c-.92.62-2.09.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H2.85v2.65A10 10 0 0 0 12 22Z" />
                  <path d="M6.26 13.72a5.98 5.98 0 0 1 0-3.44V7.63H2.85a10 10 0 0 0 0 8.74l3.41-2.65Z" />
                  <path d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 3 14.76 2 12 2A10 10 0 0 0 2.85 7.63l3.41 2.65C7.07 7.86 9.33 6.06 12 6.06Z" />
                </svg>
                <span>{isSigningIn ? 'Entrando...' : 'Entrar com Google'}</span>
              </button>
            </section>
          </main>
        ) : (
          /* ======================== ÁREA LOGADA DO MOTOBOY ======================== */
          <>
            {/* Barra Superior */}
            <header className="sticky top-0 z-30 bg-[#FDF6EC]/95 backdrop-blur-md border-b border-[#E9DCC8] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))]">
              <div className="px-4 h-[68px] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold tracking-tight text-[#C62F2B] leading-tight truncate">
                    Saborô Motoboy
                  </p>
                  <p className="text-xs font-semibold text-[#5A5048] truncate">
                    {profile.name}
                  </p>
                </div>

                {/* Interruptor Grande Online / Offline */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={isOnline}
                  onClick={handleToggleOnline}
                  className={`min-h-[48px] px-5 py-2.5 rounded-full font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition cursor-pointer ${
                    isOnline
                      ? 'bg-[#1E7A3E] text-white'
                      : 'bg-white border border-[#E9DCC8] text-[#1F1A17]'
                  }`}
                >
                  <Power className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                  <span>{isOnline ? 'Online' : 'Offline'}</span>
                </button>
              </div>
            </header>

            {/* Área Principal */}
            <main className="flex-1 px-4 pt-5 pb-[calc(94px+env(safe-area-inset-bottom,0px))] space-y-4">
              {/* ABA 1: ENTREGAS */}
              {activeTab === 'entregas' && (
                <section aria-label="Entregas" className="space-y-4">
                  {!isOnline ? (
                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-7 text-center space-y-5">
                      <div className="w-14 h-14 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center mx-auto text-[#C62F2B]">
                        <Bike className="w-7 h-7" strokeWidth={2} />
                      </div>
                      <div className="space-y-1.5">
                        <h1 className="text-lg font-bold text-[#1F1A17]">
                          Fique online para receber entregas
                        </h1>
                        <p className="text-xs text-[#5A5048] leading-relaxed">
                          Somente pedidos com PIX já confirmado pelo restaurante aparecem para você.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsOnline(true);
                          setFeedbackMessage('Você está online para novas entregas.');
                        }}
                        className="w-full min-h-[56px] px-6 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-base font-bold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Power className="w-5 h-5 shrink-0" strokeWidth={2.3} />
                        <span>Ficar online agora</span>
                      </button>
                    </div>
                  ) : activeDelivery ? (
                    /* ENTREGA ATIVA (4 ETAPAS) */
                    <div className="space-y-4">
                      {/* Progresso e Pedido */}
                      <article className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#C62F2B] tabular-nums">
                              Pedido {activeDelivery.orderNumber}
                            </p>
                            <h1 className="text-lg font-bold text-[#1F1A17] mt-0.5">
                              {STEP_LABELS[activeStep]}
                            </h1>
                          </div>
                          {activeDelivery.isFome20 && (
                            <span className="px-3 py-1 rounded-full bg-[#C62F2B] text-white text-[11px] font-bold whitespace-nowrap shrink-0">
                              FOME 20 min
                            </span>
                          )}
                        </div>

                        {/* Barra de Progresso 4 Etapas */}
                        <div
                          className="grid grid-cols-4 gap-1.5"
                          aria-label="Progresso da entrega"
                        >
                          {[0, 1, 2, 3].map((stepIdx) => (
                            <div
                              key={stepIdx}
                              className={`h-2.5 rounded-full transition-colors ${
                                stepIdx <= activeStep ? 'bg-[#C62F2B]' : 'bg-[#E9DCC8]'
                              }`}
                            />
                          ))}
                        </div>

                        <p className="text-xs font-medium text-[#5A5048] tabular-nums">
                          Etapa {activeStep + 1} de 4 · {formatKm(activeDelivery.distanceKm)}
                        </p>
                      </article>

                      {/* Card de Ganhos da Corrida & Modelo PIX */}
                      <article className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-2.5">
                        <p className="text-sm font-bold text-[#1F1A17] tabular-nums leading-snug">
                          {activeDelivery.bonus > 0
                            ? `Você recebe ${formatBRL(
                                activeDelivery.baseEarnings + activeDelivery.bonus
                              )} = ${formatBRL(activeDelivery.baseEarnings)} da entrega + ${formatBRL(
                                activeDelivery.bonus
                              )} do bônus FOME 20 min`
                            : `Você recebe ${formatBRL(activeDelivery.baseEarnings)} da entrega`}
                        </p>

                        <p className="text-xs font-semibold text-[#1E7A3E] flex items-start gap-1.5">
                          <CheckCircle2
                            className="w-4 h-4 text-[#1E7A3E] shrink-0 mt-0.5"
                            strokeWidth={2}
                          />
                          <span>
                            PIX do cliente já confirmado pelo restaurante · não cobrar do cliente
                          </span>
                        </p>

                        <p className="text-xs font-medium text-[#5A5048] flex items-start gap-1.5">
                          <Wallet
                            className="w-4 h-4 text-[#5A5048] shrink-0 mt-0.5"
                            strokeWidth={2}
                          />
                          <span>O restaurante paga você por PIX manual após a entrega</span>
                        </p>
                      </article>

                      {/* Card do Restaurante (Retirada) */}
                      <article className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-3.5">
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-[#5A5048]">
                            Retirada no restaurante
                          </span>
                          <h2 className="text-base font-bold text-[#1F1A17]">
                            {activeDelivery.restaurantName}
                          </h2>
                          <p className="text-xs text-[#5A5048] flex items-start gap-1.5">
                            <MapPin
                              className="w-3.5 h-3.5 text-[#C62F2B] shrink-0 mt-0.5"
                              strokeWidth={2}
                            />
                            <span>{activeDelivery.restaurantAddress}</span>
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setFeedbackMessage(
                                `Ligando para ${activeDelivery.restaurantName}: ${activeDelivery.restaurantPhone}`
                              )
                            }
                            className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <Phone className="w-4 h-4 text-[#C62F2B] shrink-0" strokeWidth={2.2} />
                            <span>Ligar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFeedbackMessage(
                                `WhatsApp de ${activeDelivery.restaurantName}: ${activeDelivery.restaurantPhone}`
                              )
                            }
                            className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#1E7A3E]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <MessageCircle
                              className="w-4 h-4 text-[#1E7A3E] shrink-0"
                              strokeWidth={2.2}
                            />
                            <span>WhatsApp</span>
                          </button>
                        </div>
                      </article>

                      {/* Card do Cliente (Entrega) */}
                      <article className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-3.5">
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-[#5A5048]">
                            Entregar para
                          </span>
                          <h2 className="text-base font-bold text-[#1F1A17]">
                            {activeDelivery.customerName}
                          </h2>
                          <p className="text-xs text-[#5A5048] flex items-start gap-1.5">
                            <Navigation
                              className="w-3.5 h-3.5 text-[#C62F2B] shrink-0 mt-0.5"
                              strokeWidth={2}
                            />
                            <span>{activeDelivery.customerAddress}</span>
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setFeedbackMessage(
                                `Ligando para ${activeDelivery.customerName}: ${activeDelivery.customerPhone}`
                              )
                            }
                            className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <Phone className="w-4 h-4 text-[#C62F2B] shrink-0" strokeWidth={2.2} />
                            <span>Ligar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFeedbackMessage(
                                `WhatsApp de ${activeDelivery.customerName}: ${activeDelivery.customerPhone}`
                              )
                            }
                            className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#1E7A3E]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <MessageCircle
                              className="w-4 h-4 text-[#1E7A3E] shrink-0"
                              strokeWidth={2.2}
                            />
                            <span>WhatsApp</span>
                          </button>
                        </div>
                      </article>

                      {/* Único Botão Grande Vermelho da Etapa */}
                      <button
                        type="button"
                        onClick={handleAdvanceActiveStep}
                        className="w-full min-h-[56px] px-6 py-4 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-base font-bold text-white shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2.3} />
                        <span>{STEP_BUTTON_LABELS[activeStep]}</span>
                      </button>
                    </div>
                  ) : (
                    /* LISTA DE ENTREGAS DISPONÍVEIS */
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h1 className="text-lg font-bold text-[#1F1A17]">
                          Entregas disponíveis
                        </h1>
                        <span className="text-xs font-medium text-[#5A5048] tabular-nums">
                          {availableDeliveries.length} corrida(s)
                        </span>
                      </div>

                      {availableDeliveries.length === 0 ? (
                        <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-7 text-center space-y-4">
                          <div className="space-y-1">
                            <p className="text-base font-bold text-[#1F1A17]">
                              Sem corridas disponíveis agora
                            </p>
                            <p className="text-xs text-[#5A5048]">
                              Novos pedidos aparecem assim que o restaurante confirma o PIX.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAvailableDeliveries(INITIAL_AVAILABLE_DELIVERIES)}
                            className="min-h-[56px] px-6 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-sm font-bold text-white transition cursor-pointer"
                          >
                            Atualizar corridas
                          </button>
                        </div>
                      ) : (
                        availableDeliveries.map((delivery) => {
                          const totalPay = delivery.baseEarnings + delivery.bonus;
                          return (
                            <article
                              key={delivery.id}
                              className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-3.5"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 space-y-1">
                                  {delivery.isFome20 && (
                                    <div className="flex items-center gap-2 pb-0.5">
                                      <span className="px-3 py-1 rounded-full bg-[#C62F2B] text-white text-[11px] font-bold whitespace-nowrap">
                                        FOME 20 min
                                      </span>
                                      <span className="text-xs font-bold text-[#C62F2B] tabular-nums">
                                        +{formatBRL(delivery.bonus)} bônus
                                      </span>
                                    </div>
                                  )}
                                  <h2 className="text-base font-bold text-[#1F1A17] truncate">
                                    {delivery.restaurantName}
                                  </h2>
                                  <p className="text-xs text-[#5A5048] tabular-nums">
                                    {formatKm(delivery.distanceKm)} · Pedido {delivery.orderNumber}
                                  </p>
                                </div>

                                <div className="text-right shrink-0">
                                  <p className="text-lg font-extrabold text-[#1F1A17] tabular-nums leading-tight">
                                    {formatBRL(totalPay)}
                                  </p>
                                  {delivery.bonus > 0 && (
                                    <p className="text-[11px] font-medium text-[#5A5048] tabular-nums">
                                      {formatBRL(delivery.baseEarnings)} + {formatBRL(delivery.bonus)}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <p className="text-xs font-semibold text-[#1E7A3E] flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2.1} />
                                <span>PIX confirmado pelo restaurante</span>
                              </p>

                              <div className="rounded-[18px] bg-[#FDF6EC] border border-[#E9DCC8] p-3.5 space-y-2 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#5A5048]">Retirada</span>
                                  <span className="font-bold text-[#1F1A17]">
                                    {delivery.pickupNeighborhood}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#5A5048]">Entrega</span>
                                  <span className="font-bold text-[#1F1A17]">
                                    {delivery.deliveryNeighborhood}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-3 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleRejectDelivery(delivery)}
                                  className="min-h-[56px] px-4 py-3 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/40 active:scale-[0.98] text-sm font-bold text-[#1F1A17] transition cursor-pointer"
                                >
                                  Recusar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAcceptDelivery(delivery)}
                                  className="min-h-[56px] px-4 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-sm font-bold text-white transition cursor-pointer"
                                >
                                  Aceitar
                                </button>
                              </div>
                            </article>
                          );
                        })
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* ABA 2: GANHOS */}
              {activeTab === 'ganhos' && (
                <section aria-label="Ganhos do entregador" className="space-y-4">
                  <h1 className="text-lg font-bold text-[#1F1A17]">
                    Ganhos e PIX
                  </h1>

                  {/* 2 Cards: A receber e Recebido hoje */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-1">
                      <p className="text-xs font-medium text-[#5A5048]">A receber</p>
                      <p className="text-2xl font-extrabold text-[#C62F2B] tabular-nums">
                        {formatBRL(pendingPixTotal)}
                      </p>
                    </div>

                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-1">
                      <p className="text-xs font-medium text-[#5A5048]">Recebido hoje</p>
                      <p className="text-2xl font-extrabold text-[#1E7A3E] tabular-nums">
                        {formatBRL(receivedTodayTotal)}
                      </p>
                    </div>
                  </div>

                  {/* Card Chave PIX do Motoboy */}
                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-[#5A5048] flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-[#C62F2B]" strokeWidth={2} />
                          <span>Sua chave PIX</span>
                        </p>
                        <p className="text-xs text-[#5A5048]">
                          Os restaurantes pagam para esta chave após a entrega.
                        </p>
                      </div>

                      {!isEditingPixKey && (
                        <button
                          type="button"
                          onClick={() => {
                            setPixKeyInput(profile.pixKey);
                            setPixKeyError('');
                            setIsEditingPixKey(true);
                          }}
                          className="min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                          <span>Editar</span>
                        </button>
                      )}
                    </div>

                    {isEditingPixKey ? (
                      <form onSubmit={handleSavePixKey} className="space-y-2.5">
                        <input
                          type="text"
                          aria-label="Nova chave PIX"
                          value={pixKeyInput}
                          onChange={(e) => {
                            setPixKeyInput(e.target.value);
                            if (pixKeyError) setPixKeyError('');
                          }}
                          placeholder="CPF, celular ou e-mail"
                          className="w-full h-[48px] px-4 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                        />
                        {pixKeyError && (
                          <p className="text-xs font-semibold text-[#C62F2B]">{pixKeyError}</p>
                        )}
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditingPixKey(false);
                              setPixKeyError('');
                            }}
                            className="min-h-[48px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] transition cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="min-h-[48px] px-4 py-2 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-bold text-white transition cursor-pointer"
                          >
                            Salvar
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-2 rounded-[18px] bg-[#FDF6EC] border border-[#E9DCC8] px-4 py-3">
                        <span className="text-sm font-bold text-[#1F1A17] truncate">
                          {profile.pixKey}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyPixKey()}
                          aria-label="Copiar chave PIX"
                          className="min-h-[44px] min-w-[44px] rounded-full bg-white border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] shrink-0 cursor-pointer"
                        >
                          <Copy className="w-4 h-4" strokeWidth={2} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Lista: Pagamentos dos restaurantes */}
                  <div className="space-y-3">
                    <h2 className="text-base font-bold text-[#1F1A17]">
                      Pagamentos dos restaurantes
                    </h2>

                    <div className="space-y-3">
                      {paymentsList.map((item) => {
                        const isPending = item.status === 'aguardando_pix';
                        return (
                          <article
                            key={item.id}
                            className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="text-sm font-bold text-[#1F1A17] truncate">
                                    {item.restaurantName}
                                  </h3>
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                                      isPending
                                        ? 'bg-[#C62F2B]/12 text-[#C62F2B]'
                                        : 'bg-[#1E7A3E]/12 text-[#1E7A3E]'
                                    }`}
                                  >
                                    {isPending ? 'Aguardando PIX' : 'Recebido'}
                                  </span>
                                </div>
                                <p className="text-xs text-[#5A5048] tabular-nums">
                                  Pedido {item.orderNumber} · {item.dateLabel}
                                </p>
                              </div>

                              <p
                                className={`text-base font-extrabold tabular-nums shrink-0 ${
                                  isPending ? 'text-[#C62F2B]' : 'text-[#1E7A3E]'
                                }`}
                              >
                                {formatBRL(item.value)}
                              </p>
                            </div>

                            {isPending && (
                              <button
                                type="button"
                                onClick={() => handleMarkPaymentReceived(item.id)}
                                className="w-full min-h-[48px] px-4 py-2.5 rounded-full bg-[#1E7A3E] hover:bg-[#176131] active:scale-[0.98] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                              >
                                <Check className="w-4 h-4 shrink-0" strokeWidth={2.3} />
                                <span>Confirmar PIX recebido</span>
                              </button>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {/* ABA 3: HISTÓRICO */}
              {activeTab === 'historico' && (
                <section aria-label="Histórico de entregas" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-lg font-bold text-[#1F1A17]">
                      Histórico
                    </h1>
                    <span className="text-xs font-medium text-[#5A5048] tabular-nums">
                      {paymentsList.length} concluída(s)
                    </span>
                  </div>

                  <div className="space-y-3">
                    {paymentsList.map((entry) => {
                      const isPending = entry.status === 'aguardando_pix';
                      return (
                        <article
                          key={entry.id}
                          className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-medium text-[#5A5048] tabular-nums">
                              {entry.dateLabel} · {entry.orderNumber}
                            </p>
                            <h2 className="text-sm font-bold text-[#1F1A17] truncate">
                              {entry.restaurantName}
                            </h2>
                            <p className="text-xs text-[#5A5048] tabular-nums">
                              Entrega {formatBRL(entry.baseEarnings)}
                              {entry.bonus > 0
                                ? ` · Bônus FOME ${formatBRL(entry.bonus)}`
                                : ''}
                            </p>
                          </div>

                          <div className="text-right shrink-0 space-y-1">
                            <p
                              className={`text-base font-bold tabular-nums ${
                                isPending ? 'text-[#C62F2B]' : 'text-[#1E7A3E]'
                              }`}
                            >
                              {formatBRL(entry.value)}
                            </p>
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                isPending ? 'text-[#C62F2B]' : 'text-[#1E7A3E]'
                              }`}
                            >
                              {isPending ? (
                                <Clock className="w-3.5 h-3.5" strokeWidth={2.1} />
                              ) : (
                                <Check className="w-3.5 h-3.5" strokeWidth={2.3} />
                              )}
                              <span>{isPending ? 'Aguardando PIX' : 'Recebido'}</span>
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* ABA 4: PERFIL */}
              {activeTab === 'perfil' && (
                <section aria-label="Perfil do entregador" className="space-y-4">
                  <h1 className="text-lg font-bold text-[#1F1A17]">
                    Meu perfil
                  </h1>

                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#E9DCC8] bg-[#FDF6EC] shrink-0">
                      <img
                        src={profile.photoUrl}
                        alt={profile.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-lg font-bold text-[#1F1A17] truncate">
                        {profile.name}
                      </h2>
                      <p className="text-xs text-[#5A5048] flex items-center gap-1.5">
                        <ShieldCheck
                          className="w-3.5 h-3.5 text-[#1E7A3E] shrink-0"
                          strokeWidth={2.2}
                        />
                        <span>Motoboy parceiro · {profile.city}</span>
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] divide-y divide-[#E9DCC8] overflow-hidden">
                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#5A5048]">
                        Placa da moto
                      </span>
                      <span className="text-sm font-bold text-[#1F1A17] tabular-nums">
                        {profile.plate}
                      </span>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#5A5048]">
                        WhatsApp
                      </span>
                      <span className="text-sm font-semibold text-[#1F1A17] tabular-nums">
                        {profile.phone}
                      </span>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#5A5048]">
                        Chave PIX
                      </span>
                      <span className="text-xs font-semibold text-[#1F1A17] truncate max-w-[210px]">
                        {profile.pixKey}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full min-h-[56px] px-6 py-3 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-sm font-bold text-[#C62F2B] inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                      <span>Sair</span>
                    </button>

                    {onExitToApp && (
                      <button
                        type="button"
                        onClick={onExitToApp}
                        className="w-full min-h-[48px] px-6 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#1F1A17]/30 text-xs font-bold text-[#1F1A17] transition cursor-pointer"
                      >
                        Voltar ao Saborô inicial
                      </button>
                    )}
                  </div>
                </section>
              )}
            </main>

            {/* Barra Inferior Fixa (4 Abas) */}
            <nav
              aria-label="Navegação do entregador"
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-white/95 backdrop-blur-md border-t border-[#E9DCC8] pb-[env(safe-area-inset-bottom,0px)]"
            >
              <div className="grid grid-cols-4 h-[68px] px-2">
                {[
                  { id: 'entregas' as const, label: 'Entregas', Icon: Bike },
                  { id: 'ganhos' as const, label: 'Ganhos', Icon: Wallet },
                  { id: 'historico' as const, label: 'Histórico', Icon: History },
                  { id: 'perfil' as const, label: 'Perfil', Icon: User },
                ].map(({ id, label, Icon }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-full transition cursor-pointer ${
                        isActive
                          ? 'text-[#C62F2B]'
                          : 'text-[#5A5048] hover:text-[#1F1A17]'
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
          </>
        )}
      </div>
    </div>
  );
};
