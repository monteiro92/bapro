import React, { useEffect, useMemo, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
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
  RefreshCw,
  ShieldCheck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  acceptMotoboyDeliveryFirestore,
  advanceMotoboyDeliveryStepFirestore,
  checkMotoboyProfileOnceFromServer,
  confirmMotoboyPixReceivedFirestore,
  fetchAvailableMotoboyDeliveriesOnce,
  formatMotoboyChatError,
  markMotoboyDmReadFirestore,
  markMotoboyGroupReadFirestore,
  registerOrUpdateMotoboySelfFirestore,
  sendMotoboyDmMessageFirestore,
  sendMotoboyGroupMessageFirestore,
  signInWithGoogle,
  signOutFirebase,
  submitMotoboyAccessRequestFirestore,
  subscribeAuthState,
  subscribeMotoboyDeliveriesForCourier,
  subscribeMotoboyDmMessages,
  subscribeMotoboyDmThread,
  subscribeMotoboyGroupMessages,
  subscribeMotoboyGroupReadCursor,
  subscribeMotoboyProfile,
  subscribeMyMotoboyRequest,
  updateMotoboyOnlineFirestore,
  updateMotoboyPixKeySelfFirestore,
  type MotoboyDeliveryDoc,
  type MotoboyDeliveryStatus,
  type MotoboyDmMessageDoc,
  type MotoboyDmThreadDoc,
  type MotoboyGroupMessageDoc,
  type MotoboyGroupReadDoc,
  type MotoboyProfileDoc,
  type MotoboyRequestDoc,
} from '../firebase';
import { formatarTelefoneDDI } from '../utils/whatsappOrder';
import { WebPushControlCard } from './WebPushControlCard';
import { triggerServerPushNotification, unregisterPushOnSignOut } from '../utils/webPushClient';
import { formatMotoboyName, formatMotoboyPhone } from '../utils/motoboyFormat';
import { countUnreadGroupMessages, formatUnreadBadge } from '../utils/motoboyChat';
import { MotoboyChatPanel } from './MotoboyChatPanel';

type MotoboyTabKey = 'entregas' | 'ganhos' | 'mensagens' | 'historico' | 'perfil';
type ActiveStepIndex = 0 | 1 | 2 | 3;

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

function statusToStepIndex(status: MotoboyDeliveryStatus): ActiveStepIndex {
  if (status === 'no_restaurante') return 1;
  if (status === 'em_rota') return 2;
  if (status === 'no_cliente') return 3;
  return 0;
}

function stepIndexToNextStatus(
  step: ActiveStepIndex
): 'no_restaurante' | 'em_rota' | 'no_cliente' | 'entregue' {
  if (step === 0) return 'no_restaurante';
  if (step === 1) return 'em_rota';
  if (step === 2) return 'no_cliente';
  return 'entregue';
}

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

function formatDateLabel(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (isSameDay) return `Hoje, ${hh}:${mm}`;
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo}, ${hh}:${mm}`;
}

function isIsoToday(iso?: string): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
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

function buildTelUrl(rawPhone: string | undefined): string | null {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length < 8) return null;
  return `tel:${digits}`;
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
  impersonateMotoboy?: MotoboyProfileDoc | null;
  isMasterReadOnly?: boolean;
  onExitMasterMode?: () => void;
}

export const SaboroMotoboyApp: React.FC<SaboroMotoboyAppProps> = ({
  onExitToApp,
  impersonateMotoboy = null,
  isMasterReadOnly = false,
  onExitMasterMode,
}) => {
  const isReadOnlyMode = Boolean(isMasterReadOnly && impersonateMotoboy);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [checkingProfile, setCheckingProfile] = useState<boolean>(false);
  const [accessRequest, setAccessRequest] = useState<MotoboyRequestDoc | null>(null);
  const [sendingRequest, setSendingRequest] = useState<boolean>(false);
  const [profile, setProfile] = useState<MotoboyProfileDoc | null>(
    isReadOnlyMode ? impersonateMotoboy : null
  );

  // Registration / Edit profile form
  const [isEditingProfile, setIsEditingProfile] = useState<boolean>(false);
  const [formName, setFormName] = useState<string>('');
  const [formPhone, setFormPhone] = useState<string>('');
  const [formPlate, setFormPlate] = useState<string>('');
  const [formPixKey, setFormPixKey] = useState<string>('');
  const [formCity, setFormCity] = useState<string>('Redenção - PA');
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [profileFormError, setProfileFormError] = useState<string>('');

  // Real Firestore deliveries
  const [availableDeliveries, setAvailableDeliveries] = useState<MotoboyDeliveryDoc[]>([]);
  const [myDeliveries, setMyDeliveries] = useState<MotoboyDeliveryDoc[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [refreshingDeliveries, setRefreshingDeliveries] = useState<boolean>(false);
  const [busyDeliveryId, setBusyDeliveryId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MotoboyTabKey>('entregas');
  const [messageChannel, setMessageChannel] = useState<'master' | 'group'>('master');
  const [dmThread, setDmThread] = useState<MotoboyDmThreadDoc | null>(null);
  const [dmMessages, setDmMessages] = useState<MotoboyDmMessageDoc[]>([]);
  const [dmError, setDmError] = useState<string | null>(null);
  const [dmRetryNonce, setDmRetryNonce] = useState<number>(0);
  const [groupMessages, setGroupMessages] = useState<MotoboyGroupMessageDoc[]>([]);
  const [groupReadCursor, setGroupReadCursor] = useState<MotoboyGroupReadDoc | null>(null);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [groupRetryNonce, setGroupRetryNonce] = useState<number>(0);

  // PIX key edit inline
  const [isEditingPixKey, setIsEditingPixKey] = useState<boolean>(false);
  const [pixKeyInput, setPixKeyInput] = useState<string>('');
  const [pixKeyError, setPixKeyError] = useState<string>('');
  const [savingPixKey, setSavingPixKey] = useState<boolean>(false);

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    const prevTitle = document.title;
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#D92027';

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
    const timer = window.setTimeout(() => setFeedbackMessage(null), 3000);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        setFormName((prev) => prev || user.displayName || '');
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (isReadOnlyMode && impersonateMotoboy) {
      setProfile(impersonateMotoboy);
      setProfileLoading(false);
      setFormName(impersonateMotoboy.name);
      setFormPhone(impersonateMotoboy.phone);
      setFormPlate(impersonateMotoboy.plate);
      setFormPixKey(impersonateMotoboy.pixKey);
      setFormCity(impersonateMotoboy.city || 'Redenção - PA');
      return;
    }
    if (!authUser?.uid) {
      setProfile(null);
      setProfileError(null);
      setProfileLoading(false);
      return;
    }
    setProfileLoading(true);
    setProfileError(null);
    const unsub = subscribeMotoboyProfile(
      authUser.uid,
      (loaded) => {
        setProfile(loaded);
        setProfileError(null);
        setProfileLoading(false);
        if (loaded) {
          setFormName(loaded.name);
          setFormPhone(loaded.phone);
          setFormPlate(loaded.plate);
          setFormPixKey(loaded.pixKey);
          setFormCity(loaded.city || 'Redenção - PA');
        } else {
          setFormName(authUser.displayName || '');
        }
      },
      () => {
        setProfileLoading(false);
        setProfileError(
          'Não foi possível verificar seu cadastro agora. Toque em "Verificar novamente" ou abra no Safari/Chrome.'
        );
      }
    );
    return () => unsub();
  }, [authUser, isReadOnlyMode, impersonateMotoboy]);

  useEffect(() => {
    if (isReadOnlyMode || !authUser?.uid || profile) {
      setAccessRequest(null);
      return;
    }
    const unsub = subscribeMyMotoboyRequest(authUser.uid, setAccessRequest);
    return () => unsub();
  }, [authUser?.uid, isReadOnlyMode, profile]);

  useEffect(() => {
    const targetUid = isReadOnlyMode ? impersonateMotoboy?.uid : authUser?.uid;
    const isTargetActive = isReadOnlyMode ? true : Boolean(profile?.ativo);
    if (!targetUid || !isTargetActive) {
      setAvailableDeliveries([]);
      setMyDeliveries([]);
      return;
    }
    const unsub = subscribeMotoboyDeliveriesForCourier(
      targetUid,
      ({ available, mine }) => {
        setAvailableDeliveries(available);
        setMyDeliveries(mine);
      }
    );
    return () => unsub();
  }, [authUser?.uid, profile?.ativo, isReadOnlyMode, impersonateMotoboy?.uid]);

  const targetChatUid = isReadOnlyMode
    ? impersonateMotoboy?.uid || ''
    : authUser?.uid || '';

  // Real-time individual DM chat (Master <-> Motoboy)
  useEffect(() => {
    if (!targetChatUid || (!isReadOnlyMode && !profile)) {
      setDmThread(null);
      setDmMessages([]);
      setDmError(null);
      return;
    }
    const unsubThread = subscribeMotoboyDmThread(targetChatUid, setDmThread);
    const unsubMsgs = subscribeMotoboyDmMessages(
      targetChatUid,
      (list) => {
        setDmMessages(list);
        setDmError(null);
      },
      (err) => {
        setDmError(formatMotoboyChatError(err, 'dm'));
      }
    );
    return () => {
      unsubThread();
      unsubMsgs();
    };
  }, [targetChatUid, isReadOnlyMode, Boolean(profile), dmRetryNonce]);

  // Real-time single group chat (Master + active motoboys only)
  useEffect(() => {
    const canReadGroup = Boolean(targetChatUid && (isReadOnlyMode || profile?.ativo));
    if (!canReadGroup) {
      setGroupMessages([]);
      setGroupReadCursor(null);
      setGroupError(
        profile && !profile.ativo
          ? 'Seu acesso ao grupo está suspenso enquanto sua conta estiver inativa.'
          : null
      );
      return;
    }
    const unsubGroup = subscribeMotoboyGroupMessages(
      (list) => {
        setGroupMessages(list);
        setGroupError(null);
      },
      (err) => {
        setGroupError(formatMotoboyChatError(err, 'group'));
      }
    );
    const unsubCursor = subscribeMotoboyGroupReadCursor(
      targetChatUid,
      setGroupReadCursor
    );
    return () => {
      unsubGroup();
      unsubCursor();
    };
  }, [targetChatUid, isReadOnlyMode, profile?.ativo, groupRetryNonce]);

  const dmUnreadCount = dmThread?.motoboyUnreadCount || 0;
  const groupUnreadCount = useMemo(() => {
    if (!targetChatUid || (!isReadOnlyMode && !profile?.ativo)) return 0;
    return countUnreadGroupMessages(
      groupMessages,
      targetChatUid,
      groupReadCursor?.lastReadAt || ''
    );
  }, [targetChatUid, isReadOnlyMode, profile?.ativo, groupMessages, groupReadCursor?.lastReadAt]);
  const totalUnreadMessages = dmUnreadCount + groupUnreadCount;

  // Mark DM read when viewing Master chat (NEVER in read-only Master Mode)
  useEffect(() => {
    if (isReadOnlyMode || activeTab !== 'mensagens' || messageChannel !== 'master') return;
    if (!targetChatUid) return;
    const latestMsgAt = dmMessages[dmMessages.length - 1]?.createdAt || dmThread?.lastMessageAt || '';
    const hasUnread = Boolean(dmThread && dmThread.motoboyUnreadCount > 0);
    const hasNewerFromAdmin = Boolean(
      latestMsgAt &&
        (!dmThread?.motoboyLastReadAt || latestMsgAt > dmThread.motoboyLastReadAt) &&
        dmMessages.some((m) => m.senderRole === 'admin' && m.createdAt === latestMsgAt)
    );
    if (hasUnread || hasNewerFromAdmin) {
      void markMotoboyDmReadFirestore({
        motoboyUid: targetChatUid,
        viewerRole: 'motoboy',
        latestMessageAt: latestMsgAt,
      });
    }
  }, [
    isReadOnlyMode,
    activeTab,
    messageChannel,
    targetChatUid,
    dmMessages.length,
    dmThread?.motoboyUnreadCount,
  ]);

  // Mark group read when viewing group chat (NEVER in read-only Master Mode)
  useEffect(() => {
    if (
      isReadOnlyMode ||
      activeTab !== 'mensagens' ||
      messageChannel !== 'group' ||
      !profile?.ativo ||
      groupUnreadCount <= 0
    ) {
      return;
    }
    const latestMsgAt = groupMessages[groupMessages.length - 1]?.createdAt || '';
    void markMotoboyGroupReadFirestore({ latestMessageAt: latestMsgAt });
  }, [
    isReadOnlyMode,
    activeTab,
    messageChannel,
    profile?.ativo,
    groupUnreadCount,
    groupMessages,
  ]);

  const activeDelivery = useMemo(() => {
    return (
      myDeliveries.find(
        (d) =>
          d.status === 'aceita' ||
          d.status === 'no_restaurante' ||
          d.status === 'em_rota' ||
          d.status === 'no_cliente'
      ) || null
    );
  }, [myDeliveries]);

  const activeStep: ActiveStepIndex = activeDelivery
    ? statusToStepIndex(activeDelivery.status)
    : 0;

  const visibleAvailableDeliveries = useMemo(() => {
    const dismissedSet = new Set(dismissedIds);
    return availableDeliveries.filter((d) => !dismissedSet.has(d.id));
  }, [availableDeliveries, dismissedIds]);

  const completedDeliveries = useMemo(() => {
    return myDeliveries
      .filter((d) => d.status === 'entregue')
      .sort(
        (a, b) =>
          Date.parse(b.completedAt || b.updatedAt || b.createdAt || '') -
          Date.parse(a.completedAt || a.updatedAt || a.createdAt || '')
      );
  }, [myDeliveries]);

  const pendingPixTotal = useMemo(() => {
    return completedDeliveries
      .filter((item) => item.pixStatus === 'aguardando_pix')
      .reduce((sum, item) => sum + item.baseEarnings + item.bonus, 0);
  }, [completedDeliveries]);

  const receivedTodayTotal = useMemo(() => {
    return completedDeliveries
      .filter(
        (item) =>
          item.pixStatus === 'recebido' &&
          isIsoToday(item.completedAt || item.updatedAt || item.createdAt)
      )
      .reduce((sum, item) => sum + item.baseEarnings + item.bonus, 0);
  }, [completedDeliveries]);

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setAuthError('');
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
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
      } else if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        setAuthError('Abra saboro.pro/motoboy no Safari ou Chrome para entrar com o Google.');
      } else {
        setAuthError(
          'Não foi possível entrar com o Google. Se abriu pelo Instagram, abra no Safari ou Chrome.'
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleRecheckProfile = async () => {
    if (!authUser?.uid || checkingProfile) return;
    setCheckingProfile(true);
    setProfileError(null);
    const res = await checkMotoboyProfileOnceFromServer(authUser.uid);
    setCheckingProfile(false);
    if (!res.ok) {
      setProfileError(res.error || 'Erro ao consultar o servidor.');
      return;
    }
    if (res.profile) {
      setProfile(res.profile);
      setFormName(res.profile.name);
      setFormPhone(res.profile.phone);
      setFormPlate(res.profile.plate);
      setFormPixKey(res.profile.pixKey);
      setFormCity(res.profile.city || 'Redenção - PA');
      setFeedbackMessage(
        res.profile.ativo
          ? 'Cadastro ativo encontrado!'
          : 'Cadastro encontrado (aguardando ativação).'
      );
    } else {
      setFeedbackMessage('Ainda não encontrado para este UID. Confira a conta Google.');
    }
  };

  const handleRequestActivation = async () => {
    if (!authUser?.uid || sendingRequest) return;
    setSendingRequest(true);
    setProfileError(null);
    const res = await submitMotoboyAccessRequestFirestore();
    setSendingRequest(false);
    if (!res.ok) {
      setProfileError(res.error || 'Não foi possível enviar o pedido agora.');
      return;
    }
    void triggerServerPushNotification(
      'motoboy_request_new',
      {
        storeName: formatMotoboyName(
          authUser.displayName || authUser.email?.split('@')[0] || 'Motoboy'
        ),
        motoboyUid: authUser.uid,
      },
      `motoboy-req-${authUser.uid}-${new Date().toISOString().slice(0, 13)}`
    );
    setFeedbackMessage('Pedido enviado! O Admin Master foi avisado.');
  };

  const handleSaveProfileForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyMode) {
      setFeedbackMessage('Modo Master: apenas visualização.');
      return;
    }
    if (!profile) {
      setProfileFormError('Peça ao dono da loja ou ao Admin Master para cadastrar sua conta de motoboy.');
      return;
    }
    const cleanName = formatMotoboyName(formName);
    const cleanPhone = formatMotoboyPhone(formPhone);
    const cleanPlate = formPlate.trim().toUpperCase();
    const cleanPix = formPixKey.trim();
    const cleanCity = formCity.trim() || 'Redenção - PA';

    if (cleanName.length < 2) {
      setProfileFormError('Informe seu nome completo.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 10) {
      setProfileFormError('Informe um WhatsApp válido com DDD.');
      return;
    }
    if (!cleanPix) {
      setProfileFormError('Informe sua chave PIX para receber pelos restaurantes.');
      return;
    }

    setProfileFormError('');
    setSavingProfile(true);
    const res = await registerOrUpdateMotoboySelfFirestore({
      name: cleanName,
      phone: cleanPhone,
      plate: cleanPlate,
      pixKey: cleanPix,
      city: cleanCity,
      photoUrl: authUser?.photoURL || profile.photoUrl || '',
      isNew: false,
    });
    setSavingProfile(false);

    if (!res.ok) {
      setProfileFormError(res.error || 'Não foi possível salvar seu cadastro.');
      return;
    }

    setIsEditingProfile(false);
    setFeedbackMessage('Perfil atualizado na nuvem.');
  };

  const handleToggleOnline = async () => {
    if (isReadOnlyMode) {
      setFeedbackMessage('Modo Master: não é possível alterar o status do motoboy.');
      return;
    }
    if (!profile) return;
    if (activeDelivery && profile.online) {
      setFeedbackMessage('Finalize a entrega em andamento antes de ficar offline.');
      return;
    }
    const next = !profile.online;
    const res = await updateMotoboyOnlineFirestore(next);
    if (!res.ok) {
      setFeedbackMessage(res.error || 'Não foi possível alterar seu status.');
      return;
    }
    setFeedbackMessage(
      next ? 'Você está online para novas entregas.' : 'Modo offline ativado.'
    );
  };

  const handleRefreshDeliveries = async () => {
    setRefreshingDeliveries(true);
    setDismissedIds([]);
    const list = await fetchAvailableMotoboyDeliveriesOnce();
    setAvailableDeliveries(list);
    setRefreshingDeliveries(false);
    setFeedbackMessage(
      list.length > 0
        ? `${list.length} entrega(s) disponível(is) atualizada(s).`
        : 'Nenhuma entrega disponível no momento.'
    );
  };

  const handleAcceptDelivery = async (delivery: MotoboyDeliveryDoc) => {
    if (isReadOnlyMode) {
      setFeedbackMessage('Modo Master: apenas visualização. Não é possível aceitar entregas.');
      return;
    }
    if (!profile || busyDeliveryId) return;

    // Regra obrigatória: abrir WhatsApp do restaurante de forma síncrona no toque, antes de qualquer await.
    const cleanOrderNumber = (delivery.orderNumber || '').replace(/^#/, '').trim();
    const message = `Oi! Aceitei o pedido #${cleanOrderNumber} e tô indo buscar.`;
    const waUrl = buildMotoboyWhatsAppUrl(delivery.restaurantPhone, message);
    if (waUrl) {
      openWhatsAppDirect(waUrl);
    }

    setBusyDeliveryId(delivery.id);
    const res = await acceptMotoboyDeliveryFirestore(delivery.id, profile.name);
    setBusyDeliveryId(null);

    if (!res.ok) {
      setFeedbackMessage(res.error || 'Não foi possível aceitar a entrega.');
      return;
    }

    setFeedbackMessage(
      waUrl
        ? `Entrega ${delivery.orderNumber} aceita.`
        : `Entrega ${delivery.orderNumber} aceita. Restaurante sem telefone para abrir o WhatsApp.`
    );
  };

  const handleRejectDelivery = (delivery: MotoboyDeliveryDoc) => {
    if (isReadOnlyMode) {
      setFeedbackMessage('Modo Master: apenas visualização.');
      return;
    }
    setDismissedIds((prev) => (prev.includes(delivery.id) ? prev : [...prev, delivery.id]));
    setFeedbackMessage(`Entrega de ${delivery.restaurantName} ocultada nesta lista.`);
  };

  const handleAdvanceActiveStep = async () => {
    if (isReadOnlyMode) {
      setFeedbackMessage('Modo Master: apenas visualização. Não é possível concluir entregas.');
      return;
    }
    if (!activeDelivery || busyDeliveryId) return;

    // Regra obrigatória: na etapa de chegada ao cliente (step 2 -> 3), abrir WhatsApp direto no toque.
    if (activeStep === 2) {
      const customerName = activeDelivery.customerName.trim() || 'cliente';
      const message = `Oi, ${customerName}! Cheguei com seu pedido, tô aqui na frente.`;
      const waUrl = buildMotoboyWhatsAppUrl(activeDelivery.customerPhone, message);
      if (waUrl) {
        openWhatsAppDirect(waUrl);
      } else {
        setFeedbackMessage('Cliente sem telefone para abrir o WhatsApp.');
      }
    }

    const nextStatus = stepIndexToNextStatus(activeStep);
    setBusyDeliveryId(activeDelivery.id);
    const res = await advanceMotoboyDeliveryStepFirestore(activeDelivery.id, nextStatus);
    setBusyDeliveryId(null);

    if (!res.ok) {
      setFeedbackMessage(res.error || 'Não foi possível atualizar a etapa.');
      return;
    }

    if (nextStatus === 'entregue') {
      const totalEarned =
        Math.round((activeDelivery.baseEarnings + activeDelivery.bonus) * 100) / 100;
      setFeedbackMessage(
        `Entrega concluída! ${formatBRL(totalEarned)} registrado em Aguardando PIX.`
      );
      setActiveTab('ganhos');
    }
  };

  const handleSavePixKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyMode) {
      setFeedbackMessage('Modo Master: apenas visualização. Não é possível mudar o PIX.');
      return;
    }
    const trimmed = pixKeyInput.trim();
    if (!trimmed) {
      setPixKeyError('Informe uma chave PIX válida.');
      return;
    }
    setSavingPixKey(true);
    const res = await updateMotoboyPixKeySelfFirestore(trimmed);
    setSavingPixKey(false);
    if (!res.ok) {
      setPixKeyError(res.error || 'Não foi possível salvar a chave PIX.');
      return;
    }
    setIsEditingPixKey(false);
    setPixKeyError('');
    setFeedbackMessage('Chave PIX atualizada na nuvem.');
  };

  const handleCopyText = async (value: string, successLabel: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setFeedbackMessage(successLabel);
    } catch {
      setFeedbackMessage(value);
    }
  };

  const handleMarkPaymentReceived = async (deliveryId: string) => {
    if (isReadOnlyMode) {
      setFeedbackMessage('Modo Master: apenas visualização.');
      return;
    }
    setBusyDeliveryId(deliveryId);
    const res = await confirmMotoboyPixReceivedFirestore(deliveryId);
    setBusyDeliveryId(null);
    if (!res.ok) {
      setFeedbackMessage(res.error || 'Não foi possível confirmar o recebimento PIX.');
      return;
    }
    setFeedbackMessage('Recebimento PIX confirmado.');
  };

  const handleLogout = async () => {
    await unregisterPushOnSignOut();
    await signOutFirebase();
    setProfile(null);
    setAvailableDeliveries([]);
    setMyDeliveries([]);
    setAuthError('');
    setIsEditingProfile(false);
  };

  const userInitial =
    (profile?.name || authUser?.displayName || authUser?.email || 'M')
      .trim()
      .charAt(0)
      .toUpperCase() || 'M';

  const photoUrl = isReadOnlyMode
    ? profile?.photoUrl || ''
    : profile?.photoUrl || authUser?.photoURL || '';

  return (
    <div className="min-h-dvh w-full bg-[#FDF6EC] text-[#1F1A17] font-['Inter',sans-serif] flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh flex flex-col relative">
        {/* Faixa fixa Modo Master (somente visualização) */}
        {isReadOnlyMode && (
          <div
            role="region"
            aria-label="Modo Master somente leitura"
            className="sticky top-0 z-50 bg-[#1F1713] text-white px-4 py-2.5 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+8px)] flex items-center justify-between gap-2 shadow-md"
          >
            <div className="min-w-0">
              <p className="text-xs font-black tracking-wide uppercase text-[#FFB52E] leading-tight">
                Modo Master
              </p>
              <p className="text-[11px] text-white/85 truncate">
                Apenas visualização · {formatMotoboyName(profile?.name || '')}
              </p>
            </div>
            <button
              type="button"
              onClick={onExitMasterMode}
              className="min-h-[36px] px-3 py-1.5 rounded-full bg-white text-[#1F1713] hover:bg-[#FFF7EC] text-[11px] font-extrabold shrink-0 cursor-pointer"
            >
              Voltar ao Master
            </button>
          </div>
        )}

        {/* Feedback Inline Discreto */}
        {feedbackMessage && (
          <div
            role="status"
            className={`fixed left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-32px)] max-w-[398px] bg-[#1F1A17] text-[#FDF6EC] pl-4 pr-1.5 py-1 rounded-full shadow-lg flex items-center justify-between gap-2 text-xs font-medium ${
              isReadOnlyMode
                ? 'top-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+74px)]'
                : 'top-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+12px)]'
            }`}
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

        {!isReadOnlyMode && (!authReady || profileLoading) ? (
          <main className="flex-1 px-4 flex flex-col items-center justify-center gap-3 text-center">
            <div className="w-12 h-12 rounded-full bg-white border border-[#E9DCC8] flex items-center justify-center text-[#C62F2B] shadow-xs">
              <Bike className="w-6 h-6 animate-pulse" strokeWidth={2} />
            </div>
            <p className="text-sm font-semibold text-[#5A5048]">
              Conectando ao Saborô Motoboy...
            </p>
          </main>
        ) : !isReadOnlyMode && !authUser ? (
          /* ======================== TELA DE LOGIN ======================== */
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
                  Faça login com Google para acessar entregas reais e seus ganhos.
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
        ) : !profile ? (
          /* ======================== ACESSO RESTRITO (SEM AUTOCADASTRO GOOGLE) ======================== */
          <main className="flex-1 px-4 py-8 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+24px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)] flex flex-col justify-center">
            <section className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center mx-auto text-[#C62F2B]">
                <ShieldCheck className="w-7 h-7" strokeWidth={2} />
              </div>

              <div className="space-y-1.5">
                <p className="text-sm font-extrabold tracking-tight text-[#C62F2B]">
                  Saborô Motoboy
                </p>
                <h1 className="text-lg font-bold text-[#1F1A17]">
                  {profileError ? 'Erro ao verificar seu cadastro' : 'Conta não cadastrada como motoboy'}
                </h1>
                <p className="text-xs text-[#5A5048] leading-relaxed">
                  {profileError
                    ? profileError
                    : 'O cadastro de entregadores é feito pelo dono da loja ou pelo Admin Master. Envie o código (UID) abaixo para liberar seu acesso.'}
                </p>
                {authUser?.email && (
                  <p className="text-[11px] font-semibold text-[#5A5048] pt-1 break-all">
                    Conta conectada: <strong className="text-[#1F1A17]">{authUser.email}</strong>
                  </p>
                )}
              </div>

              <div className="rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] p-3.5 text-left space-y-1.5">
                <p className="text-[11px] font-bold text-[#5A5048]">Seu identificador (UID):</p>
                <div className="flex items-start justify-between gap-2">
                  <code className="text-[11px] font-mono font-semibold text-[#1F1A17] break-all leading-snug select-all">
                    {authUser?.uid || ''}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(authUser?.uid || '', 'UID copiado!')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E9DCC8] text-[11px] font-bold text-[#1F1A17] shrink-0 cursor-pointer"
                  >
                    Copiar
                  </button>
                </div>
              </div>

              {accessRequest ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs font-bold text-emerald-800 space-y-1">
                  <p>Pedido enviado! Aguardando ativação do Admin Master.</p>
                  <p className="text-[11px] font-medium text-emerald-700">
                    Assim que ele tocar em Ativar, esta tela libera sozinha.
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={sendingRequest}
                  onClick={() => void handleRequestActivation()}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-full bg-[#1E7A3E] hover:bg-[#176131] disabled:opacity-60 text-xs font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                  <span>
                    {sendingRequest ? 'Enviando pedido...' : 'Solicitar ativação ao Admin Master'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={checkingProfile}
                onClick={() => void handleRecheckProfile()}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] disabled:opacity-60 text-xs font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 shrink-0 ${checkingProfile ? 'animate-spin' : ''}`}
                  strokeWidth={2.2}
                />
                <span>{checkingProfile ? 'Verificando...' : 'Verificar novamente'}</span>
              </button>

              <p className="text-[11px] text-[#7A6658]">
                Dica: se você abriu pelo Instagram, abra <strong>saboro.pro/motoboy</strong> no Safari ou Chrome.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                {onExitToApp ? (
                  <button
                    type="button"
                    onClick={onExitToApp}
                    className="min-h-[48px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] cursor-pointer"
                  >
                    Voltar ao Saborô
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="min-h-[48px] px-4 py-2 rounded-full bg-white border border-[#E9DCC8] text-xs font-bold text-[#C62F2B] cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-4 h-4 shrink-0" strokeWidth={2} />
                  <span>Sair</span>
                </button>
              </div>
            </section>
          </main>
        ) : isEditingProfile ? (
          /* ======================== EDIÇÃO DE DADOS (APENAS MOTOBOY CADASTRADO) ======================== */
          <main className="flex-1 px-4 py-6 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+20px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)] flex flex-col justify-center">
            <div className="mb-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditingProfile(false);
                  setProfileFormError('');
                }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-white border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>Voltar</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLogout()}
                className="min-h-[44px] px-4 py-2 rounded-full bg-white border border-[#E9DCC8] text-xs font-semibold text-[#C62F2B] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>Sair</span>
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveProfileForm(e)}
              className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 space-y-4"
            >
              <div className="space-y-1">
                <p className="text-lg font-extrabold tracking-tight text-[#C62F2B]">
                  Saborô Motoboy
                </p>
                <h1 className="text-xl font-bold text-[#1F1A17]">
                  Editar meus dados
                </h1>
                <p className="text-xs text-[#5A5048]">
                  Seus dados ficam salvos na nuvem para os restaurantes e pagamentos PIX.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#1F1A17]">Nome completo</span>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ex.: João Pereira"
                    maxLength={120}
                    className="w-full h-[48px] px-4 rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#1F1A17]">WhatsApp com DDD</span>
                  <input
                    type="tel"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="(94) 99999-9999"
                    maxLength={30}
                    className="w-full h-[48px] px-4 rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#1F1A17]">Placa da moto</span>
                    <input
                      type="text"
                      value={formPlate}
                      onChange={(e) => setFormPlate(e.target.value.toUpperCase())}
                      placeholder="ABC-1D23"
                      maxLength={20}
                      className="w-full h-[48px] px-4 rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] uppercase focus:outline-none focus:border-[#C62F2B]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#1F1A17]">Cidade</span>
                    <input
                      type="text"
                      value={formCity}
                      onChange={(e) => setFormCity(e.target.value)}
                      placeholder="Redenção - PA"
                      maxLength={100}
                      className="w-full h-[48px] px-4 rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#1F1A17]">Sua chave PIX</span>
                  <input
                    type="text"
                    value={formPixKey}
                    onChange={(e) => setFormPixKey(e.target.value)}
                    placeholder="CPF, celular ou e-mail"
                    maxLength={160}
                    className="w-full h-[48px] px-4 rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                  />
                </label>
              </div>

              {profileFormError && (
                <p role="alert" className="text-xs font-semibold text-[#C62F2B]">
                  {profileFormError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full min-h-[54px] px-6 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] disabled:opacity-60 text-sm font-bold text-white transition cursor-pointer"
              >
                {savingProfile ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </form>
          </main>
        ) : !profile.ativo ? (
          /* ======================== CADASTRO PENDENTE DE APROVAÇÃO ======================== */
          <main className="flex-1 px-4 py-8 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+24px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)] flex flex-col justify-center">
            <section className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center mx-auto text-[#D97706]">
                <Clock className="w-7 h-7" strokeWidth={2} />
              </div>

              <div className="space-y-1.5">
                <h1 className="text-lg font-bold text-[#1F1A17]">
                  Cadastro aguardando ativação
                </h1>
                <p className="text-xs text-[#5A5048] leading-relaxed">
                  Olá, <strong>{formatMotoboyName(profile.name)}</strong>! Seu cadastro real foi salvo na nuvem.
                  Assim que o Admin Master aprovar sua conta, as corridas disponíveis vão aparecer aqui.
                </p>
              </div>

              <div className="rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] p-3.5 text-left space-y-1.5">
                <p className="text-[11px] font-bold text-[#5A5048]">Seu identificador (UID):</p>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-[11px] font-semibold text-[#1F1A17] truncate">
                    {profile.uid}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(profile.uid, 'UID copiado!')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E9DCC8] text-[11px] font-bold text-[#1F1A17] shrink-0 cursor-pointer"
                  >
                    Copiar
                  </button>
                </div>
              </div>

              {isReadOnlyMode ? (
                <button
                  type="button"
                  onClick={onExitMasterMode}
                  className="w-full min-h-[48px] px-4 py-2 rounded-full bg-[#1F1713] text-white text-xs font-bold cursor-pointer"
                >
                  Voltar ao Master
                </button>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(true)}
                      className="min-h-[48px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] cursor-pointer"
                    >
                      Editar dados
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="min-h-[48px] px-4 py-2 rounded-full bg-white border border-[#E9DCC8] text-xs font-bold text-[#C62F2B] cursor-pointer"
                    >
                      Sair
                    </button>
                  </div>

                  {onExitToApp && (
                    <button
                      type="button"
                      onClick={onExitToApp}
                      className="w-full min-h-[44px] text-xs font-bold text-[#5A5048] hover:text-[#1F1A17] cursor-pointer"
                    >
                      Voltar ao Saborô inicial
                    </button>
                  )}
                </>
              )}
            </section>
          </main>
        ) : (
          /* ======================== ÁREA LOGADA E ATIVA DO MOTOBOY ======================== */
          <>
            {/* Barra Superior */}
            <header
              className={`${
                isReadOnlyMode ? 'relative' : 'sticky top-0 pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))]'
              } z-30 bg-[#FDF6EC]/95 backdrop-blur-md border-b border-[#E9DCC8]`}
            >
              <div className="px-4 h-[68px] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold tracking-tight text-[#C62F2B] leading-tight truncate">
                    Saborô Motoboy
                  </p>
                  <p className="text-xs font-semibold text-[#5A5048] truncate">
                    {formatMotoboyName(profile.name)}
                  </p>
                </div>

                {/* Interruptor Grande Online / Offline */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.online}
                  disabled={isReadOnlyMode}
                  onClick={() => void handleToggleOnline()}
                  className={`min-h-[48px] px-5 py-2.5 rounded-full font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                    isReadOnlyMode ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                  } ${
                    profile.online
                      ? 'bg-[#1E7A3E] text-white'
                      : 'bg-white border border-[#E9DCC8] text-[#1F1A17]'
                  }`}
                >
                  <Power className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                  <span>{profile.online ? 'Online' : 'Offline'}</span>
                </button>
              </div>
            </header>

            {/* Área Principal */}
            <main className="flex-1 px-4 pt-5 pb-[calc(94px+env(safe-area-inset-bottom,0px))] space-y-4">
              {/* ABA 1: ENTREGAS */}
              {activeTab === 'entregas' && (
                <section aria-label="Entregas" className="space-y-4">
                  {!profile.online && !activeDelivery ? (
                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-7 text-center space-y-5">
                      <div className="w-14 h-14 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center mx-auto text-[#C62F2B]">
                        <Bike className="w-7 h-7" strokeWidth={2} />
                      </div>
                      <div className="space-y-1.5">
                        <h1 className="text-lg font-bold text-[#1F1A17]">
                          Fique online para receber entregas
                        </h1>
                        <p className="text-xs text-[#5A5048] leading-relaxed">
                          Somente pedidos reais publicados pelos restaurantes ou Admin aparecem para você.
                        </p>
                      </div>
                      {isReadOnlyMode ? (
                        <div className="w-full min-h-[48px] px-4 py-3 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#5A5048]">
                          Modo Master: apenas visualização
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleToggleOnline()}
                          className="w-full min-h-[56px] px-6 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-base font-bold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                        >
                          <Power className="w-5 h-5 shrink-0" strokeWidth={2.3} />
                          <span>Ficar online agora</span>
                        </button>
                      )}
                    </div>
                  ) : activeDelivery ? (
                    /* ENTREGA ATIVA (4 ETAPAS REAIS NO FIRESTORE) */
                    <div className="space-y-4">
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

                      {/* Card de Ganhos */}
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
                          {activeDelivery.restaurantAddress && (
                            <p className="text-xs text-[#5A5048] flex items-start gap-1.5">
                              <MapPin
                                className="w-3.5 h-3.5 text-[#C62F2B] shrink-0 mt-0.5"
                                strokeWidth={2}
                              />
                              <span>{activeDelivery.restaurantAddress}</span>
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          {buildTelUrl(activeDelivery.restaurantPhone) ? (
                            <a
                              href={buildTelUrl(activeDelivery.restaurantPhone) || '#'}
                              className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition"
                            >
                              <Phone className="w-4 h-4 text-[#C62F2B] shrink-0" strokeWidth={2.2} />
                              <span>Ligar</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setFeedbackMessage('Restaurante sem telefone cadastrado.')}
                              className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#5A5048] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Phone className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                              <span>Ligar</span>
                            </button>
                          )}

                          {buildMotoboyWhatsAppUrl(
                            activeDelivery.restaurantPhone,
                            `Oi! Sobre o pedido #${activeDelivery.orderNumber.replace(/^#/, '')}.`
                          ) ? (
                            <a
                              href={
                                buildMotoboyWhatsAppUrl(
                                  activeDelivery.restaurantPhone,
                                  `Oi! Sobre o pedido #${activeDelivery.orderNumber.replace(/^#/, '')}.`
                                ) || '#'
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#1E7A3E]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition"
                            >
                              <MessageCircle
                                className="w-4 h-4 text-[#1E7A3E] shrink-0"
                                strokeWidth={2.2}
                              />
                              <span>WhatsApp</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setFeedbackMessage('Restaurante sem telefone cadastrado.')}
                              className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#5A5048] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                              <span>WhatsApp</span>
                            </button>
                          )}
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
                          {buildTelUrl(activeDelivery.customerPhone) ? (
                            <a
                              href={buildTelUrl(activeDelivery.customerPhone) || '#'}
                              className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition"
                            >
                              <Phone className="w-4 h-4 text-[#C62F2B] shrink-0" strokeWidth={2.2} />
                              <span>Ligar</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setFeedbackMessage('Cliente sem telefone cadastrado.')}
                              className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#5A5048] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Phone className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                              <span>Ligar</span>
                            </button>
                          )}

                          {buildMotoboyWhatsAppUrl(
                            activeDelivery.customerPhone,
                            `Oi, ${activeDelivery.customerName.trim() || 'cliente'}! Estou com seu pedido #${activeDelivery.orderNumber.replace(/^#/, '')}.`
                          ) ? (
                            <a
                              href={
                                buildMotoboyWhatsAppUrl(
                                  activeDelivery.customerPhone,
                                  `Oi, ${activeDelivery.customerName.trim() || 'cliente'}! Estou com seu pedido #${activeDelivery.orderNumber.replace(/^#/, '')}.`
                                ) || '#'
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#1E7A3E]/50 text-xs font-bold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition"
                            >
                              <MessageCircle
                                className="w-4 h-4 text-[#1E7A3E] shrink-0"
                                strokeWidth={2.2}
                              />
                              <span>WhatsApp</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setFeedbackMessage('Cliente sem telefone cadastrado.')}
                              className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#5A5048] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                              <span>WhatsApp</span>
                            </button>
                          )}
                        </div>
                      </article>

                      {/* Único Botão Grande Vermelho da Etapa */}
                      {isReadOnlyMode ? (
                        <div className="w-full min-h-[52px] px-5 py-3 rounded-full bg-[#E9DCC8]/60 border border-[#D7C6B0] text-xs font-bold text-[#5A5048] inline-flex items-center justify-center text-center">
                          Modo Master: apenas visualização (não é possível avançar ou concluir)
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyDeliveryId === activeDelivery.id}
                          onClick={() => void handleAdvanceActiveStep()}
                          className="w-full min-h-[56px] px-6 py-4 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] disabled:opacity-60 text-base font-bold text-white shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer"
                        >
                          <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2.3} />
                          <span>{STEP_BUTTON_LABELS[activeStep]}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    /* LISTA REAL DE ENTREGAS DISPONÍVEIS */
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h1 className="text-lg font-bold text-[#1F1A17]">
                          Entregas disponíveis
                        </h1>
                        <span className="text-xs font-medium text-[#5A5048] tabular-nums">
                          {visibleAvailableDeliveries.length} corrida(s)
                        </span>
                      </div>

                      {visibleAvailableDeliveries.length === 0 ? (
                        <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-7 text-center space-y-4">
                          <div className="space-y-1">
                            <p className="text-base font-bold text-[#1F1A17]">
                              Sem corridas disponíveis agora
                            </p>
                            <p className="text-xs text-[#5A5048]">
                              Novos pedidos reais aparecem aqui assim que forem despachados.
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={refreshingDeliveries}
                            onClick={() => void handleRefreshDeliveries()}
                            className="min-h-[52px] px-6 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] disabled:opacity-60 text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-4 h-4 shrink-0 ${refreshingDeliveries ? 'animate-spin' : ''}`}
                              strokeWidth={2.3}
                            />
                            <span>{refreshingDeliveries ? 'Atualizando...' : 'Atualizar corridas'}</span>
                          </button>
                        </div>
                      ) : (
                        visibleAvailableDeliveries.map((delivery) => {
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
                                      {delivery.bonus > 0 && (
                                        <span className="text-xs font-bold text-[#C62F2B] tabular-nums">
                                          +{formatBRL(delivery.bonus)} bônus
                                        </span>
                                      )}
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
                                    {delivery.pickupNeighborhood || delivery.city}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#5A5048]">Entrega</span>
                                  <span className="font-bold text-[#1F1A17]">
                                    {delivery.deliveryNeighborhood || delivery.customerAddress}
                                  </span>
                                </div>
                              </div>

                              {isReadOnlyMode ? (
                                <p className="text-[11px] font-bold text-[#5A5048] text-center py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8]">
                                  Modo Master: apenas visualização
                                </p>
                              ) : (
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
                                    disabled={busyDeliveryId === delivery.id}
                                    onClick={() => void handleAcceptDelivery(delivery)}
                                    className="min-h-[56px] px-4 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] disabled:opacity-60 text-sm font-bold text-white transition cursor-pointer"
                                  >
                                    Aceitar
                                  </button>
                                </div>
                              )}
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

                      {!isEditingPixKey && !isReadOnlyMode && (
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
                      <form onSubmit={(e) => void handleSavePixKey(e)} className="space-y-2.5">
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
                            disabled={savingPixKey}
                            className="min-h-[48px] px-4 py-2 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] disabled:opacity-60 text-xs font-bold text-white transition cursor-pointer"
                          >
                            {savingPixKey ? 'Salvando...' : 'Salvar'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-2 rounded-[18px] bg-[#FDF6EC] border border-[#E9DCC8] px-4 py-3">
                        <span className="text-sm font-bold text-[#1F1A17] truncate">
                          {profile.pixKey || 'Nenhuma chave cadastrada'}
                        </span>
                        {profile.pixKey && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(profile.pixKey, 'Chave PIX copiada.')
                            }
                            aria-label="Copiar chave PIX"
                            className="min-h-[44px] min-w-[44px] rounded-full bg-white border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] shrink-0 cursor-pointer"
                          >
                            <Copy className="w-4 h-4" strokeWidth={2} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Lista real: Pagamentos dos restaurantes */}
                  <div className="space-y-3">
                    <h2 className="text-base font-bold text-[#1F1A17]">
                      Pagamentos dos restaurantes
                    </h2>

                    {completedDeliveries.length === 0 ? (
                      <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 text-center text-xs text-[#5A5048]">
                        Nenhuma entrega concluída ainda. Seus ganhos reais aparecerão aqui.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {completedDeliveries.map((item) => {
                          const isPending = item.pixStatus === 'aguardando_pix';
                          const totalValue = item.baseEarnings + item.bonus;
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
                                    Pedido {item.orderNumber} ·{' '}
                                    {formatDateLabel(item.completedAt || item.updatedAt)}
                                  </p>
                                </div>

                                <p
                                  className={`text-base font-extrabold tabular-nums shrink-0 ${
                                    isPending ? 'text-[#C62F2B]' : 'text-[#1E7A3E]'
                                  }`}
                                >
                                  {formatBRL(totalValue)}
                                </p>
                              </div>

                              {isPending && !isReadOnlyMode && (
                                <button
                                  type="button"
                                  disabled={busyDeliveryId === item.id}
                                  onClick={() => void handleMarkPaymentReceived(item.id)}
                                  className="w-full min-h-[48px] px-4 py-2.5 rounded-full bg-[#1E7A3E] hover:bg-[#176131] active:scale-[0.98] disabled:opacity-60 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                                >
                                  <Check className="w-4 h-4 shrink-0" strokeWidth={2.3} />
                                  <span>Confirmar PIX recebido</span>
                                </button>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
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
                      {completedDeliveries.length} concluída(s)
                    </span>
                  </div>

                  {completedDeliveries.length === 0 ? (
                    <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 text-center text-xs text-[#5A5048]">
                      Você ainda não finalizou entregas reais nesta conta.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {completedDeliveries.map((entry) => {
                        const isPending = entry.pixStatus === 'aguardando_pix';
                        const totalValue = entry.baseEarnings + entry.bonus;
                        return (
                          <article
                            key={entry.id}
                            className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <p className="text-xs font-medium text-[#5A5048] tabular-nums">
                                {formatDateLabel(entry.completedAt || entry.updatedAt)} ·{' '}
                                {entry.orderNumber}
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
                                {formatBRL(totalValue)}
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
                  )}
                </section>
              )}

              {/* ABA 4: PERFIL */}
              {activeTab === 'perfil' && (
                <section aria-label="Perfil do entregador" className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-lg font-bold text-[#1F1A17]">
                      {isReadOnlyMode ? 'Perfil do motoboy' : 'Meu perfil'}
                    </h1>
                    {!isReadOnlyMode && (
                      <button
                        type="button"
                        onClick={() => setIsEditingProfile(true)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-white border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Editar</span>
                      </button>
                    )}
                  </div>

                  <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-5 flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#E9DCC8] bg-[#C62F2B] text-white flex items-center justify-center shrink-0 font-extrabold text-xl">
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt={formatMotoboyName(profile.name)}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{userInitial}</span>
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-lg font-bold text-[#1F1A17] truncate">
                        {formatMotoboyName(profile.name)}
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
                        {profile.plate || 'Não informada'}
                      </span>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#5A5048]">
                        WhatsApp
                      </span>
                      <span className="text-sm font-semibold text-[#1F1A17] tabular-nums">
                        {profile.phone ? formatMotoboyPhone(profile.phone) : 'Não informado'}
                      </span>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#5A5048]">
                        Chave PIX
                      </span>
                      <span className="text-xs font-semibold text-[#1F1A17] truncate max-w-[210px]">
                        {profile.pixKey || 'Não informada'}
                      </span>
                    </div>
                  </div>

                  {!isReadOnlyMode && (
                    <WebPushControlCard
                      role="motoboy"
                      storeId={profile.storeId || ''}
                      compact
                      onToast={setFeedbackMessage}
                    />
                  )}

                  {isReadOnlyMode ? (
                    <button
                      type="button"
                      onClick={onExitMasterMode}
                      className="w-full min-h-[52px] px-6 py-3 rounded-full bg-[#1F1713] text-white text-sm font-bold transition cursor-pointer"
                    >
                      Voltar ao Master
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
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
                  )}
                </section>
              )}

              {/* ABA: MENSAGENS (Master + Grupo único) */}
              {activeTab === 'mensagens' && (
                <section aria-label="Mensagens" className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-white border border-[#E9DCC8]">
                    <button
                      type="button"
                      onClick={() => setMessageChannel('master')}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        messageChannel === 'master'
                          ? 'bg-[#C62F2B] text-white'
                          : 'text-[#5A5048] hover:text-[#1F1A17]'
                      }`}
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Master</span>
                      {dmUnreadCount > 0 && (
                        <span
                          className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black inline-flex items-center justify-center tabular-nums ${
                            messageChannel === 'master'
                              ? 'bg-white text-[#C62F2B]'
                              : 'bg-[#D92027] text-white'
                          }`}
                        >
                          {formatUnreadBadge(dmUnreadCount)}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setMessageChannel('group')}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        messageChannel === 'group'
                          ? 'bg-[#C62F2B] text-white'
                          : 'text-[#5A5048] hover:text-[#1F1A17]'
                      }`}
                    >
                      <Users className="w-4 h-4 shrink-0" />
                      <span>Grupo</span>
                      {groupUnreadCount > 0 && (
                        <span
                          className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black inline-flex items-center justify-center tabular-nums ${
                            messageChannel === 'group'
                              ? 'bg-white text-[#C62F2B]'
                              : 'bg-[#D92027] text-white'
                          }`}
                        >
                          {formatUnreadBadge(groupUnreadCount)}
                        </span>
                      )}
                    </button>
                  </div>

                  {messageChannel === 'master' ? (
                    <MotoboyChatPanel
                      mode="dm"
                      variant="embedded"
                      title="Admin Master"
                      subtitle="Conversa individual com a equipe Saborô"
                      messages={dmMessages}
                      viewerUid={targetChatUid}
                      otherLastReadAt={dmThread?.masterLastReadAt || ''}
                      readOnly={isReadOnlyMode}
                      errorMessage={dmError}
                      onRetry={() => {
                        setDmError(null);
                        setDmRetryNonce((n) => n + 1);
                      }}
                      emptyMessage="Envie uma mensagem para falar diretamente com o Admin Master."
                      onSend={
                        isReadOnlyMode
                          ? undefined
                          : (text) =>
                              sendMotoboyDmMessageFirestore({
                                motoboyUid: targetChatUid,
                                motoboyName: formatMotoboyName(profile.name),
                                senderRole: 'motoboy',
                                senderName: formatMotoboyName(profile.name),
                                text,
                              })
                      }
                    />
                  ) : (
                    <MotoboyChatPanel
                      mode="group"
                      variant="embedded"
                      title="Grupo dos motoboys"
                      subtitle="Master e todos os motoboys ativos"
                      messages={groupMessages}
                      viewerUid={targetChatUid}
                      readOnly={isReadOnlyMode || !profile.ativo}
                      errorMessage={groupError}
                      onRetry={
                        profile.ativo || isReadOnlyMode
                          ? () => {
                              setGroupError(null);
                              setGroupRetryNonce((n) => n + 1);
                            }
                          : undefined
                      }
                      emptyMessage="Nenhuma mensagem no grupo ainda. Fale com a equipe de entregas!"
                      onSend={
                        isReadOnlyMode || !profile.ativo
                          ? undefined
                          : (text) =>
                              sendMotoboyGroupMessageFirestore({
                                senderRole: 'motoboy',
                                senderName: formatMotoboyName(profile.name),
                                text,
                              })
                      }
                    />
                  )}
                </section>
              )}
            </main>

            {/* Barra Inferior Fixa (5 Abas) */}
            <nav
              aria-label="Navegação do entregador"
              className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-white/95 backdrop-blur-md border-t border-[#E9DCC8] pb-[env(safe-area-inset-bottom,0px)]"
            >
              <div className="grid grid-cols-5 h-[68px] px-1">
                {[
                  { id: 'entregas' as const, label: 'Entregas', Icon: Bike, badge: 0 },
                  { id: 'ganhos' as const, label: 'Ganhos', Icon: Wallet, badge: 0 },
                  {
                    id: 'mensagens' as const,
                    label: 'Mensagens',
                    Icon: MessageCircle,
                    badge: totalUnreadMessages,
                  },
                  { id: 'historico' as const, label: 'Histórico', Icon: History, badge: 0 },
                  { id: 'perfil' as const, label: 'Perfil', Icon: User, badge: 0 },
                ].map(({ id, label, Icon, badge }) => {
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
                      <span className="relative inline-flex">
                        <Icon className="w-5 h-5 shrink-0" strokeWidth={isActive ? 2.4 : 1.9} />
                        {badge > 0 && (
                          <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D92027] text-white text-[9px] font-black inline-flex items-center justify-center tabular-nums leading-none">
                            {formatUnreadBadge(badge)}
                          </span>
                        )}
                      </span>
                      <span
                        className={`text-[10px] leading-none whitespace-nowrap ${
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
