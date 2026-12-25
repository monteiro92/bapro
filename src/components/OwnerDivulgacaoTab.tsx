import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Ban,
  Check,
  Copy,
  CreditCard,
  Download,
  History,
  Image as ImageIcon,
  Loader2,
  Palette,
  QrCode,
  RefreshCw,
  Share2,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { formatBRL, getMenuItemFallbackImage, resolveMenuItemImage } from '../data/saboroData';
import type {
  DivulgacaoBalanceSummary,
  DivulgacaoConfig,
  DivulgacaoGeneration,
  DivulgacaoOrder,
  DivulgacaoOwnerStateResponse,
  DivulgacaoPackage,
  DivulgacaoTemplate,
} from '../types/divulgacao';
import type { Coupon, MenuItem } from '../types/saboro';
import {
  FLYER_DIMENSIONS,
  FlyerFormat,
  getEffectiveProductPrices,
  renderDivulgacaoFlyerToCanvas,
  slugifyFlyerFileName,
} from '../utils/divulgacaoFlyer';
import {
  FLYER_CATEGORY_PALETTES,
  type FlyerPaletteSelection,
  resolveActiveFlyerPalette,
} from '../utils/divulgacaoPalettes';

interface OwnerDivulgacaoTabProps {
  user: User;
  storeId: string;
  storeName: string;
  storeCity?: string;
  storeCategory?: string;
  storeLogoUrl?: string;
  menuItems: MenuItem[];
  storeCoupons: Coupon[];
  isDemoMode?: boolean;
  onToast?: (msg: string) => void;
}

const FALLBACK_TEMPLATES: DivulgacaoTemplate[] = [
  {
    id: 'promocao',
    name: 'Promoção de produtos',
    category: 'promocao',
    description: 'Destaque vibrante para ofertas e descontos do dia.',
    headlineDefault: 'Oferta imperdível de hoje',
    badgeLabel: 'PROMOÇÃO',
    ctaLabel: 'Peça no Saborô',
    primaryColor: '#D73837',
    secondaryColor: '#8F1116',
    accentColor: '#FFC64A',
    textColor: '#FFFFFF',
    layoutStyle: 'promocao',
    active: true,
    sortOrder: 1,
  },
];

function isCouponActive(coupon: Coupon): boolean {
  if (!coupon || !coupon.code?.trim()) return false;
  if (coupon.active === false) return false;
  const raw = coupon as Coupon & { isActive?: boolean };
  if (raw.isActive === false) return false;
  return true;
}

function formatDatePt(iso?: string): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function orderStatusLabel(status: DivulgacaoOrder['status']): { label: string; cls: string } {
  switch (status) {
    case 'paid':
      return { label: 'Pago', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'pending':
      return { label: 'Aguardando PIX', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'manual':
      return { label: 'Liberação manual', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
    case 'refunded':
      return { label: 'Estornado', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    default:
      return { label: 'Cancelado', cls: 'bg-stone-100 text-stone-600 border-stone-200' };
  }
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (!text.trim()) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback abaixo
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const OwnerDivulgacaoTab: React.FC<OwnerDivulgacaoTabProps> = ({
  user,
  storeId,
  storeName,
  storeCity,
  storeCategory,
  storeLogoUrl,
  menuItems,
  storeCoupons,
  isDemoMode = false,
  onToast,
}) => {
  // Server state (config, templates, balance, history)
  const [loadingState, setLoadingState] = useState(false);
  const [stateError, setStateError] = useState<string | null>(null);
  const [config, setConfig] = useState<DivulgacaoConfig | null>(null);
  const [templates, setTemplates] = useState<DivulgacaoTemplate[]>(FALLBACK_TEMPLATES);
  const [balance, setBalance] = useState<DivulgacaoBalanceSummary | null>(null);
  const [generations, setGenerations] = useState<DivulgacaoGeneration[]>([]);
  const [orders, setOrders] = useState<DivulgacaoOrder[]>([]);

  // Selection state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('promocao');
  const [selectedProductId, setSelectedProductId] = useState<string>(() => menuItems[0]?.id || '');
  const [format, setFormat] = useState<FlyerFormat>('story');
  const [paletteSelection, setPaletteSelection] = useState<FlyerPaletteSelection>('auto');
  const [includeCoupon, setIncludeCoupon] = useState(true);

  // Canvas & caption state
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [captionLoading, setCaptionLoading] = useState(false);
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [consuming, setConsuming] = useState(false);
  const [unlockedKey, setUnlockedKey] = useState<string | null>(null);
  const [brokenImageSrcs, setBrokenImageSrcs] = useState<Record<string, boolean>>({});

  // Purchase / PIX modal state
  const [showPlansModal, setShowPlansModal] = useState(false);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('pack_5');
  const [cpfCnpjInput, setCpfCnpjInput] = useState('');
  const [creatingCharge, setCreatingCharge] = useState(false);
  const [chargeError, setChargeError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<DivulgacaoOrder | null>(null);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [cancelingPayment, setCancelingPayment] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);

  // History view
  const [historyTab, setHistoryTab] = useState<'generations' | 'orders'>('generations');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const token = await user.getIdToken();
      const doReq = (t: string) => {
        const headers = new Headers(init.headers || {});
        headers.set('X-Firebase-Auth', t);
        if (init.body && !headers.has('Content-Type')) {
          headers.set('Content-Type', 'application/json');
        }
        return fetch(url, { ...init, headers });
      };
      let resp = await doReq(token);
      if (resp.status === 401) {
        const freshToken = await user.getIdToken(true).catch(() => '');
        if (freshToken) {
          resp = await doReq(freshToken);
        }
      }
      return resp;
    },
    [user]
  );

  const loadOwnerState = useCallback(async () => {
    if (isDemoMode) return;
    setLoadingState(true);
    setStateError(null);
    try {
      const resp = await authFetch('/api/owner/divulgacao/state?storeId=' + encodeURIComponent(storeId));
      const payload = (await resp.json().catch(() => ({}))) as Partial<DivulgacaoOwnerStateResponse> & {
        error?: string;
      };
      if (!resp.ok) {
        setStateError(payload?.error || 'Não foi possível carregar seu saldo de Divulgação.');
        return;
      }
      if (payload.config) {
        setConfig(payload.config);
        const activePkg = payload.config.packages.find((p) => p.active && p.id === 'pack_5')
          || payload.config.packages.find((p) => p.active);
        if (activePkg) {
          setSelectedPackageId((prev) =>
            payload.config!.packages.some((p) => p.active && p.id === prev) ? prev : activePkg.id
          );
        }
      }
      if (Array.isArray(payload.templates) && payload.templates.length > 0) {
        setTemplates(payload.templates);
        setSelectedTemplateId((prev) =>
          payload.templates!.some((t) => t.id === prev) ? prev : payload.templates![0].id
        );
      }
      if (payload.balance) setBalance(payload.balance);
      if (Array.isArray(payload.generations)) setGenerations(payload.generations);
      if (Array.isArray(payload.orders)) setOrders(payload.orders);
    } catch {
      setStateError('Falha de conexão ao carregar Divulgação.');
    } finally {
      setLoadingState(false);
    }
  }, [authFetch, isDemoMode, storeId]);

  useEffect(() => {
    void loadOwnerState();
  }, [loadOwnerState]);

  const availableProducts = useMemo(
    () => menuItems.filter((item) => item && item.id && item.name),
    [menuItems]
  );

  useEffect(() => {
    if (availableProducts.length === 0) {
      setSelectedProductId('');
      return;
    }
    if (selectedProductId === '') return;
    if (!availableProducts.some((item) => item.id === selectedProductId)) {
      setSelectedProductId(availableProducts[0].id);
    }
  }, [availableProducts, selectedProductId]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0] || FALLBACK_TEMPLATES[0],
    [selectedTemplateId, templates]
  );

  const isInstitutional = selectedTemplate.layoutStyle === 'institucional';

  const selectedProduct = useMemo(() => {
    if (!selectedProductId) return null;
    return availableProducts.find((item) => item.id === selectedProductId) || null;
  }, [availableProducts, selectedProductId]);

  const effectiveProductForRender = useMemo(() => {
    if (selectedProduct) return selectedProduct;
    if (isInstitutional) return null;
    return availableProducts[0] || null;
  }, [availableProducts, isInstitutional, selectedProduct]);

  const activePaletteInfo = useMemo(
    () => resolveActiveFlyerPalette(paletteSelection, effectiveProductForRender),
    [effectiveProductForRender, paletteSelection]
  );

  const currentFlyerKey = useMemo(() => {
    return [
      selectedTemplate.id,
      format,
      effectiveProductForRender?.id || 'institucional',
      activePaletteInfo.palette?.id || 'template',
      includeCoupon ? 'c1' : 'c0',
    ].join('|');
  }, [activePaletteInfo.palette?.id, effectiveProductForRender?.id, format, includeCoupon, selectedTemplate.id]);

  const isCurrentUnlocked = isDemoMode || unlockedKey === currentFlyerKey;

  const activeCoupon = useMemo(
    () => storeCoupons.find((coupon) => isCouponActive(coupon)) || null,
    [storeCoupons]
  );

  const effectiveCoupon = useMemo(() => {
    if (!includeCoupon || !activeCoupon) return null;
    const labelText = [activeCoupon.discountLabel, activeCoupon.discountSuffix]
      .filter(Boolean)
      .join(' ')
      .trim();
    const offText =
      labelText ||
      (activeCoupon.type === 'percent' && activeCoupon.value
        ? `${activeCoupon.value}% OFF`
        : activeCoupon.value
          ? `${formatBRL(activeCoupon.value)} OFF`
          : '');
    return {
      code: activeCoupon.code.trim().toUpperCase(),
      offText,
    };
  }, [activeCoupon, includeCoupon]);

  const storeUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://saboro.app';
    return `${origin}/loja/${encodeURIComponent(storeId)}`;
  }, [storeId]);

  const activePackages = useMemo<DivulgacaoPackage[]>(
    () => (config?.packages || []).filter((p) => p.active !== false),
    [config?.packages]
  );

  // Render preview canvas whenever options change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!isInstitutional && !effectiveProductForRender) return;

    let cancelled = false;
    setRendering(true);
    setRenderError(null);

    (async () => {
      try {
        const authToken = isDemoMode ? null : await user.getIdToken().catch(() => null);
        if (cancelled) return;
        await renderDivulgacaoFlyerToCanvas(canvas, {
          format,
          template: selectedTemplate,
          palette: activePaletteInfo.palette,
          storeName,
          storeCity,
          storeCategory,
          storeLogoUrl,
          storeUrl,
          product: effectiveProductForRender,
          coupon: effectiveCoupon,
          authToken,
        });
        if (!cancelled) setRendering(false);
      } catch {
        if (!cancelled) {
          setRenderError('Não foi possível montar a imagem do flyer agora. Tente novamente.');
          setRendering(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    activePaletteInfo.palette,
    effectiveCoupon,
    effectiveProductForRender,
    format,
    isDemoMode,
    isInstitutional,
    selectedTemplate,
    storeCategory,
    storeCity,
    storeLogoUrl,
    storeName,
    storeUrl,
    user,
  ]);

  // Poll pending PIX order while modal is open
  const checkOrderStatus = useCallback(
    async (paymentId: string, silent = false) => {
      if (!silent) {
        setCheckingPayment(true);
        setChargeError(null);
      }
      try {
        const resp = await authFetch(
          `/api/owner/divulgacao/charges/${encodeURIComponent(paymentId)}/status?storeId=${encodeURIComponent(storeId)}`
        );
        const payload = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          order?: DivulgacaoOrder;
          balance?: DivulgacaoBalanceSummary;
          creditedNow?: boolean;
          error?: string;
        };
        if (!resp.ok) {
          if (!silent) {
            setChargeError(payload?.error || 'Não foi possível verificar o pagamento agora.');
          }
          return;
        }
        if (payload.balance) setBalance(payload.balance);
        if (payload.order) {
          setActiveOrder(payload.order);
          setOrders((prev) => {
            const exists = prev.some((o) => o.id === payload.order!.id);
            return exists
              ? prev.map((o) => (o.id === payload.order!.id ? payload.order! : o))
              : [payload.order!, ...prev];
          });
          if (payload.order.status === 'paid') {
            onToast?.(
              payload.creditedNow
                ? `Pagamento confirmado! +${payload.order.credits} créditos liberados.`
                : 'Pagamento já confirmado e créditos liberados.'
            );
            setActiveOrder(null);
            setShowPlansModal(false);
            void loadOwnerState();
          }
        }
      } catch {
        if (!silent) {
          setChargeError('Erro de conexão ao consultar status do PIX.');
        }
      } finally {
        if (!silent) setCheckingPayment(false);
      }
    },
    [authFetch, loadOwnerState, onToast, storeId]
  );

  useEffect(() => {
    if (!showPlansModal || !activeOrder || activeOrder.status !== 'pending') return;
    const timer = window.setInterval(() => {
      void checkOrderStatus(activeOrder.paymentId, true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [activeOrder, checkOrderStatus, showPlansModal]);

  const consumeCreditIfNeeded = async (): Promise<boolean> => {
    if (isDemoMode || isCurrentUnlocked) return true;
    if (balance?.blocked) {
      onToast?.('O recurso de Divulgação está bloqueado para sua loja.');
      return false;
    }
    if (balance && balance.totalAvailable <= 0) {
      setShowPlansModal(true);
      return false;
    }

    setConsuming(true);
    try {
      const prod = effectiveProductForRender;
      const prices = prod ? getEffectiveProductPrices(prod) : { currentPrice: 0 };
      const resp = await authFetch('/api/owner/divulgacao/consume', {
        method: 'POST',
        body: JSON.stringify({
          storeId,
          templateId: selectedTemplate.id,
          format,
          productId: prod?.id || 'institucional',
          productName: prod?.name || storeName,
          productPrice: prices.currentPrice,
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        errorCode?: string;
        error?: string;
        balance?: DivulgacaoBalanceSummary;
        generation?: DivulgacaoGeneration;
        creditSource?: 'free' | 'paid';
      };

      if (resp.status === 402 || payload?.errorCode === 'quota_exceeded') {
        if (payload.balance) setBalance(payload.balance);
        setShowPlansModal(true);
        onToast?.('Limite gratuito atingido. Escolha um pacote para continuar.');
        return false;
      }

      if (!resp.ok) {
        onToast?.(payload?.error || 'Não foi possível liberar esta arte agora.');
        return false;
      }

      if (payload.balance) setBalance(payload.balance);
      if (payload.generation) {
        setGenerations((prev) => [payload.generation!, ...prev].slice(0, 30));
      }
      setUnlockedKey(currentFlyerKey);
      onToast?.(
        payload.creditSource === 'paid'
          ? 'Arte liberada usando 1 crédito pago!'
          : 'Arte liberada usando sua cota gratuita do mês!'
      );
      return true;
    } catch {
      onToast?.('Falha de conexão ao liberar a arte.');
      return false;
    } finally {
      setConsuming(false);
    }
  };

  const exportCanvasBlob = async (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob), 'image/png', 1);
      } catch {
        resolve(null);
      }
    });
  };

  const getFileName = () => {
    const slug = slugifyFlyerFileName(effectiveProductForRender?.name || storeName);
    return `divulgacao-${slug}-${selectedTemplate.id}-${format}.png`;
  };

  const handleDownload = async () => {
    if (rendering || consuming) return;
    if (!isInstitutional && !effectiveProductForRender) return;

    const allowed = await consumeCreditIfNeeded();
    if (!allowed) return;

    setDownloading(true);
    try {
      const blob = await exportCanvasBlob();
      if (!blob) {
        onToast?.('Não foi possível exportar a imagem. Verifique a foto do produto.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = getFileName();
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast?.(`Flyer ${FLYER_DIMENSIONS[format].label} baixado!`);
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    if (rendering || consuming) return;
    if (!isInstitutional && !effectiveProductForRender) return;

    const allowed = await consumeCreditIfNeeded();
    if (!allowed) return;

    setSharing(true);
    try {
      const blob = await exportCanvasBlob();
      if (!blob) {
        onToast?.('Não foi possível preparar a imagem para compartilhar.');
        return;
      }
      const file = new File([blob], getFileName(), { type: 'image/png' });
      const titleText = effectiveProductForRender
        ? `${effectiveProductForRender.name} — ${storeName}`
        : storeName;
      const shareText =
        caption.trim() || `Peça em ${storeName} no Saborô! ${storeUrl}`;

      const canShareFiles =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] });

      if (canShareFiles) {
        try {
          await navigator.share({ title: titleText, text: shareText, files: [file] });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }

      if (caption.trim()) {
        await copyTextWithFallback(caption);
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = getFileName();
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast?.(
        caption.trim()
          ? 'Imagem baixada e legenda copiada para você postar!'
          : 'Imagem baixada para você compartilhar!'
      );
    } finally {
      setSharing(false);
    }
  };

  const handleGenerateCaption = async () => {
    const prod = effectiveProductForRender;
    if (!isInstitutional && !prod) return;

    setCaptionLoading(true);
    setCaptionError(null);
    try {
      const prices = prod ? getEffectiveProductPrices(prod) : { currentPrice: 0, originalPrice: null };
      const bodyJson = JSON.stringify({
        storeId,
        format,
        productName: prod?.name || `${storeName} (${selectedTemplate.name})`,
        productDescription: prod?.description || selectedTemplate.headlineDefault || '',
        category: prod?.category || selectedTemplate.category,
        price: prices.currentPrice > 0 ? prices.currentPrice : 1,
        originalPrice: prices.originalPrice,
        storeName,
        storeCity,
        couponCode: effectiveCoupon?.code || '',
        couponText: effectiveCoupon?.offText || '',
        storeUrl,
      });

      const resp = isDemoMode
        ? await fetch('/api/owner/divulgacao-caption', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Demo-Mode': 'true',
            },
            body: bodyJson,
          })
        : await authFetch('/api/owner/divulgacao-caption', {
            method: 'POST',
            body: bodyJson,
          });

      const payload = (await resp.json().catch(() => ({}))) as { caption?: string; error?: string };
      if (!resp.ok) {
        setCaptionError(payload?.error || 'Não foi possível gerar a legenda com IA agora.');
        return;
      }
      if (typeof payload?.caption === 'string' && payload.caption.trim()) {
        setCaption(payload.caption.trim());
        onToast?.('Legenda criada com IA!');
      } else {
        setCaptionError('A IA não retornou uma legenda. Tente novamente.');
      }
    } catch {
      setCaptionError('Falha de conexão ao gerar a legenda.');
    } finally {
      setCaptionLoading(false);
    }
  };

  const handleCopyCaption = async () => {
    if (!caption.trim()) {
      onToast?.('Gere ou escreva uma legenda antes de copiar.');
      return;
    }
    const ok = await copyTextWithFallback(caption);
    if (ok) {
      setCopiedCaption(true);
      onToast?.('Legenda copiada!');
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } else {
      onToast?.('Selecione e copie o texto manualmente.');
    }
  };

  const handleCreateCharge = async () => {
    if (isDemoMode) {
      setChargeError('O modo demo não gera cobranças PIX reais.');
      return;
    }
    setCreatingCharge(true);
    setChargeError(null);
    try {
      const resp = await authFetch('/api/owner/divulgacao/charges', {
        method: 'POST',
        body: JSON.stringify({
          storeId,
          packageId: selectedPackageId,
          cpfCnpj: cpfCnpjInput.trim(),
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        order?: DivulgacaoOrder;
        reused?: boolean;
        error?: string;
      };
      if (!resp.ok || !payload.order) {
        setChargeError(payload?.error || 'Não foi possível gerar o PIX agora.');
        return;
      }
      setActiveOrder(payload.order);
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === payload.order!.id);
        return exists ? prev : [payload.order!, ...prev];
      });
      onToast?.(
        payload.reused
          ? 'Reaproveitamos sua cobrança PIX em aberto para evitar duplicidade.'
          : 'PIX gerado! Escaneie ou copie o código para liberar seus créditos.'
      );
    } catch {
      setChargeError('Falha de conexão ao gerar o PIX.');
    } finally {
      setCreatingCharge(false);
    }
  };

  const handleCancelOrder = async (order: DivulgacaoOrder) => {
    setCancelingPayment(true);
    setChargeError(null);
    try {
      const resp = await authFetch(
        `/api/owner/divulgacao/charges/${encodeURIComponent(order.paymentId)}/cancel`,
        {
          method: 'POST',
          body: JSON.stringify({ storeId }),
        }
      );
      const payload = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        setChargeError(payload?.error || 'Não foi possível cancelar o PIX.');
        return;
      }
      setActiveOrder(null);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: 'canceled' } : o))
      );
      onToast?.('Cobrança cancelada.');
    } finally {
      setCancelingPayment(false);
    }
  };

  const handleCopyPix = async (payload: string) => {
    const ok = await copyTextWithFallback(payload);
    if (ok) {
      setCopiedPix(true);
      onToast?.('Código PIX copiado!');
      window.setTimeout(() => setCopiedPix(false), 2000);
    }
  };

  const canRenderFlyer = isInstitutional || Boolean(effectiveProductForRender);

  return (
    <section className="space-y-4">
      {/* Cabeçalho + Resumo de Créditos */}
      <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-[#1F1A17]">
            Divulgação da Loja
          </h2>
          <p className="text-xs text-[#5A5048] mt-0.5">
            Gere flyers profissionais com fotos reais, QR code da sua loja e legenda pronta para Instagram e WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {loadingState && !balance ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5A5048]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando saldo…
            </span>
          ) : balance ? (
            <>
              <div className="px-3 py-1.5 rounded-xl bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] tabular-nums">
                Grátis: <span className="text-[#C62F2B] font-extrabold">{balance.freeRemaining}/{balance.freeLimit}</span>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] tabular-nums">
                Extras: <span className="text-emerald-700 font-extrabold">{balance.paidCredits}</span>
              </div>
              {!isDemoMode && !balance.blocked && (
                <button
                  type="button"
                  onClick={() => {
                    setChargeError(null);
                    setShowPlansModal(true);
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#C62F2B] hover:bg-[#A82421] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Comprar flyers
                </button>
              )}
            </>
          ) : isDemoMode ? (
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              Modo demo (visualização)
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void loadOwnerState()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Recarregar
            </button>
          )}
        </div>
      </div>

      {/* Aviso de erro de carregamento */}
      {stateError && (
        <div className="rounded-2xl bg-[#FFF0F0] border border-[#F5C2C0] px-4 py-3 flex items-start gap-2.5 text-xs font-semibold text-[#9E1C1A]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">{stateError}</div>
          <button
            type="button"
            onClick={() => void loadOwnerState()}
            className="font-extrabold underline shrink-0 cursor-pointer"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {/* Aviso de bloqueio pelo Master */}
      {balance?.blocked && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3 text-rose-800">
          <Ban className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-extrabold">Divulgação temporariamente bloqueada</p>
            <p className="text-xs mt-0.5">
              O administrador da plataforma bloqueou a geração de novos flyers para esta loja. Fale com o suporte Saborô para liberar novamente.
            </p>
          </div>
        </div>
      )}

      {availableProducts.length === 0 && !isInstitutional ? (
        <div className="bg-white rounded-[24px] p-8 border border-[#E9DCC8] shadow-xs text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF0F0] text-[#C62F2B] flex items-center justify-center mx-auto">
            <ImageIcon className="w-6 h-6" />
          </div>
          <h3 className="text-base font-extrabold text-[#1F1A17]">
            Cadastre um produto ou escolha Arte institucional
          </h3>
          <p className="text-xs text-[#5A5048] max-w-sm mx-auto leading-relaxed">
            Para divulgar pratos específicos com foto e preço reais, cadastre itens no seu cardápio. Ou use o modelo institucional para divulgar a marca da loja.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-4 items-start">
          {/* Coluna de configuração */}
          <div className="space-y-4">
            {/* 1. Escolha do modelo */}
            <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#1F1A17]">
                  1. Modelo da arte
                </h3>
                <span className="text-[11px] font-bold text-[#5A5048]">
                  {templates.length} {templates.length === 1 ? 'opção' : 'opções'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {templates.map((tpl) => {
                  const active = tpl.id === selectedTemplate.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplateId(tpl.id)}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                        active
                          ? 'bg-[#FFF3F2] border-[#C62F2B] ring-1 ring-[#C62F2B]/30'
                          : 'bg-[#FDF6EC] border-[#E9DCC8] hover:bg-[#F5EBDC]'
                      }`}
                    >
                      <span
                        className="w-9 h-9 rounded-xl shrink-0 border border-black/10 shadow-xs"
                        style={{
                          background: `linear-gradient(135deg, ${tpl.primaryColor}, ${tpl.secondaryColor})`,
                        }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-[#1F1A17] truncate">
                          {tpl.name}
                        </p>
                        <p className="text-[11px] text-[#5A5048] line-clamp-2 mt-0.5 leading-snug">
                          {tpl.description || tpl.badgeLabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Formato e cupom */}
            <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-[#1F1A17]">
                2. Formato da arte
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {(['story', 'feed'] as FlyerFormat[]).map((fmt) => {
                  const active = format === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={`min-h-[54px] px-3 py-2.5 rounded-2xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-[#C62F2B] border-[#C62F2B] text-white shadow-xs'
                          : 'bg-[#FDF6EC] border-[#E9DCC8] text-[#1F1A17] hover:bg-[#F5EBDC]'
                      }`}
                    >
                      <p className="text-xs font-extrabold leading-tight">
                        {fmt === 'story' ? 'Story / Status' : 'Feed'}
                      </p>
                      <p
                        className={`text-[11px] font-semibold mt-0.5 tabular-nums ${
                          active ? 'text-white/85' : 'text-[#5A5048]'
                        }`}
                      >
                        {fmt === 'story' ? '1080 × 1920 px' : '1080 × 1350 px'}
                      </p>
                    </button>
                  );
                })}
              </div>

              {activeCoupon && (
                <label className="flex items-center justify-between gap-3 pt-2 border-t border-[#F0E6D8] cursor-pointer">
                  <div className="flex items-center gap-2 min-w-0">
                    <Tag className="w-4 h-4 text-[#C62F2B] shrink-0" />
                    <span className="text-xs font-bold text-[#1F1A17] truncate">
                      Mostrar cupom{' '}
                      <span className="text-[#C62F2B] font-extrabold">
                        {activeCoupon.code.toUpperCase()}
                      </span>
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={includeCoupon}
                    onChange={(e) => setIncludeCoupon(e.target.checked)}
                    className="w-4 h-4 accent-[#C62F2B] cursor-pointer shrink-0"
                  />
                </label>
              )}

              {/* Seletor de paleta do flyer (automática pela categoria ou manual) */}
              <div className="pt-3 border-t border-[#F0E6D8] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1F1A17]">
                    <Palette className="w-4 h-4 text-[#C62F2B]" />
                    Paleta de cores do flyer
                  </span>
                  <span className="text-[11px] font-bold text-[#5A5048]">
                    {paletteSelection === 'auto'
                      ? activePaletteInfo.detected
                        ? `Automática: ${activePaletteInfo.detected.label}`
                        : 'Automática: padrão do modelo'
                      : paletteSelection === 'template'
                        ? 'Padrão do modelo'
                        : `Manual: ${activePaletteInfo.palette?.label || ''}`}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaletteSelection('auto')}
                    className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-extrabold transition cursor-pointer ${
                      paletteSelection === 'auto'
                        ? 'bg-[#1F1A17] border-[#1F1A17] text-white'
                        : 'bg-[#FDF6EC] border-[#E9DCC8] text-[#1F1A17] hover:bg-[#F5EBDC]'
                    }`}
                  >
                    Automática
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaletteSelection('template')}
                    className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-extrabold transition cursor-pointer inline-flex items-center gap-1.5 ${
                      paletteSelection === 'template'
                        ? 'bg-[#1F1A17] border-[#1F1A17] text-white'
                        : 'bg-[#FDF6EC] border-[#E9DCC8] text-[#1F1A17] hover:bg-[#F5EBDC]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${selectedTemplate.primaryColor} 50%, ${selectedTemplate.accentColor} 50%)`,
                      }}
                    />
                    Do modelo
                  </button>
                  {FLYER_CATEGORY_PALETTES.map((pal) => {
                    const isSelected = paletteSelection === pal.id;
                    const isAutoMatched = paletteSelection === 'auto' && activePaletteInfo.detected?.id === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => setPaletteSelection(pal.id)}
                        title={`${pal.label} (${pal.shortDesc})`}
                        className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-extrabold transition cursor-pointer inline-flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-[#1F1A17] border-[#1F1A17] text-white shadow-xs'
                            : isAutoMatched
                              ? 'bg-[#FFF3F2] border-[#C62F2B] text-[#1F1A17] ring-1 ring-[#C62F2B]/30'
                              : 'bg-white border-[#E9DCC8] text-[#1F1A17] hover:bg-[#FDF6EC]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${pal.primaryColor} 55%, ${pal.accentColor} 55%)`,
                          }}
                        />
                        <span>{pal.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 3. Escolha do produto */}
            <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#1F1A17]">
                  3. {isInstitutional ? 'Produto em destaque (opcional)' : 'Escolha um produto do cardápio'}
                </h3>
                <span className="text-[11px] font-bold text-[#5A5048] tabular-nums">
                  {availableProducts.length} {availableProducts.length === 1 ? 'item' : 'itens'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[270px] overflow-y-auto pr-0.5">
                {isInstitutional && (
                  <button
                    type="button"
                    onClick={() => setSelectedProductId('')}
                    className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                      !selectedProductId
                        ? 'bg-[#FFF3F2] border-[#C62F2B] ring-1 ring-[#C62F2B]/30'
                        : 'bg-white border-[#E9DCC8] hover:bg-[#FDF6EC]'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#C62F2B] text-white shrink-0 flex items-center justify-center font-black text-base">
                      {(storeName[0] || 'S').toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-[#1F1A17] truncate">
                        Somente a marca da loja
                      </p>
                      <p className="text-[11px] font-semibold text-[#5A5048]">
                        Sem produto específico
                      </p>
                    </div>
                  </button>
                )}

                {availableProducts.map((item) => {
                  const selected = effectiveProductForRender?.id === item.id;
                  const { currentPrice, originalPrice } = getEffectiveProductPrices(item);
                  const primarySrc = resolveMenuItemImage(item, storeCategory || item.category);
                  const fallbackSrc = getMenuItemFallbackImage(item, storeCategory || item.category);
                  const activeSrc =
                    primarySrc && !brokenImageSrcs[primarySrc]
                      ? primarySrc
                      : fallbackSrc && !brokenImageSrcs[fallbackSrc]
                        ? fallbackSrc
                        : '';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedProductId(item.id);
                        setCaptionError(null);
                      }}
                      className={`flex items-center gap-2.5 p-2 rounded-2xl border text-left transition cursor-pointer ${
                        selected
                          ? 'bg-[#FFF3F2] border-[#C62F2B] ring-1 ring-[#C62F2B]/30'
                          : 'bg-white border-[#E9DCC8] hover:bg-[#FDF6EC]'
                      }`}
                    >
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#FDF6EC] shrink-0 flex items-center justify-center border border-[#E9DCC8]">
                        {activeSrc ? (
                          <img
                            src={activeSrc}
                            alt={item.name}
                            onError={() => {
                              setBrokenImageSrcs((prev) =>
                                prev[activeSrc] ? prev : { ...prev, [activeSrc]: true }
                              );
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-[#9B8B80]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-[#1F1A17] truncate">
                          {item.name}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 tabular-nums">
                          <span className="text-xs font-black text-[#C62F2B]">
                            {formatBRL(currentPrice)}
                          </span>
                          {originalPrice !== null && (
                            <span className="text-[10px] font-semibold text-[#8C7B75] line-through">
                              {formatBRL(originalPrice)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Legenda com IA */}
            <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#1F1A17]">
                  4. Legenda para Instagram e WhatsApp
                </h3>
                <button
                  type="button"
                  onClick={() => void handleGenerateCaption()}
                  disabled={captionLoading || !canRenderFlyer}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#C62F2B] hover:bg-[#A82421] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  {captionLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Gerando…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      {caption ? 'Gerar nova legenda' : 'Gerar legenda com IA'}
                    </>
                  )}
                </button>
              </div>

              {captionError && (
                <div className="rounded-xl bg-[#FFF0F0] border border-[#F5C2C0] px-3 py-2 text-xs font-semibold text-[#9E1C1A]">
                  {captionError}
                </div>
              )}

              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={4}
                placeholder="Clique em “Gerar legenda com IA” para criar uma legenda pronta com preço, cupom e link da sua loja."
                className="w-full rounded-2xl border border-[#E9DCC8] bg-[#FDF6EC] px-3.5 py-2.5 text-xs sm:text-[13px] text-[#1F1A17] placeholder:text-[#8C7B75] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#C62F2B]/35 focus:border-[#C62F2B]"
              />

              <button
                type="button"
                onClick={() => void handleCopyCaption()}
                disabled={!caption.trim()}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F3E6D3] disabled:opacity-50 text-[#1F1A17] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {copiedCaption ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" />
                    Legenda copiada
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copiar legenda
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Coluna de prévia + botões de download/compartilhamento */}
          <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#1F1A17]">
                  Prévia do flyer
                </h3>
                <p className="text-[11px] font-semibold text-[#5A5048]">
                  {selectedTemplate.name} • {FLYER_DIMENSIONS[format].label}
                </p>
              </div>
              {rendering && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#C62F2B]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Atualizando…
                </span>
              )}
            </div>

            <div className="relative mx-auto w-full max-w-[340px] rounded-2xl overflow-hidden bg-[#9E151B] shadow-md">
              <canvas
                ref={canvasRef}
                className={`block w-full h-auto ${
                  format === 'story' ? 'aspect-[9/16]' : 'aspect-[4/5]'
                }`}
                aria-label={`Prévia do flyer ${FLYER_DIMENSIONS[format].label}`}
              />
              {renderError && (
                <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-4 text-center">
                  <p className="text-xs font-bold text-white">{renderError}</p>
                </div>
              )}
            </div>

            {!isDemoMode && (
              <p className="text-[11px] text-center font-semibold text-[#5A5048]">
                {isCurrentUnlocked
                  ? '✓ Esta arte já está liberada — baixe ou compartilhe à vontade.'
                  : balance && balance.totalAvailable > 0
                    ? 'Ao baixar ou compartilhar esta arte, 1 crédito será debitado da sua cota.'
                    : balance?.blocked
                      ? 'Loja bloqueada para novas gerações.'
                      : 'Sem créditos disponíveis no momento. Adquira um pacote para baixar.'}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={rendering || downloading || consuming || !canRenderFlyer || Boolean(balance?.blocked)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#C62F2B] hover:bg-[#A82421] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {downloading || consuming ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Baixar imagem
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                disabled={rendering || sharing || consuming || !canRenderFlyer || Boolean(balance?.blocked)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1F1A17] hover:bg-[#332A25] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {sharing || consuming ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                Compartilhar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Histórico próprio da loja */}
      {!isDemoMode && (generations.length > 0 || orders.length > 0) && (
        <div className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#C62F2B]" />
              <h3 className="text-sm font-extrabold text-[#1F1A17]">Histórico da sua loja</h3>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setHistoryTab('generations')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                  historyTab === 'generations'
                    ? 'bg-[#C62F2B] text-white'
                    : 'bg-[#FDF6EC] text-[#5A5048] border border-[#E9DCC8]'
                }`}
              >
                Artes ({generations.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('orders')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                  historyTab === 'orders'
                    ? 'bg-[#C62F2B] text-white'
                    : 'bg-[#FDF6EC] text-[#5A5048] border border-[#E9DCC8]'
                }`}
              >
                Compras ({orders.length})
              </button>
            </div>
          </div>

          {historyTab === 'generations' ? (
            generations.length === 0 ? (
              <p className="text-xs text-[#5A5048] py-3">Nenhuma arte gerada ainda.</p>
            ) : (
              <div className="divide-y divide-[#F0E6D8]">
                {generations.slice(0, 12).map((gen) => (
                  <div key={gen.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#1F1A17] truncate">
                        {gen.productName}
                      </p>
                      <p className="text-[11px] text-[#5A5048]">
                        {gen.templateName} • {gen.format === 'story' ? 'Story' : 'Feed'} • {formatDatePt(gen.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold shrink-0 ${
                        gen.creditSource === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-[#FDF6EC] text-[#5A5048] border-[#E9DCC8]'
                      }`}
                    >
                      {gen.creditSource === 'paid' ? 'Pago' : 'Grátis'}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : orders.length === 0 ? (
            <p className="text-xs text-[#5A5048] py-3">Nenhuma compra registrada ainda.</p>
          ) : (
            <div className="divide-y divide-[#F0E6D8]">
              {orders.slice(0, 12).map((ord) => {
                const st = orderStatusLabel(ord.status);
                return (
                  <div key={ord.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#1F1A17]">
                        {ord.packageName} (+{ord.credits} {ord.credits === 1 ? 'crédito' : 'créditos'})
                      </p>
                      <p className="text-[11px] text-[#5A5048] tabular-nums">
                        {ord.amount > 0 ? formatBRL(ord.amount) : 'Sem custo'} • {formatDatePt(ord.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {ord.status === 'pending' && ord.pixPayload && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveOrder(ord);
                            setChargeError(null);
                            setShowPlansModal(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#C62F2B] text-white text-[10px] font-extrabold cursor-pointer"
                        >
                          Ver PIX
                        </button>
                      )}
                      <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal de Pacotes e Pagamento PIX Asaas */}
      {showPlansModal && (
        <div
          onClick={() => {
            if (!creatingCharge) setShowPlansModal(false);
          }}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white rounded-3xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-[#1F1A17]">
                  {activeOrder ? 'Pague via PIX para liberar' : 'Escolha um pacote de flyers'}
                </h3>
                <p className="text-xs text-[#5A5048] mt-0.5">
                  {activeOrder
                    ? `${activeOrder.packageName} — ${formatBRL(activeOrder.amount)}`
                    : `Cota gratuita mensal: ${config?.freeFlyersPerMonth ?? 2} artes grátis por mês.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlansModal(false)}
                className="w-8 h-8 rounded-full bg-[#FDF6EC] text-[#1F1A17] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {chargeError && (
              <div className="rounded-xl bg-[#FFF0F0] border border-[#F5C2C0] px-3 py-2.5 text-xs font-semibold text-[#9E1C1A]">
                {chargeError}
              </div>
            )}

            {activeOrder ? (
              <div className="space-y-3.5 text-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-extrabold">
                  <QrCode className="w-3.5 h-3.5" />
                  Aguardando confirmação do PIX
                </div>

                {activeOrder.pixQrEncodedImage && (
                  <div className="mx-auto w-48 h-48 p-2 rounded-2xl border border-[#E9DCC8] bg-white">
                    <img
                      src={
                        activeOrder.pixQrEncodedImage.startsWith('data:')
                          ? activeOrder.pixQrEncodedImage
                          : `data:image/png;base64,${activeOrder.pixQrEncodedImage}`
                      }
                      alt="QR Code PIX"
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}

                {activeOrder.pixPayload && (
                  <div className="space-y-2 text-left">
                    <label className="text-[11px] font-bold text-[#5A5048]">
                      PIX Copia e Cola
                    </label>
                    <textarea
                      readOnly
                      value={activeOrder.pixPayload}
                      rows={3}
                      className="w-full rounded-xl border border-[#E9DCC8] bg-[#FDF6EC] px-3 py-2 text-[11px] font-mono text-[#1F1A17]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyPix(activeOrder.pixPayload!)}
                      className="w-full min-h-[42px] rounded-xl bg-[#1F1A17] hover:bg-[#332A25] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {copiedPix ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copiedPix ? 'Código PIX copiado' : 'Copiar código PIX'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void checkOrderStatus(activeOrder.paymentId)}
                    disabled={checkingPayment}
                    className="min-h-[42px] rounded-xl bg-[#C62F2B] hover:bg-[#A82421] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {checkingPayment ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Já paguei
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCancelOrder(activeOrder)}
                    disabled={cancelingPayment}
                    className="min-h-[42px] rounded-xl bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F3E6D3] disabled:opacity-60 text-[#1F1A17] text-xs font-extrabold cursor-pointer"
                  >
                    {cancelingPayment ? 'Cancelando…' : 'Cancelar PIX'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-2">
                  {activePackages.map((pkg) => {
                    const selected = pkg.id === selectedPackageId;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPackageId(pkg.id)}
                        className={`w-full p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                          selected
                            ? 'bg-[#FFF3F2] border-[#C62F2B] ring-1 ring-[#C62F2B]/30'
                            : 'bg-[#FDF6EC] border-[#E9DCC8] hover:bg-[#F5EBDC]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-black text-[#1F1A17]">{pkg.name}</p>
                            {pkg.badge && (
                              <span className="px-2 py-0.5 rounded-full bg-[#FFC64A] text-[#1F1A17] text-[10px] font-extrabold">
                                {pkg.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#5A5048] mt-0.5">
                            {pkg.description || `${pkg.credits} ${pkg.credits === 1 ? 'flyer' : 'flyers'}`}
                          </p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-base font-black text-[#C62F2B]">
                            {formatBRL(pkg.price)}
                          </p>
                          <p className="text-[10px] font-bold text-[#5A5048]">
                            {formatBRL(pkg.price / pkg.credits)} / arte
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#5A5048] mb-1">
                    CPF ou CNPJ (necessário apenas no 1º PIX)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cpfCnpjInput}
                    onChange={(e) => setCpfCnpjInput(e.target.value)}
                    placeholder="Ex: 000.000.000-00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9DCC8] bg-[#FDF6EC] text-sm font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => void handleCreateCharge()}
                  disabled={creatingCharge || activePackages.length === 0}
                  className="w-full min-h-[46px] rounded-2xl bg-[#C62F2B] hover:bg-[#A82421] disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {creatingCharge ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Gerando PIX…
                    </>
                  ) : (
                    <>
                      <QrCode className="w-4 h-4" />
                      Gerar PIX agora
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
