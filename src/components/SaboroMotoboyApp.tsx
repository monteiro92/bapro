import React, { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Check,
  CheckCircle2,
  DollarSign,
  History,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Power,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react';

type MotoboyTabKey = 'entregas' | 'ganhos' | 'historico' | 'perfil';
type ActiveStepIndex = 0 | 1 | 2 | 3;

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

interface FinishedDelivery {
  id: string;
  dateLabel: string;
  restaurantName: string;
  value: number;
  bonus: number;
}

interface DailyBarPoint {
  id: string;
  dayLabel: string;
  amount: number;
  isToday?: boolean;
}

const COURIER_PROFILE = {
  name: 'Rafael Silva',
  photoUrl: '/src/assets/images/motoboy_avatar_1796909681238.jpg',
  plate: 'QWE-4B89',
  phone: '(94) 99142-3810',
  pixKey: 'rafael.motoboy@pix.com.br',
  vehicle: 'Honda CG 160 Fan Vermelha',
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
  {
    id: 'del-4',
    orderNumber: '#SB-1051',
    restaurantName: 'Espetinho Central',
    restaurantAddress: 'Rua Santa Tereza, 330 - Centro',
    restaurantPhone: '(94) 99133-4820',
    pickupNeighborhood: 'Centro',
    deliveryNeighborhood: 'Vila Paulista',
    customerName: 'Thiago Almeida',
    customerAddress: 'Rua São Paulo, 720 - Vila Paulista',
    customerPhone: '(94) 99291-1144',
    distanceKm: 2.9,
    baseEarnings: 7.0,
    isFome20: false,
    bonus: 0,
  },
];

const INITIAL_HISTORY: FinishedDelivery[] = [
  {
    id: 'hist-1',
    dateLabel: 'Hoje, 12:48',
    restaurantName: 'Brasil Burger',
    value: 6.0,
    bonus: 2.0,
  },
  {
    id: 'hist-2',
    dateLabel: 'Hoje, 11:55',
    restaurantName: 'Restaurante Bom Sabor',
    value: 7.5,
    bonus: 0,
  },
  {
    id: 'hist-3',
    dateLabel: 'Hoje, 11:12',
    restaurantName: 'Açaí do Vale',
    value: 6.0,
    bonus: 2.0,
  },
  {
    id: 'hist-4',
    dateLabel: 'Ontem, 20:35',
    restaurantName: 'Pizzaria Bella Massa',
    value: 8.5,
    bonus: 2.0,
  },
  {
    id: 'hist-5',
    dateLabel: 'Ontem, 19:40',
    restaurantName: 'Espetinho Central',
    value: 7.0,
    bonus: 0,
  },
];

const INITIAL_WEEK_BARS: DailyBarPoint[] = [
  { id: 'd1', dayLabel: 'Seg', amount: 32.0 },
  { id: 'd2', dayLabel: 'Ter', amount: 44.5 },
  { id: 'd3', dayLabel: 'Qua', amount: 28.0 },
  { id: 'd4', dayLabel: 'Qui', amount: 38.0 },
  { id: 'd5', dayLabel: 'Sex', amount: 42.0 },
  { id: 'd6', dayLabel: 'Sáb', amount: 40.0 },
  { id: 'd7', dayLabel: 'Hoje', amount: 24.0, isToday: true },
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

function parsePositiveAmount(raw: string): number | null {
  const clean = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!clean || !/^\d+(\.\d+)?$/.test(clean)) return null;
  const parsed = Number(clean);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100) / 100;
}

interface SaboroMotoboyAppProps {
  onExitToApp?: () => void;
}

export const SaboroMotoboyApp: React.FC<SaboroMotoboyAppProps> = ({
  onExitToApp,
}) => {
  const [activeTab, setActiveTab] = useState<MotoboyTabKey>('entregas');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [signedOut, setSignedOut] = useState<boolean>(false);

  const [availableDeliveries, setAvailableDeliveries] = useState<AvailableDelivery[]>(
    INITIAL_AVAILABLE_DELIVERIES
  );
  const [activeDelivery, setActiveDelivery] = useState<AvailableDelivery | null>(null);
  const [activeStep, setActiveStep] = useState<ActiveStepIndex>(0);

  const [historyList, setHistoryList] = useState<FinishedDelivery[]>(INITIAL_HISTORY);
  const [todayEarnings, setTodayEarnings] = useState<number>(24.0);
  const [weekEarnings, setWeekEarnings] = useState<number>(248.5);
  const [availableBalance, setAvailableBalance] = useState<number>(164.5);
  const [weekBars, setWeekBars] = useState<DailyBarPoint[]>(INITIAL_WEEK_BARS);

  // PIX withdrawal inline state
  const [isWithdrawOpen, setIsWithdrawOpen] = useState<boolean>(false);
  const [withdrawPixKey, setWithdrawPixKey] = useState<string>(COURIER_PROFILE.pixKey);
  const [withdrawAmountInput, setWithdrawAmountInput] = useState<string>('');
  const [withdrawError, setWithdrawError] = useState<string>('');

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

  const maxWeekBar = useMemo(
    () => Math.max(10, ...weekBars.map((b) => b.amount)),
    [weekBars]
  );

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
    setAvailableDeliveries((prev) => prev.filter((item) => item.id !== delivery.id));
    setActiveDelivery(delivery);
    setActiveStep(0);
    setFeedbackMessage(`Entrega ${delivery.orderNumber} aceita.`);
  };

  const handleRejectDelivery = (delivery: AvailableDelivery) => {
    setAvailableDeliveries((prev) => prev.filter((item) => item.id !== delivery.id));
    setFeedbackMessage(`Entrega de ${delivery.restaurantName} recusada.`);
  };

  const handleAdvanceActiveStep = () => {
    if (!activeDelivery) return;

    if (activeStep < 3) {
      setActiveStep((prev) => (prev + 1) as ActiveStepIndex);
      return;
    }

    // Step 4 ("Entreguei") completed: credit earnings and log into Histórico
    const totalEarned =
      Math.round((activeDelivery.baseEarnings + activeDelivery.bonus) * 100) / 100;

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    const completedEntry: FinishedDelivery = {
      id: `hist-done-${Date.now()}`,
      dateLabel: `Hoje, ${hh}:${mm}`,
      restaurantName: activeDelivery.restaurantName,
      value: activeDelivery.baseEarnings,
      bonus: activeDelivery.bonus,
    };

    setHistoryList((prev) => [completedEntry, ...prev]);
    setTodayEarnings((prev) => Math.round((prev + totalEarned) * 100) / 100);
    setWeekEarnings((prev) => Math.round((prev + totalEarned) * 100) / 100);
    setAvailableBalance((prev) => Math.round((prev + totalEarned) * 100) / 100);
    setWeekBars((prev) =>
      prev.map((bar) =>
        bar.isToday
          ? { ...bar, amount: Math.round((bar.amount + totalEarned) * 100) / 100 }
          : bar
      )
    );

    setFeedbackMessage(
      `Entrega finalizada! +${formatBRL(totalEarned)} adicionado ao seu saldo.`
    );
    setActiveDelivery(null);
    setActiveStep(0);
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = withdrawPixKey.trim();
    if (!trimmedKey) {
      setWithdrawError('Informe a chave PIX para receber o saque.');
      return;
    }
    const parsedAmount = parsePositiveAmount(withdrawAmountInput);
    if (parsedAmount === null) {
      setWithdrawError('Informe um valor válido acima de R$ 0,00.');
      return;
    }
    if (parsedAmount > availableBalance) {
      setWithdrawError(
        `Valor acima do saldo disponível (${formatBRL(availableBalance)}).`
      );
      return;
    }

    setAvailableBalance((prev) => Math.round((prev - parsedAmount) * 100) / 100);
    setIsWithdrawOpen(false);
    setWithdrawAmountInput('');
    setWithdrawError('');
    setFeedbackMessage(`Saque PIX de ${formatBRL(parsedAmount)} enviado para ${trimmedKey}.`);
  };

  return (
    <div className="min-h-dvh w-full bg-[#FDF6EC] text-[#1F1A17] font-['Inter',sans-serif] flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh flex flex-col relative">
        {/* Barra Superior */}
        <header className="sticky top-0 z-30 bg-[#FDF6EC]/95 backdrop-blur-md border-b border-[#E9DCC8] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))]">
          <div className="px-4 h-[68px] flex items-center justify-between gap-2.5">
            {/* Marca Saborô */}
            <button
              type="button"
              onClick={onExitToApp}
              disabled={!onExitToApp}
              aria-label={onExitToApp ? 'Voltar ao Saborô inicial' : 'Saborô Motoboy'}
              className={`text-xl font-extrabold tracking-tight text-[#C62F2B] whitespace-nowrap shrink-0 min-h-[44px] flex items-center ${
                onExitToApp ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
              }`}
            >
              Saborô<span className="text-[#D97706]">.</span>
            </button>

            {/* Interruptor Grande Online / Offline */}
            <button
              type="button"
              role="switch"
              aria-checked={isOnline}
              onClick={handleToggleOnline}
              className={`min-h-[46px] px-4 py-2 rounded-full font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition cursor-pointer ${
                isOnline
                  ? 'bg-[#15803D] text-white'
                  : 'bg-white border border-[#E9DCC8] text-[#1F1A17]'
              }`}
            >
              <Power className="w-4 h-4 shrink-0" strokeWidth={2.4} />
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </button>

            {/* Nome do Entregador */}
            <span className="text-xs font-semibold text-[#1F1A17] truncate max-w-[115px] text-right">
              {COURIER_PROFILE.name}
            </span>
          </div>
        </header>

        {/* Feedback Inline Discreto */}
        {feedbackMessage && (
          <div
            role="status"
            className="fixed top-[calc(env(safe-area-inset-top,0px)+76px)] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[398px] bg-[#1F1A17] text-[#FDF6EC] pl-4 pr-1.5 py-1 rounded-full shadow-lg flex items-center justify-between gap-2 text-xs font-medium"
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

        {signedOut ? (
          <main className="flex-1 px-4 py-8 flex flex-col justify-center">
            <section className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 text-center space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#6B5F57]">
                  Saborô Motoboy
                </p>
                <h1 className="text-xl font-bold text-[#1F1A17]">
                  Sessão encerrada
                </h1>
                <p className="text-sm text-[#6B5F57] leading-relaxed">
                  Você saiu do aplicativo de entregas. Entre novamente quando for iniciar o expediente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSignedOut(false);
                  setActiveTab('entregas');
                }}
                className="w-full min-h-[52px] px-6 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-white text-sm font-bold transition cursor-pointer"
              >
                Entrar novamente
              </button>
            </section>
          </main>
        ) : (
          <>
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
                        <p className="text-xs text-[#6B5F57] leading-relaxed">
                          Ative o modo Online no topo ou abaixo para visualizar as corridas disponíveis na cidade.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsOnline(true);
                          setFeedbackMessage('Você está online para novas entregas.');
                        }}
                        className="w-full min-h-[54px] px-6 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Power className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                        <span>Ficar online agora</span>
                      </button>
                    </div>
                  ) : activeDelivery ? (
                    /* TELA DE ENTREGA ATIVA (4 ETAPAS) */
                    <div className="space-y-4">
                      {/* Cabeçalho da Corrida Ativa */}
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
                          <div className="text-right shrink-0">
                            <p className="text-base font-bold text-[#1F1A17] tabular-nums">
                              {formatBRL(activeDelivery.baseEarnings + activeDelivery.bonus)}
                            </p>
                            {activeDelivery.isFome20 && (
                              <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-[#C62F2B] text-white text-[10px] font-bold">
                                FOME 20 min
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Barra Visual de 4 Etapas */}
                        <div className="grid grid-cols-4 gap-1.5 pt-1" aria-label="Progresso da entrega">
                          {[0, 1, 2, 3].map((stepIdx) => (
                            <div
                              key={stepIdx}
                              className={`h-2 rounded-full transition-colors ${
                                stepIdx <= activeStep ? 'bg-[#C62F2B]' : 'bg-[#E9DCC8]'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-xs font-medium text-[#6B5F57] tabular-nums">
                          Etapa {activeStep + 1} de 4 · Distância {formatKm(activeDelivery.distanceKm)}
                        </p>
                      </article>

                      {/* Card do Restaurante (Coleta) */}
                      <article className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-3.5">
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-[#6B5F57]">
                            Retirada no restaurante
                          </span>
                          <h2 className="text-base font-bold text-[#1F1A17]">
                            {activeDelivery.restaurantName}
                          </h2>
                          <p className="text-xs text-[#6B5F57] flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#C62F2B] shrink-0 mt-0.5" strokeWidth={2} />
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
                            className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#15803D]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4 text-[#15803D] shrink-0" strokeWidth={2.2} />
                            <span>WhatsApp</span>
                          </button>
                        </div>
                      </article>

                      {/* Card do Cliente (Entrega) */}
                      <article className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-3.5">
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-[#6B5F57]">
                            Entrega para o cliente
                          </span>
                          <h2 className="text-base font-bold text-[#1F1A17]">
                            {activeDelivery.customerName}
                          </h2>
                          <p className="text-xs text-[#6B5F57] flex items-start gap-1.5">
                            <Navigation className="w-3.5 h-3.5 text-[#C62F2B] shrink-0 mt-0.5" strokeWidth={2} />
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
                            className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#15803D]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4 text-[#15803D] shrink-0" strokeWidth={2.2} />
                            <span>WhatsApp</span>
                          </button>
                        </div>
                      </article>

                      {/* Botão Único Grande de Ação na Moto */}
                      <button
                        type="button"
                        onClick={handleAdvanceActiveStep}
                        className="w-full min-h-[58px] px-6 py-4 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-base font-bold text-white shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer"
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
                        <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                          {availableDeliveries.length} corrida(s)
                        </span>
                      </div>

                      {availableDeliveries.length === 0 ? (
                        <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-7 text-center space-y-4">
                          <div className="space-y-1">
                            <p className="text-base font-bold text-[#1F1A17]">
                              Sem corridas na fila agora
                            </p>
                            <p className="text-xs text-[#6B5F57]">
                              Aguarde novos pedidos da cidade ou recarregue as ofertas de teste.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAvailableDeliveries(INITIAL_AVAILABLE_DELIVERIES)}
                            className="min-h-[48px] px-6 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-bold text-white transition cursor-pointer"
                          >
                            Buscar novas corridas
                          </button>
                        </div>
                      ) : (
                        availableDeliveries.map((delivery) => {
                          const totalPay = delivery.baseEarnings + delivery.bonus;
                          return (
                            <article
                              key={delivery.id}
                              className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-4"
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
                                  <p className="text-xs text-[#6B5F57] tabular-nums">
                                    {formatKm(delivery.distanceKm)} · Pedido {delivery.orderNumber}
                                  </p>
                                </div>

                                <div className="text-right shrink-0">
                                  <p className="text-lg font-extrabold text-[#1F1A17] tabular-nums leading-tight">
                                    {formatBRL(totalPay)}
                                  </p>
                                  {delivery.bonus > 0 && (
                                    <p className="text-[11px] font-medium text-[#6B5F57] tabular-nums">
                                      Base {formatBRL(delivery.baseEarnings)}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="rounded-[18px] bg-[#FDF6EC] border border-[#E9DCC8] p-3.5 space-y-2 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#6B5F57]">Retirada</span>
                                  <span className="font-bold text-[#1F1A17]">
                                    {delivery.pickupNeighborhood}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#6B5F57]">Entrega</span>
                                  <span className="font-bold text-[#1F1A17]">
                                    {delivery.deliveryNeighborhood}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleRejectDelivery(delivery)}
                                  className="min-h-[50px] px-4 py-3 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/40 active:scale-[0.98] text-sm font-bold text-[#1F1A17] transition cursor-pointer"
                                >
                                  Recusar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAcceptDelivery(delivery)}
                                  className="min-h-[50px] px-4 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-sm font-bold text-white transition cursor-pointer"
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
                    Meus ganhos
                  </h1>

                  {/* 3 Cards de Ganhos */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-1">
                      <p className="text-xs font-medium text-[#6B5F57]">Hoje</p>
                      <p className="text-xl font-bold text-[#1F1A17] tabular-nums">
                        {formatBRL(todayEarnings)}
                      </p>
                    </div>

                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-1">
                      <p className="text-xs font-medium text-[#6B5F57]">Semana</p>
                      <p className="text-xl font-bold text-[#1F1A17] tabular-nums">
                        {formatBRL(weekEarnings)}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-[#6B5F57]">
                        Saldo disponível
                      </p>
                      <p className="text-3xl font-extrabold text-[#1F1A17] tabular-nums tracking-tight">
                        {formatBRL(availableBalance)}
                      </p>
                    </div>
                    <div className="w-12 h-12 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center text-[#C62F2B] shrink-0">
                      <Wallet className="w-6 h-6" strokeWidth={2} />
                    </div>
                  </div>

                  {/* Gráfico de Barras dos Últimos 7 Dias */}
                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#1F1A17]">
                        Últimos 7 dias
                      </h2>
                      <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                        Total {formatBRL(weekEarnings)}
                      </span>
                    </div>

                    <div className="grid grid-cols-7 gap-2 items-end h-[156px] pt-4">
                      {weekBars.map((bar) => {
                        const heightPct = Math.max(
                          14,
                          Math.round((bar.amount / maxWeekBar) * 100)
                        );
                        return (
                          <div
                            key={bar.id}
                            className="flex flex-col items-center justify-end h-full gap-1.5"
                          >
                            <span className="text-[10px] font-semibold text-[#6B5F57] tabular-nums">
                              {Math.round(bar.amount)}
                            </span>
                            <div className="w-full flex-1 flex items-end justify-center">
                              <div
                                className={`w-full max-w-[26px] rounded-t-xl transition-all ${
                                  bar.isToday ? 'bg-[#C62F2B]' : 'bg-[#E9DCC8]'
                                }`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                            <span
                              className={`text-[11px] ${
                                bar.isToday
                                  ? 'font-bold text-[#C62F2B]'
                                  : 'font-medium text-[#6B5F57]'
                              }`}
                            >
                              {bar.dayLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Sacar via PIX */}
                  {!isWithdrawOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        setWithdrawPixKey(COURIER_PROFILE.pixKey);
                        setWithdrawAmountInput('');
                        setWithdrawError('');
                        setIsWithdrawOpen(true);
                      }}
                      className="w-full min-h-[54px] px-6 py-3.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <DollarSign className="w-5 h-5 shrink-0" strokeWidth={2.3} />
                      <span>Sacar via PIX</span>
                    </button>
                  ) : (
                    <form
                      onSubmit={handleWithdrawSubmit}
                      className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-[#1F1A17]">
                          Sacar via PIX
                        </h2>
                        <span className="text-xs font-semibold text-[#6B5F57] tabular-nums">
                          Disponível: {formatBRL(availableBalance)}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="pix-withdraw-key"
                          className="text-xs font-semibold text-[#1F1A17] block"
                        >
                          Chave PIX
                        </label>
                        <input
                          id="pix-withdraw-key"
                          type="text"
                          value={withdrawPixKey}
                          onChange={(e) => {
                            setWithdrawPixKey(e.target.value);
                            if (withdrawError) setWithdrawError('');
                          }}
                          placeholder="CPF, celular ou e-mail"
                          className="w-full min-h-[48px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="pix-withdraw-amount"
                            className="text-xs font-semibold text-[#1F1A17]"
                          >
                            Valor do saque
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setWithdrawAmountInput(
                                availableBalance.toFixed(2).replace('.', ',')
                              );
                              setWithdrawError('');
                            }}
                            className="min-h-[36px] px-2 text-xs font-bold text-[#C62F2B] cursor-pointer"
                          >
                            Usar máximo
                          </button>
                        </div>
                        <div className="relative">
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6B5F57]">
                            R$
                          </span>
                          <input
                            id="pix-withdraw-amount"
                            type="text"
                            inputMode="decimal"
                            value={withdrawAmountInput}
                            onChange={(e) => {
                              setWithdrawAmountInput(e.target.value);
                              if (withdrawError) setWithdrawError('');
                            }}
                            placeholder="0,00"
                            className="w-full min-h-[48px] pl-10 pr-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-bold text-[#1F1A17] tabular-nums focus:outline-none focus:border-[#C62F2B]"
                          />
                        </div>
                      </div>

                      {withdrawError && (
                        <p className="text-xs font-semibold text-[#C62F2B]">
                          {withdrawError}
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsWithdrawOpen(false);
                            setWithdrawError('');
                          }}
                          className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] transition cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-bold text-white transition cursor-pointer"
                        >
                          Confirmar saque
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              )}

              {/* ABA 3: HISTÓRICO */}
              {activeTab === 'historico' && (
                <section aria-label="Histórico de entregas" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-lg font-bold text-[#1F1A17]">
                      Histórico
                    </h1>
                    <span className="text-xs font-medium text-[#6B5F57] tabular-nums">
                      {historyList.length} concluída(s)
                    </span>
                  </div>

                  <div className="space-y-3">
                    {historyList.map((entry) => {
                      const entryTotal = entry.value + entry.bonus;
                      return (
                        <article
                          key={entry.id}
                          className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-medium text-[#6B5F57] tabular-nums">
                              {entry.dateLabel}
                            </p>
                            <h2 className="text-sm font-bold text-[#1F1A17] truncate">
                              {entry.restaurantName}
                            </h2>
                            <p className="text-xs text-[#6B5F57] tabular-nums">
                              Taxa {formatBRL(entry.value)}
                              {entry.bonus > 0
                                ? ` · Bônus FOME ${formatBRL(entry.bonus)}`
                                : ' · Sem bônus'}
                            </p>
                          </div>

                          <div className="text-right shrink-0 space-y-0.5">
                            <p className="text-base font-bold text-[#15803D] tabular-nums">
                              {formatBRL(entryTotal)}
                            </p>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                              <Check className="w-3.5 h-3.5" strokeWidth={2.3} />
                              <span>Concluída</span>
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
                        src={COURIER_PROFILE.photoUrl}
                        alt={COURIER_PROFILE.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-lg font-bold text-[#1F1A17] truncate">
                        {COURIER_PROFILE.name}
                      </h2>
                      <p className="text-xs text-[#6B5F57] flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#15803D] shrink-0" strokeWidth={2.2} />
                        <span>Entregador verificado · {COURIER_PROFILE.city}</span>
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] divide-y divide-[#E9DCC8] overflow-hidden">
                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#6B5F57]">
                        Placa da moto
                      </span>
                      <span className="text-sm font-bold text-[#1F1A17] tabular-nums">
                        {COURIER_PROFILE.plate}
                      </span>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#6B5F57]">
                        Moto cadastrada
                      </span>
                      <span className="text-xs font-semibold text-[#1F1A17] text-right">
                        {COURIER_PROFILE.vehicle}
                      </span>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#6B5F57]">
                        Telefone
                      </span>
                      <span className="text-sm font-semibold text-[#1F1A17] tabular-nums">
                        {COURIER_PROFILE.phone}
                      </span>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#6B5F57]">
                        Chave PIX
                      </span>
                      <span className="text-xs font-semibold text-[#1F1A17] truncate max-w-[210px]">
                        {COURIER_PROFILE.pixKey}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setSignedOut(true)}
                      className="w-full min-h-[52px] px-6 py-3 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-sm font-bold text-[#C62F2B] transition cursor-pointer"
                    >
                      Sair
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
                          : 'text-[#6B5F57] hover:text-[#1F1A17]'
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
