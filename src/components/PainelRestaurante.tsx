import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ArrowLeft, Camera, Check, LogOut, ShieldAlert, Store } from 'lucide-react';
import {
  OwnerCouponsSection,
  OwnerMenuSection,
  OwnerSaveStoreCouponInput,
} from './OwnerMenuAndCoupons';
import { OwnerStoreIdentityEditor, uploadStoreLogoPhoto } from './OwnerStoreIdentityEditor';
import { OwnerStoryInput } from './OwnerStoriesAndBoost';
import { OwnerTurbinarSection } from './OwnerTurbinarSection';
import { StoreAvatarBadge } from './StoreAvatarBadge';
import { SaboroBrandLogo } from './SaboroBrandLogo';
import {
  DEFAULT_BOOST_PACKAGES,
  DEFAULT_MASTER_PIX_KEY,
  DEFAULT_PROMO_BOOST_CONFIG,
  DEFAULT_TURBINAR_MASTER_PRICING,
  formatBRL,
  getStoreAvatarTheme,
} from '../data/saboroData';
import {
  db,
  FirestoreOrderDoc,
  handleFirestoreError,
  OperationType,
  PartnerStoreDoc,
  saveOwnStoreCouponFirestore,
  setStoreStatusFirestore,
  StoreStatusDoc,
  subscribeOwnStoreCoupons,
  subscribeStoreTurbinarAds,
} from '../firebase';
import {
  AdminOrderLifecycleStatus,
  BoostPackageConfig,
  BoostRequest,
  BoostSpaceId,
  BranchOrder,
  CategoryKey,
  Coupon,
  MenuItem,
  OrderStatus,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  TurbinarAdDoc,
  TurbinarMasterPricing,
} from '../types/saboro';
import { AdminOrderCard } from './AdminOrderCard';

export interface PainelRestauranteProps {
  user: User;
  onLogout: () => Promise<void> | void;
  ownStore?: Restaurant | null;
  onUpdateOwnStore?: (patch: Partial<Restaurant>) => void;
  ownCoupons?: Coupon[];
  onSaveOwnCoupon?: (store: Restaurant, input: OwnerSaveStoreCouponInput) => void;
  onAddOwnCoupon?: (
    store: Restaurant,
    code: string,
    offText: string,
    details?: {
      type?: 'percent' | 'fixed';
      value?: number;
      minOrder?: number;
      conditionLabel?: string;
      description?: string;
      active?: boolean;
    }
  ) => void;
  onUpdateOwnCoupon?: (couponId: string, patch: Partial<Coupon>) => void;
  onDeleteOwnCoupon?: (couponId: string) => void;
  onToggleOwnCouponActive?: (couponId: string) => void;
  promoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onDeletePromoCard?: (cardId: string) => void;
  boostPackages?: BoostPackageConfig[];
  boostRequests?: BoostRequest[];
  turbinarMasterPricing?: TurbinarMasterPricing;
  masterPixKey?: string;
  masterWhatsapp?: string;
  onRequestStoreBoost?: (storeId: string, spaceId: BoostSpaceId, fallbackStore?: Restaurant) => void;
  storeAdsEnabled?: boolean;
  stories?: PromoStory[];
  onPublishStoreStory?: (store: Restaurant, input: OwnerStoryInput) => void;
  onDeleteStory?: (storyId: string) => void;
  onSyncCustomerOrderStatus?: (orderId: string, status: OrderStatus) => void;
  onExitToClient?: () => void;
  onToast?: (msg: string) => void;
}

type StoreSubTab = 'orders' | 'menu' | 'coupons' | 'turbinar';

function formatWhatsappDisplay(raw: string): string {
  const nums = raw.replace(/\D/g, '');
  const local = nums.startsWith('55') && nums.length > 11 ? nums.slice(2) : nums;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return raw || '(99) 99999-9999';
}

export const PainelRestaurante: React.FC<PainelRestauranteProps> = ({
  user,
  onLogout,
  ownStore = null,
  onUpdateOwnStore,
  ownCoupons,
  onSaveOwnCoupon,
  onAddOwnCoupon,
  onUpdateOwnCoupon,
  onDeleteOwnCoupon: _onDeleteOwnCoupon,
  onToggleOwnCouponActive: _onToggleOwnCouponActive,
  promoCards = [],
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  onSavePromoCard,
  onDeletePromoCard: _onDeletePromoCard,
  boostPackages = DEFAULT_BOOST_PACKAGES,
  boostRequests = [],
  turbinarMasterPricing = DEFAULT_TURBINAR_MASTER_PRICING,
  masterPixKey = DEFAULT_MASTER_PIX_KEY,
  masterWhatsapp: _masterWhatsapp,
  onRequestStoreBoost: _onRequestStoreBoost,
  storeAdsEnabled: _storeAdsEnabled = true,
  stories = [],
  onPublishStoreStory: _onPublishStoreStory,
  onDeleteStory: _onDeleteStory,
  onSyncCustomerOrderStatus,
  onExitToClient,
  onToast,
}) => {
  const [storeSubTab, setStoreSubTab] = useState<StoreSubTab>('orders');
  const [remoteStore, setRemoteStore] = useState<PartnerStoreDoc | null>(null);
  const [storeStatusDoc, setStoreStatusDoc] = useState<StoreStatusDoc | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [remoteOrders, setRemoteOrders] = useState<FirestoreOrderDoc[]>([]);
  const [firestoreCoupons, setFirestoreCoupons] = useState<Coupon[] | null>(null);
  const [localOrderStatusMap, setLocalOrderStatusMap] = useState<
    Record<string, AdminOrderLifecycleStatus>
  >({});
  const [localMenu, setLocalMenu] = useState<MenuItem[]>([]);
  const [localCoupons, setLocalCoupons] = useState<Coupon[]>([]);
  const [turbinarAds, setTurbinarAds] = useState<TurbinarAdDoc[]>([]);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  // Setup rápido se usuário autenticou sem documento de loja ainda
  const [setupNome, setSetupNome] = useState('');
  const [setupWhatsapp, setSetupWhatsapp] = useState('');
  const [savingSetup, setSavingSetup] = useState(false);

  const [togglingOpen, setTogglingOpen] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const localLogoStorageKey = `saboro_store_logo_${user.uid}`;
  const [localLogoUrl, setLocalLogoUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(`saboro_store_logo_${user.uid}`) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      setLocalLogoUrl(localStorage.getItem(localLogoStorageKey) || '');
    } catch {
      setLocalLogoUrl('');
    }
  }, [localLogoStorageKey]);

  const notify = (msg: string) => {
    if (onToast) {
      onToast(msg);
      return;
    }
    setLocalNotice(msg);
    window.setTimeout(() => setLocalNotice(null), 2600);
  };

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.documentElement.style.backgroundColor = '#FDF6EC';
    document.body.style.backgroundColor = '#FDF6EC';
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

  // Escuta documento exclusivo da própria loja: stores/{user.uid}
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'stores', user.uid),
      (snap) => {
        if (snap.exists()) {
          setRemoteStore(snap.data() as PartnerStoreDoc);
        } else {
          setRemoteStore(null);
        }
        setLoadingStore(false);
      },
      () => {
        setRemoteStore(null);
        setLoadingStore(false);
      }
    );
    return () => unsub();
  }, [user.uid]);

  // Escuta status público (inclui bloqueada e adsTabEnabled definidos pelo Master)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'store_status', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<StoreStatusDoc>;
          setStoreStatusDoc({
            lojaId: data.lojaId || user.uid,
            aberta: data.aberta !== false,
            bloqueada: data.bloqueada === true,
            ...(typeof data.adsTabEnabled === 'boolean'
              ? { adsTabEnabled: data.adsTabEnabled }
              : {}),
          });
        } else {
          setStoreStatusDoc(null);
        }
      },
      () => {
        setStoreStatusDoc(null);
      }
    );
    return () => unsub();
  }, [user.uid]);

  // Escuta pedidos ao vivo exclusivamente desta loja: orders where restaurantId == user.uid
  useEffect(() => {
    const q = query(
      collection(db, 'orders'),
      where('restaurantId', '==', user.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => d.data() as FirestoreOrderDoc);
        setRemoteOrders(docs);
      },
      () => {
        setRemoteOrders([]);
      }
    );
    return () => unsub();
  }, [user.uid]);

  // Escuta cupom próprio da loja no Firestore
  useEffect(() => {
    const unsub = subscribeOwnStoreCoupons(user.uid, (docs) => {
      setFirestoreCoupons(docs);
    });
    return () => unsub();
  }, [user.uid]);

  // Escuta anúncios pagos via PIX Asaas da loja em tempo real
  useEffect(() => {
    const unsub = subscribeStoreTurbinarAds(user.uid, (ads) => {
      setTurbinarAds(ads);
    });
    return () => unsub();
  }, [user.uid]);

  const remoteStoreExtended = remoteStore as (PartnerStoreDoc & { cidade?: string }) | null;

  const isBlocked = Boolean(
    remoteStore?.bloqueada || storeStatusDoc?.bloqueada || ownStore?.bloqueada
  );

  const storeName =
    remoteStore?.nome || ownStore?.name || user.displayName || 'Minha Loja';
  const storeIsOpen = isBlocked
    ? false
    : remoteStore !== null
      ? remoteStore.aberta
      : ownStore
        ? ownStore.isOpen
        : true;
  const storeWhatsapp = formatWhatsappDisplay(
    remoteStore?.whatsapp || ownStore?.whatsappDisplay || ''
  );
  const storeCity =
    remoteStoreExtended?.cidade ||
    (remoteStore ? 'Redenção - PA' : ownStore?.city) ||
    'Redenção - PA';

  const mergedOrders = useMemo<BranchOrder[]>(() => {
    const map = new Map<string, BranchOrder>();

    ownStore?.liveOrders.forEach((o) => {
      const key = o.id.replace(/^#/, '').toLowerCase();
      map.set(key, {
        ...o,
        status: localOrderStatusMap[key] || o.status,
      });
    });

    remoteOrders.forEach((ro) => {
      const key = ro.id.replace(/^#/, '').toLowerCase();
      map.set(key, {
        id: `#${ro.codigo.replace(/^#/, '')}`,
        customer: ro.clienteNome,
        phone: ro.clienteTelefone,
        address: ro.endereco,
        items: ro.resumoItens,
        total: ro.total,
        payment: ro.formaPagamento,
        status: localOrderStatusMap[key] || ro.status,
        horario: ro.horario,
        restaurantId: ro.restaurantId,
        lojaNome: ro.lojaNome,
      });
    });

    return Array.from(map.values());
  }, [ownStore, remoteOrders, localOrderStatusMap]);

  const MAX_STORE_COUPONS = 1;

  const menuItems = ownStore?.menu || localMenu;
  const storeCoupons = useMemo(() => {
    const source =
      firestoreCoupons && firestoreCoupons.length > 0
        ? firestoreCoupons
        : ownCoupons && ownCoupons.length > 0
          ? ownCoupons
          : localCoupons;
    return source
      .filter((c) => c.restaurantId === user.uid && c.isPopup !== true)
      .slice(0, MAX_STORE_COUPONS);
  }, [firestoreCoupons, ownCoupons, localCoupons, user.uid]);

  const storePromoCards = useMemo(
    () => promoCards.filter((card) => card.storeId === user.uid),
    [promoCards, user.uid]
  );
  const storeStories = useMemo(
    () => stories.filter((st) => st.storeId === user.uid),
    [stories, user.uid]
  );

  const totalRevenue = useMemo(() => {
    const ordersSum = mergedOrders.reduce(
      (sum, o) => (o.status === 'recusado' ? sum : sum + (Number(o.total) || 0)),
      0
    );
    return Math.max(ownStore?.revenue || 0, ordersSum);
  }, [mergedOrders, ownStore]);

  const currentRestaurantObj = useMemo<Restaurant>(() => {
    const resolvedCpfCnpj = remoteStore?.cpfCnpj || ownStore?.cpfCnpj;
    const resolvedAsaasCustomerId = remoteStore?.asaasCustomerId || ownStore?.asaasCustomerId;
    if (ownStore) {
      const resolvedLogo = ownStore.logoUrl || localLogoUrl || undefined;
      return {
        ...ownStore,
        ...(resolvedLogo ? { logoUrl: resolvedLogo } : {}),
        ...(resolvedCpfCnpj ? { cpfCnpj: resolvedCpfCnpj } : {}),
        ...(resolvedAsaasCustomerId ? { asaasCustomerId: resolvedAsaasCustomerId } : {}),
        isOpen: storeIsOpen,
        bloqueada: isBlocked,
        liveOrders: mergedOrders,
      };
    }
    const parts = storeName.trim().split(/\s+/);
    const cleanDigits = (remoteStore?.whatsapp || '').replace(/\D/g, '');
    const waDigits = cleanDigits.startsWith('55') ? cleanDigits : `55${cleanDigits}`;
    const cat = remoteStore?.categoria || 'Restaurantes';
    const resolvedLogo = remoteStore?.logoUrl || localLogoUrl || undefined;
    return {
      id: user.uid,
      name: storeName,
      displayPart1: parts[0] || storeName,
      displayPart2: parts.slice(1).join(' ') || 'Parceiro',
      subtitle: 'Parceiro Saborô',
      city: storeCity,
      category: cat,
      icon: remoteStore?.icone || getStoreAvatarTheme({ name: storeName, category: cat }).icon,
      ...(resolvedLogo ? { logoUrl: resolvedLogo } : {}),
      ...(resolvedCpfCnpj ? { cpfCnpj: resolvedCpfCnpj } : {}),
      ...(resolvedAsaasCustomerId ? { asaasCustomerId: resolvedAsaasCustomerId } : {}),
      rating: 5.0,
      deliveryFee: 0,
      eta: '25-35 min',
      promoBadge: 'Parceiro',
      cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
      ownerName: user.email?.split('@')[0] || 'Parceiro',
      whatsappNumber: waDigits,
      whatsappDisplay: storeWhatsapp,
      isOpen: storeIsOpen,
      bloqueada: isBlocked,
      revenue: totalRevenue,
      menu: menuItems,
      liveOrders: mergedOrders,
    };
  }, [
    ownStore,
    localLogoUrl,
    storeName,
    storeCity,
    remoteStore,
    user.uid,
    user.email,
    storeWhatsapp,
    storeIsOpen,
    isBlocked,
    totalRevenue,
    menuItems,
    mergedOrders,
  ]);

  const ensureNotBlocked = () => {
    if (isBlocked) {
      notify('Sua loja está bloqueada pelo Admin Master. Alterações estão suspensas.');
      return false;
    }
    return true;
  };

  const handleToggleStoreOpen = async () => {
    if (togglingOpen || !ensureNotBlocked()) return;
    const nextOpen = !storeIsOpen;
    setTogglingOpen(true);

    onUpdateOwnStore?.({ isOpen: nextOpen });

    try {
      if (remoteStore) {
        await updateDoc(doc(db, 'stores', user.uid), {
          aberta: nextOpen,
          updatedAt: serverTimestamp(),
        });
      }
      await setStoreStatusFirestore(user.uid, { aberta: nextOpen }, storeIsOpen, false).catch(
        () => false
      );
      notify(
        nextOpen
          ? `${storeName} aberta no App Cliente!`
          : `${storeName} pausada no App Cliente.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stores/${user.uid}`);
    } finally {
      setTogglingOpen(false);
    }
  };

  const handleCreateQuickStore = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNome = setupNome.trim().slice(0, 120);
    const cleanWhatsapp = setupWhatsapp.replace(/\D/g, '').slice(0, 30);
    if (!cleanNome || cleanWhatsapp.length < 8) {
      notify('Informe o nome da loja e um WhatsApp válido com DDD.');
      return;
    }

    setSavingSetup(true);
    const payload: PartnerStoreDoc = {
      ownerId: user.uid,
      nome: cleanNome,
      whatsapp: cleanWhatsapp,
      email: (user.email || `${user.uid}@saboro.pro`).trim().toLowerCase().slice(0, 160),
      aberta: true,
      bloqueada: false,
      cidade: 'Redenção - PA',
    };

    try {
      await setDoc(doc(db, 'stores', user.uid), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      await setStoreStatusFirestore(user.uid, { aberta: true }, true, false).catch(() => false);
      notify(`Loja ${cleanNome} configurada com sucesso!`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stores/${user.uid}`);
    } finally {
      setSavingSetup(false);
    }
  };

  const handleOrderStatusChange = (
    orderId: string,
    novoStatus: AdminOrderLifecycleStatus
  ) => {
    if (!ensureNotBlocked()) return;
    const normalizedId = orderId.replace(/^#/, '');
    const key = normalizedId.toLowerCase();
    const customerStatusMap: Record<AdminOrderLifecycleStatus, OrderStatus> = {
      aguardando_pix: 'recebido',
      pix_recebido: 'preparo',
      em_rota: 'entrega',
      concluido: 'entregue',
      recusado: 'recusado',
    };

    setLocalOrderStatusMap((prev) => ({
      ...prev,
      [key]: novoStatus,
    }));

    if (onSyncCustomerOrderStatus) {
      onSyncCustomerOrderStatus(normalizedId, customerStatusMap[novoStatus]);
    }

    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({
        liveOrders: ownStore.liveOrders.map((ord) =>
          ord.id === orderId || ord.id.replace(/^#/, '') === normalizedId
            ? { ...ord, status: novoStatus }
            : ord
        ),
      });
    }
  };

  const handleAddMenuItem = (newItem: MenuItem) => {
    if (!ensureNotBlocked()) return;
    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({ menu: [newItem, ...ownStore.menu] });
    } else {
      setLocalMenu((prev) => [newItem, ...prev]);
    }
    notify('Produto adicionado');
  };

  const handleAddMenuItems = (newItems: MenuItem[]) => {
    if (!ensureNotBlocked() || newItems.length === 0) return;
    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({ menu: [...newItems, ...ownStore.menu] });
    } else {
      setLocalMenu((prev) => [...newItems, ...prev]);
    }
    notify(
      newItems.length === 1
        ? '1 item adicionado ao cardápio'
        : `${newItems.length} itens adicionados ao cardápio`
    );
  };

  const handleUpdateMenuItem = (itemId: string, patch: Partial<MenuItem>) => {
    if (!ensureNotBlocked()) return;
    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({
        menu: ownStore.menu.map((it) =>
          it.id === itemId ? { ...it, ...patch } : it
        ),
      });
    } else {
      setLocalMenu((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
      );
    }
    notify('Produto atualizado no cardápio!');
  };

  const handleDeleteMenuItem = (itemId: string) => {
    if (!ensureNotBlocked()) return;
    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({
        menu: ownStore.menu.filter((it) => it.id !== itemId),
      });
    } else {
      setLocalMenu((prev) => prev.filter((it) => it.id !== itemId));
    }
    notify('Produto excluído do cardápio.');
  };

  const handleToggleItemAvailability = (itemId: string) => {
    if (!ensureNotBlocked()) return;
    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({
        menu: ownStore.menu.map((it) =>
          it.id === itemId ? { ...it, available: it.available === false } : it
        ),
      });
    } else {
      setLocalMenu((prev) =>
        prev.map((it) =>
          it.id === itemId ? { ...it, available: it.available === false } : it
        )
      );
    }
  };

  const handleSaveStoreCoupon = async (input: OwnerSaveStoreCouponInput) => {
    if (!ensureNotBlocked()) return;

    const percent = Math.max(1, Math.min(95, Math.round(input.percent)));
    const code = input.code.trim().toUpperCase();
    const active = Boolean(input.active);
    const deterministicId = `store-${user.uid}`;
    const discountLabel = `${percent}%`;
    const conditionLabel = `exclusivo ${storeName}`;
    const description = `Cupom exclusivo ${code} válido apenas em ${storeName}.`;

    const savedCoupon: Coupon = {
      id: deterministicId,
      code,
      restaurantId: user.uid,
      storeTitle: storeName,
      storeSub: 'Exclusivo nesta loja',
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel,
      description,
      type: 'percent',
      value: percent,
      minOrder: 0,
      leftBg: '#C62F2B',
      accentText: 'text-[#C62F2B]',
      emoji: '%',
      active,
      isPopup: false,
    };

    try {
      await saveOwnStoreCouponFirestore(user.uid, savedCoupon);
    } catch {
      if (remoteStore) {
        notify('Não foi possível salvar o cupom na nuvem. Verifique o status da sua loja.');
        return;
      }
    }

    setLocalCoupons([savedCoupon]);

    if (onSaveOwnCoupon) {
      onSaveOwnCoupon(currentRestaurantObj, { percent, code, active });
      return;
    }

    if (storeCoupons.length > 0 && onUpdateOwnCoupon) {
      onUpdateOwnCoupon(storeCoupons[0].id, {
        code,
        type: 'percent',
        value: percent,
        discountLabel,
        discountSuffix: 'OFF',
        minOrder: 0,
        conditionLabel,
        description,
        active,
      });
      return;
    }

    if (onAddOwnCoupon) {
      onAddOwnCoupon(currentRestaurantObj, code, `${percent}% OFF`, {
        type: 'percent',
        value: percent,
        minOrder: 0,
        conditionLabel,
        description,
        active,
      });
      return;
    }

    notify(`Cupom ${code} salvo com sucesso!`);
  };

  const handleUpdateStoreIdentity = async (patch: {
    category: Exclude<CategoryKey, 'Todos'>;
    icon: string;
    logoUrl?: string;
  }) => {
    if (!ensureNotBlocked()) return;

    const cleanLogo = patch.logoUrl?.trim() || '';
    setLocalLogoUrl(cleanLogo);
    try {
      if (cleanLogo) {
        localStorage.setItem(localLogoStorageKey, cleanLogo);
      } else {
        localStorage.removeItem(localLogoStorageKey);
      }
    } catch {
      // ignore storage quota
    }

    onUpdateOwnStore?.({
      category: patch.category,
      icon: patch.icon,
      logoUrl: cleanLogo || undefined,
    });

    const isFirestoreSafeLogoUrl =
      cleanLogo === '' ||
      (/^https?:\/\//.test(cleanLogo) || cleanLogo.startsWith('/')) && cleanLogo.length <= 500;

    if (remoteStore) {
      try {
        await updateDoc(doc(db, 'stores', user.uid), {
          categoria: patch.category,
          icone: patch.icon,
          ...(isFirestoreSafeLogoUrl ? { logoUrl: cleanLogo } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `stores/${user.uid}`);
      }
    }

    notify(`Aparência de ${storeName} atualizada no App Cliente!`);
  };

  const handleQuickLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !ensureNotBlocked()) {
      e.target.value = '';
      return;
    }

    setUploadingLogo(true);
    try {
      const { url } = await uploadStoreLogoPhoto(file);
      await handleUpdateStoreIdentity({
        category: currentRestaurantObj.category,
        icon: getStoreAvatarTheme(currentRestaurantObj).icon,
        logoUrl: url,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Não foi possível carregar a foto da logo.';
      notify(message);
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  return (
    <div className="h-dvh w-full bg-[#FDF6EC] text-[#1F1A17] font-['Inter',sans-serif] flex flex-col overflow-hidden">
      {localNotice && (
        <div
          role="status"
          className="fixed top-[calc(env(safe-area-inset-top,0px)+12px)] left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-[420px] bg-[#1F1A17]/95 text-white px-4 py-3 rounded-full shadow-xl flex items-center gap-2.5 text-xs font-bold backdrop-blur-md"
        >
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
          </span>
          <span className="truncate">{localNotice}</span>
        </div>
      )}

      {/* Top Bar Exclusiva do Dono da Loja */}
      <header className="shrink-0 bg-white border-b border-[#E9DCC8] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-top-pad,0px))] z-40">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 h-[64px] flex items-center justify-between gap-2">
          <div className="shrink-0">
            {onExitToClient && (
              <button
                type="button"
                onClick={onExitToClient}
                className="min-h-[44px] px-3 sm:px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F7EBDC] active:scale-95 text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>App Cliente</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5 min-w-0">
            <SaboroBrandLogo size="sm" />
            <span className="px-2.5 py-0.5 rounded-full bg-[#1F1A17] text-white text-[10px] font-bold whitespace-nowrap">
              Dono
            </span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void onLogout()}
              className="min-h-[44px] px-3 sm:px-4 py-2 rounded-full bg-[#FFF0F0] border border-[#E9DCC8] hover:bg-[#FFE3E3] active:scale-95 text-[#C62F2B] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full overflow-y-auto overscroll-contain">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-4 pt-4 sm:pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+32px)] space-y-4">
        {isBlocked && (
          <div
            role="alert"
            className="rounded-[24px] p-4 sm:p-5 bg-[#FFF0F0] border-2 border-[#C62F2B] text-[#7F1D1D] flex items-start gap-3 shadow-xs"
          >
            <ShieldAlert className="w-5 h-5 text-[#C62F2B] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-[#C62F2B]">
                Loja bloqueada pelo Admin Master
              </h2>
              <p className="text-xs leading-relaxed">
                Sua loja está temporariamente bloqueada na plataforma e oculta para novos pedidos. Edições, abertura de loja e cupons permanecem desativados até a liberação pelo Admin Master.
              </p>
            </div>
          </div>
        )}

        {/* Card de Cadastro Inicial */}
        {!loadingStore && !remoteStore && !ownStore && (
          <form
            onSubmit={handleCreateQuickStore}
            className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-3.5"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#C62F2B]/10 text-[#C62F2B] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#1F1A17]">
                  Finalize o cadastro da sua loja
                </h2>
                <p className="text-xs text-[#5A5048] truncate">
                  Vincule o restaurante e WhatsApp à conta ({user.email}).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                maxLength={120}
                value={setupNome}
                onChange={(e) => setSetupNome(e.target.value)}
                placeholder="Nome do Restaurante"
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FDF6EC]/40 border border-[#E9DCC8] text-base sm:text-sm font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                maxLength={15}
                value={setupWhatsapp}
                onChange={(e) => setSetupWhatsapp(e.target.value)}
                placeholder="WhatsApp com DDD"
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FDF6EC]/40 border border-[#E9DCC8] text-base sm:text-sm font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
              <button
                type="submit"
                disabled={savingSetup}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-white text-xs sm:text-sm font-bold transition disabled:opacity-60"
              >
                {savingSetup ? 'Ativando...' : 'Ativar Minha Loja'}
              </button>
            </div>
          </form>
        )}

        {/* Card Resumo da Loja Ativa */}
        <section className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <input
                  ref={logoPhotoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => void handleQuickLogoUpload(e)}
                  disabled={uploadingLogo || isBlocked}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={uploadingLogo || isBlocked}
                  onClick={() => logoPhotoInputRef.current?.click()}
                  aria-label={
                    currentRestaurantObj.logoUrl
                      ? `Alterar foto da logo de ${storeName}`
                      : `Adicionar foto da logo de ${storeName}`
                  }
                  title={
                    currentRestaurantObj.logoUrl
                      ? 'Alterar foto da logo'
                      : 'Adicionar foto da logo'
                  }
                  className="group relative min-w-[56px] min-h-[56px] rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C62F2B] cursor-pointer disabled:cursor-not-allowed block"
                >
                  <StoreAvatarBadge store={currentRestaurantObj} size="lg" animated />
                  {!isBlocked && (
                    <span
                      className={`absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full border-2 border-white flex items-center justify-center shadow-xs transition ${
                        uploadingLogo
                          ? 'bg-[#1F1A17] text-white'
                          : 'bg-[#C62F2B] group-hover:bg-[#AE2724] text-white'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </span>
                  )}
                </button>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-extrabold text-[#1F1A17] truncate">
                    {storeName}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-[#5A5048] text-[11px] font-bold whitespace-nowrap">
                    {storeCity}
                  </span>
                </div>
                <p className="text-xs text-[#5A5048] tabular-nums">
                  WhatsApp: {storeWhatsapp}
                </p>
                <p className="text-xs text-[#5A5048] tabular-nums">
                  Faturamento:{' '}
                  <strong className="text-[#1F1A17] font-extrabold">
                    {formatBRL(totalRevenue)}
                  </strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={togglingOpen || isBlocked}
              onClick={() => void handleToggleStoreOpen()}
              className={`w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold tracking-wide transition active:scale-[0.98] shrink-0 disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 ${
                isBlocked
                  ? 'bg-red-100 text-[#C62F2B] border-2 border-[#C62F2B]'
                  : storeIsOpen
                    ? 'bg-[#C62F2B] hover:bg-[#AE2724] text-white shadow-xs'
                    : 'bg-[#FFF0F0] hover:bg-[#FFE3E3] text-[#C62F2B] border-2 border-[#C62F2B]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isBlocked
                    ? 'bg-[#C62F2B]'
                    : storeIsOpen
                      ? 'bg-white animate-pulse'
                      : 'bg-[#C62F2B]'
                }`}
              />
              <span>
                {isBlocked
                  ? 'LOJA BLOQUEADA'
                  : storeIsOpen
                    ? 'LOJA ABERTA'
                    : 'LOJA FECHADA'}
              </span>
            </button>
          </div>

          {!isBlocked && (
            <OwnerStoreIdentityEditor
              storeId={user.uid}
              storeName={storeName}
              category={currentRestaurantObj.category}
              icon={getStoreAvatarTheme(currentRestaurantObj).icon}
              logoUrl={currentRestaurantObj.logoUrl}
              embedded
              onSave={handleUpdateStoreIdentity}
              onToast={notify}
            />
          )}
        </section>

        {/* Abas Exclusivas do Dono da Loja */}
        <nav
          aria-label="Navegação do Painel do Lojista"
          className="grid grid-cols-4 gap-1.5"
        >
          <button
            type="button"
            onClick={() => setStoreSubTab('orders')}
            className={`min-h-[44px] px-1.5 sm:px-3 py-2 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition ${
              storeSubTab === 'orders'
                ? 'bg-[#C62F2B] text-white shadow-xs'
                : 'bg-white border border-[#E9DCC8] text-[#5A5048] hover:text-[#1F1A17]'
            }`}
          >
            <span>Pedidos</span>
            {mergedOrders.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none ${
                  storeSubTab === 'orders'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#FDF6EC] text-[#C62F2B]'
                }`}
              >
                {mergedOrders.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setStoreSubTab('menu')}
            className={`min-h-[44px] px-1.5 sm:px-3 py-2 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition ${
              storeSubTab === 'menu'
                ? 'bg-[#C62F2B] text-white shadow-xs'
                : 'bg-white border border-[#E9DCC8] text-[#5A5048] hover:text-[#1F1A17]'
            }`}
          >
            <span>Cardápio</span>
            {menuItems.length > 0 && (
              <span
                className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none ${
                  storeSubTab === 'menu'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#FDF6EC] text-[#C62F2B]'
                }`}
              >
                {menuItems.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setStoreSubTab('coupons')}
            className={`min-h-[44px] px-1.5 sm:px-3 py-2 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition ${
              storeSubTab === 'coupons'
                ? 'bg-[#C62F2B] text-white shadow-xs'
                : 'bg-white border border-[#E9DCC8] text-[#5A5048] hover:text-[#1F1A17]'
            }`}
          >
            <span>Cupons</span>
            {storeCoupons.length > 0 && (
              <span
                className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none ${
                  storeSubTab === 'coupons'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#FDF6EC] text-[#C62F2B]'
                }`}
              >
                {storeCoupons.length}/1
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setStoreSubTab('turbinar')}
            className={`min-h-[44px] px-1.5 sm:px-3 py-2 rounded-full text-[11px] sm:text-xs font-bold flex items-center justify-center whitespace-nowrap transition ${
              storeSubTab === 'turbinar'
                ? 'bg-[#C62F2B] text-white shadow-xs'
                : 'bg-white border border-[#E9DCC8] text-[#5A5048] hover:text-[#1F1A17]'
            }`}
          >
            <span>Turbinar</span>
          </button>
        </nav>

        {/* ABA 1: PEDIDOS DA LOJA */}
        {storeSubTab === 'orders' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3 px-0.5">
              <h2 className="text-base font-extrabold text-[#1F1A17]">
                Pedidos da Loja
              </h2>
              <span className="text-[11px] font-bold text-[#5A5048] tabular-nums">
                {mergedOrders.length === 0
                  ? 'Tempo real'
                  : `${mergedOrders.length} ${mergedOrders.length === 1 ? 'pedido' : 'pedidos'}`}
              </span>
            </div>

            {mergedOrders.length === 0 ? (
              <div className="bg-white rounded-[24px] p-8 text-center border border-[#E9DCC8] shadow-xs space-y-1.5">
                <p className="text-sm font-extrabold text-[#1F1A17]">
                  Aguardando pedidos dos clientes
                </p>
                <p className="text-xs text-[#5A5048] max-w-sm mx-auto leading-relaxed">
                  Assim que um cliente finalizar um pedido real na sua loja pelo App Cliente, ele aparecerá aqui automaticamente.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {mergedOrders.map((o) => {
                  const cleanOrderId = o.id.replace(/^#/, '');
                  return (
                    <AdminOrderCard
                      key={o.id}
                      pedido={{
                        id: o.id,
                        codigo: cleanOrderId,
                        clienteNome: o.customer,
                        clienteTelefone: o.phone,
                        resumoItens: o.items,
                        formaPagamento: o.payment,
                        endereco: o.address,
                        horario: o.horario || 'Agora mesmo',
                        total: o.total,
                        status: o.status,
                      }}
                      lojaNome={storeName}
                      onStatusChange={handleOrderStatusChange}
                      onToast={notify}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ABA 2: CARDÁPIO */}
        {storeSubTab === 'menu' && (
          <OwnerMenuSection
            storeId={user.uid}
            storeName={storeName}
            items={menuItems}
            onAddItem={handleAddMenuItem}
            onAddItems={handleAddMenuItems}
            onUpdateItem={handleUpdateMenuItem}
            onDeleteItem={handleDeleteMenuItem}
            onToggleAvailable={handleToggleItemAvailability}
            onToast={notify}
          />
        )}

        {/* ABA 3: CUPOM DA LOJA (SOMENTE PRÓPRIA LOJA · LIMITE 1) */}
        {storeSubTab === 'coupons' && (
          <OwnerCouponsSection
            storeName={storeName}
            storeId={user.uid}
            coupons={storeCoupons}
            maxCoupons={MAX_STORE_COUPONS}
            onSaveStoreCoupon={(input) => void handleSaveStoreCoupon(input)}
            onToast={notify}
            mode="full"
          />
        )}

        {/* ABA 4: TURBINAR */}
        {storeSubTab === 'turbinar' && (
          <OwnerTurbinarSection
            user={user}
            store={currentRestaurantObj}
            storeCoupons={storeCoupons}
            storePromoCards={storePromoCards}
            storeStories={storeStories}
            turbinarAds={turbinarAds}
            boostPackages={boostPackages}
            boostRequests={boostRequests}
            promoBoostConfig={promoBoostConfig}
            turbinarMasterPricing={turbinarMasterPricing}
            onCpfCnpjSaved={(cpfCnpj) => onUpdateOwnStore?.({ cpfCnpj })}
            onEnsureNotBlocked={ensureNotBlocked}
            onToast={notify}
          />
        )}
        </div>
      </main>
    </div>
  );
};
