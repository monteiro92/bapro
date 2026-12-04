import React, { useEffect, useMemo, useState } from 'react';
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
import { ArrowLeft, Crown, LogOut, ShieldCheck, Store } from 'lucide-react';
import {
  OwnerCouponInput,
  OwnerCouponsSection,
  OwnerMenuSection,
} from './OwnerMenuAndCoupons';
import { OwnerStoreIdentityEditor } from './OwnerStoreIdentityEditor';
import { OwnerBoostSection } from './OwnerStoriesAndBoost';
import { AdminMasterBoostsSection } from './AdminMasterBoostsAndStories';
import { StoreAvatarBadge } from './StoreAvatarBadge';
import {
  DEFAULT_BOOST_PACKAGES,
  DEFAULT_MASTER_PIX_KEY,
  DEFAULT_MASTER_WHATSAPP,
  DEFAULT_PROMO_BOOST_CONFIG,
  formatBRL,
  getStoreAvatarTheme,
  isStoreTurboDelivery,
} from '../data/saboroData';
import {
  db,
  FirestoreOrderDoc,
  handleFirestoreError,
  isVerifiedAdminUser,
  OperationType,
  PartnerStoreDoc,
  syncStoreTurboDelivery,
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
  Restaurant,
} from '../types/saboro';
import { AdminOrderCard } from './AdminOrderCard';

export interface PainelRestauranteProps {
  user: User;
  onLogout: () => Promise<void> | void;
  stores?: Restaurant[];
  setStores?: React.Dispatch<React.SetStateAction<Restaurant[]>>;
  coupons?: Coupon[];
  onAddStoreCoupon?: (
    store: Restaurant,
    code: string,
    offText: string,
    details?: {
      type?: 'percent' | 'fixed';
      value?: number;
      minOrder?: number;
      conditionLabel?: string;
      description?: string;
    }
  ) => void;
  onUpdateCoupon?: (couponId: string, patch: Partial<Coupon>) => void;
  onDeleteCoupon?: (couponId: string) => void;
  onToggleCouponActive?: (couponId: string) => void;
  promoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onDeletePromoCard?: (cardId: string) => void;
  onMovePromoCardPriority?: (cardId: string, direction: 'up' | 'down', groupOfficial: boolean) => void;
  onSavePromoBoostConfig?: (config: PromoBoostConfig) => Promise<void> | void;
  boostPackages?: BoostPackageConfig[];
  boostRequests?: BoostRequest[];
  masterPixKey?: string;
  masterWhatsapp?: string;
  onUpdateBoostPackagePrice?: (spaceId: BoostSpaceId, price: number) => void;
  onUpdateMasterPixKey?: (pixKey: string) => void;
  onUpdateMasterWhatsapp?: (wa: string) => void;
  onApproveBoostRequest?: (requestId: string) => void;
  onRejectBoostRequest?: (requestId: string) => void;
  onMasterSetStoreBoost?: (
    storeId: string,
    spaceId: BoostSpaceId,
    mode: 'activate_paid' | 'activate_free_trial' | 'pause'
  ) => void;
  onRequestStoreBoost?: (storeId: string, spaceId: BoostSpaceId, fallbackStore?: Restaurant) => void;
  onOpenMasterAdmin?: () => void;
  onSyncCustomerOrderStatus?: (orderId: string, status: OrderStatus) => void;
  onExitToClient?: () => void;
  onToast?: (msg: string) => void;
}

type StoreSubTab = 'orders' | 'menu' | 'coupons' | 'admin';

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
  stores,
  setStores,
  coupons,
  onAddStoreCoupon,
  onUpdateCoupon,
  onDeleteCoupon,
  onToggleCouponActive,
  promoCards = [],
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  onSavePromoCard,
  onDeletePromoCard,
  onMovePromoCardPriority,
  onSavePromoBoostConfig,
  boostPackages = DEFAULT_BOOST_PACKAGES,
  boostRequests = [],
  masterPixKey = DEFAULT_MASTER_PIX_KEY,
  masterWhatsapp = DEFAULT_MASTER_WHATSAPP,
  onUpdateBoostPackagePrice,
  onUpdateMasterPixKey,
  onUpdateMasterWhatsapp,
  onApproveBoostRequest,
  onRejectBoostRequest,
  onMasterSetStoreBoost,
  onRequestStoreBoost,
  onOpenMasterAdmin,
  onSyncCustomerOrderStatus,
  onExitToClient,
  onToast,
}) => {
  const isAdminPartner = isVerifiedAdminUser(user);
  const [storeSubTab, setStoreSubTab] = useState<StoreSubTab>('orders');
  const [adminViewMode, setAdminViewMode] = useState<'master_home' | 'store_boost'>('master_home');
  const [remoteStore, setRemoteStore] = useState<PartnerStoreDoc | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [remoteOrders, setRemoteOrders] = useState<FirestoreOrderDoc[]>([]);
  const [localOrderStatusMap, setLocalOrderStatusMap] = useState<
    Record<string, AdminOrderLifecycleStatus>
  >({});
  const [localMenu, setLocalMenu] = useState<MenuItem[]>([]);
  const [localCoupons, setLocalCoupons] = useState<Coupon[]>([]);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  // Setup rápido se usuário autenticou sem documento de loja ainda
  const [setupNome, setSetupNome] = useState('');
  const [setupWhatsapp, setSetupWhatsapp] = useState('');
  const [savingSetup, setSavingSetup] = useState(false);

  const [togglingOpen, setTogglingOpen] = useState(false);

  const notify = (msg: string) => {
    if (onToast) {
      onToast(msg);
      return;
    }
    setLocalNotice(msg);
    window.setTimeout(() => setLocalNotice(null), 2600);
  };

  // Escuta documento da loja no Firestore: stores/{user.uid}
  useEffect(() => {
    const storePath = `stores/${user.uid}`;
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
      (error) => {
        setLoadingStore(false);
        handleFirestoreError(error, OperationType.GET, storePath);
      }
    );
    return () => unsub();
  }, [user.uid]);

  // Escuta pedidos ao vivo da loja no Firestore: orders where restaurantId == user.uid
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
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return () => unsub();
  }, [user.uid]);

  const syncedStore = useMemo(
    () => stores?.find((s) => s.id === user.uid) || null,
    [stores, user.uid]
  );

  const remoteStoreExtended = remoteStore as (PartnerStoreDoc & { cidade?: string }) | null;

  const storeName =
    remoteStore?.nome || syncedStore?.name || user.displayName || 'Minha Loja';
  const storeIsOpen =
    remoteStore !== null
      ? remoteStore.aberta
      : syncedStore
        ? syncedStore.isOpen
        : true;
  const storeTurboDelivery =
    remoteStore && typeof remoteStore.turboDelivery === 'boolean'
      ? remoteStore.turboDelivery
      : syncedStore
        ? isStoreTurboDelivery(syncedStore)
        : false;
  const storeWhatsapp = formatWhatsappDisplay(
    remoteStore?.whatsapp || syncedStore?.whatsappDisplay || ''
  );
  const storeCity = remoteStoreExtended?.cidade || syncedStore?.city || 'Balsas - MA';

  const mergedOrders = useMemo<BranchOrder[]>(() => {
    const map = new Map<string, BranchOrder>();

    syncedStore?.liveOrders.forEach((o) => {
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
  }, [syncedStore, remoteOrders, localOrderStatusMap]);

  const menuItems = syncedStore?.menu || localMenu;
  const storeCoupons = useMemo(() => {
    if (coupons) return coupons.filter((c) => c.restaurantId === user.uid);
    return localCoupons;
  }, [coupons, localCoupons, user.uid]);
  const storePromoCards = useMemo(
    () => promoCards.filter((card) => card.storeId === user.uid),
    [promoCards, user.uid]
  );

  const totalRevenue = useMemo(() => {
    const ordersSum = mergedOrders.reduce(
      (sum, o) => (o.status === 'recusado' ? sum : sum + (Number(o.total) || 0)),
      0
    );
    return Math.max(syncedStore?.revenue || 0, ordersSum);
  }, [mergedOrders, syncedStore]);

  const currentRestaurantObj = useMemo<Restaurant>(() => {
    if (syncedStore) return syncedStore;
    const parts = storeName.trim().split(/\s+/);
    const cleanDigits = (remoteStore?.whatsapp || '').replace(/\D/g, '');
    const waDigits = cleanDigits.startsWith('55') ? cleanDigits : `55${cleanDigits}`;
    const cat = remoteStore?.categoria || 'Restaurantes';
    return {
      id: user.uid,
      name: storeName,
      displayPart1: parts[0] || storeName,
      displayPart2: parts.slice(1).join(' ') || 'Parceiro',
      subtitle: 'Parceiro Saborô',
      city: storeCity,
      category: cat,
      icon: remoteStore?.icone || getStoreAvatarTheme({ name: storeName, category: cat }).icon,
      ...(remoteStore?.logoUrl ? { logoUrl: remoteStore.logoUrl } : {}),
      rating: 5.0,
      deliveryFee: 0,
      eta: '25-35 min',
      promoBadge: 'Parceiro',
      cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
      ownerName: user.email?.split('@')[0] || 'Parceiro',
      whatsappNumber: waDigits,
      whatsappDisplay: storeWhatsapp,
      isOpen: storeIsOpen,
      revenue: totalRevenue,
      menu: menuItems,
      liveOrders: mergedOrders,
    };
  }, [
    syncedStore,
    storeName,
    storeCity,
    remoteStore,
    user.uid,
    user.email,
    storeWhatsapp,
    storeIsOpen,
    totalRevenue,
    menuItems,
    mergedOrders,
  ]);

  const handleToggleStoreOpen = async () => {
    if (togglingOpen) return;
    const nextOpen = !storeIsOpen;
    setTogglingOpen(true);

    if (setStores) {
      setStores((prev) =>
        prev.map((s) => (s.id === user.uid ? { ...s, isOpen: nextOpen } : s))
      );
    }

    try {
      if (remoteStore) {
        await updateDoc(doc(db, 'stores', user.uid), {
          aberta: nextOpen,
          updatedAt: serverTimestamp(),
        });
      }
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

  const handleToggleTurboDelivery = async () => {
    const nextTurbo = !storeTurboDelivery;
    if (setStores) {
      setStores((prev) => {
        const exists = prev.some((s) => s.id === user.uid);
        if (exists) {
          return prev.map((s) =>
            s.id === user.uid ? { ...s, turboDelivery: nextTurbo } : s
          );
        }
        return [{ ...currentRestaurantObj, turboDelivery: nextTurbo }, ...prev];
      });
    }

    try {
      if (remoteStore) {
        await updateDoc(doc(db, 'stores', user.uid), {
          turboDelivery: nextTurbo,
          updatedAt: serverTimestamp(),
        });
      }
      await syncStoreTurboDelivery(user.uid, nextTurbo);
      notify(
        nextTurbo
          ? `Entrega Turbo (20 min) ativada para ${storeName}!`
          : `Entrega Turbo (20 min) desativada para ${storeName}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stores/${user.uid}`);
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
    };

    try {
      await setDoc(doc(db, 'stores', user.uid), {
        ...payload,
        createdAt: serverTimestamp(),
      });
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

    if (setStores) {
      setStores((prev) =>
        prev.map((s) =>
          s.id === user.uid
            ? {
                ...s,
                liveOrders: s.liveOrders.map((ord) =>
                  ord.id === orderId || ord.id.replace(/^#/, '') === normalizedId
                    ? { ...ord, status: novoStatus }
                    : ord
                ),
              }
            : s
        )
      );
    }
  };

  const handleAddMenuItem = (newItem: MenuItem) => {
    if (setStores && syncedStore) {
      setStores((prev) =>
        prev.map((s) =>
          s.id === user.uid ? { ...s, menu: [newItem, ...s.menu] } : s
        )
      );
    } else {
      setLocalMenu((prev) => [newItem, ...prev]);
    }
    notify('Produto adicionado ao cardápio!');
  };

  const handleUpdateMenuItem = (itemId: string, patch: Partial<MenuItem>) => {
    if (setStores && syncedStore) {
      setStores((prev) =>
        prev.map((s) =>
          s.id === user.uid
            ? {
                ...s,
                menu: s.menu.map((it) =>
                  it.id === itemId ? { ...it, ...patch } : it
                ),
              }
            : s
        )
      );
    } else {
      setLocalMenu((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
      );
    }
    notify('Produto atualizado no cardápio!');
  };

  const handleDeleteMenuItem = (itemId: string) => {
    if (setStores && syncedStore) {
      setStores((prev) =>
        prev.map((s) =>
          s.id === user.uid
            ? { ...s, menu: s.menu.filter((it) => it.id !== itemId) }
            : s
        )
      );
    } else {
      setLocalMenu((prev) => prev.filter((it) => it.id !== itemId));
    }
    notify('Produto excluído do cardápio.');
  };

  const handleToggleItemAvailability = (itemId: string) => {
    if (setStores && syncedStore) {
      setStores((prev) =>
        prev.map((s) =>
          s.id === user.uid
            ? {
                ...s,
                menu: s.menu.map((it) =>
                  it.id === itemId ? { ...it, available: it.available === false } : it
                ),
              }
            : s
        )
      );
    } else {
      setLocalMenu((prev) =>
        prev.map((it) =>
          it.id === itemId ? { ...it, available: it.available === false } : it
        )
      );
    }
  };

  const handleCreateStoreCoupon = (input: OwnerCouponInput) => {
    if (onAddStoreCoupon) {
      onAddStoreCoupon(currentRestaurantObj, input.code, input.offText, {
        type: input.type,
        value: input.value,
        minOrder: input.minOrder,
        conditionLabel: input.conditionLabel,
        description: input.description,
      });
      return;
    }

    const discountLabel =
      input.type === 'percent' ? `${input.value}%` : `R$ ${input.value}`;
    const newCoupon: Coupon = {
      id: `sc-${Date.now()}`,
      code: input.code,
      restaurantId: user.uid,
      storeTitle: storeName,
      storeSub: 'Parceiro Saborô',
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel: input.conditionLabel,
      description: input.description,
      type: input.type,
      value: input.value,
      minOrder: input.minOrder,
      leftBg: '#1F1713',
      accentText: 'text-amber-400',
      emoji: '🎟️',
      active: true,
      isPopup: false,
    };
    setLocalCoupons((prev) => [newCoupon, ...prev]);
    notify(`Cupom ${input.code} criado para ${storeName}!`);
  };

  const handleEditStoreCoupon = (couponId: string, patch: Partial<Coupon>) => {
    if (onUpdateCoupon) {
      onUpdateCoupon(couponId, patch);
      return;
    }
    setLocalCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, ...patch } : c))
    );
    notify('Cupom atualizado!');
  };

  const handleRemoveStoreCoupon = (couponId: string) => {
    if (onDeleteCoupon) {
      onDeleteCoupon(couponId);
      return;
    }
    setLocalCoupons((prev) => prev.filter((c) => c.id !== couponId));
    notify('Cupom excluído.');
  };

  const handleToggleCoupon = (couponId: string) => {
    if (onToggleCouponActive) {
      onToggleCouponActive(couponId);
      return;
    }
    setLocalCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, active: c.active === false } : c))
    );
  };

  const handleUpdateStoreIdentity = async (patch: {
    category: Exclude<CategoryKey, 'Todos'>;
    icon: string;
    logoUrl?: string;
  }) => {
    if (setStores) {
      setStores((prev) => {
        const exists = prev.some((s) => s.id === user.uid);
        if (exists) {
          return prev.map((s) =>
            s.id === user.uid
              ? {
                  ...s,
                  category: patch.category,
                  icon: patch.icon,
                  logoUrl: patch.logoUrl,
                }
              : s
          );
        }
        return [
          {
            ...currentRestaurantObj,
            category: patch.category,
            icon: patch.icon,
            logoUrl: patch.logoUrl,
          },
          ...prev,
        ];
      });
    }

    if (remoteStore) {
      try {
        await updateDoc(doc(db, 'stores', user.uid), {
          categoria: patch.category,
          icone: patch.icon,
          logoUrl: patch.logoUrl || '',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `stores/${user.uid}`);
      }
    }

    notify(`Aparência de ${storeName} atualizada no App Cliente!`);
  };

  return (
    <div className="min-h-dvh bg-[#FFF7EC] text-[#1F1713] pb-16">
      {localNotice && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-[420px] bg-[#1F1713]/95 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold backdrop-blur-md"
        >
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-extrabold shrink-0">
            ✓
          </span>
          <span className="truncate">{localNotice}</span>
        </div>
      )}

      {/* Top Bar Mobile-First sem cortes */}
      <header className="bg-white border-b border-[#EADFCF] sticky top-0 z-40">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 h-[60px] grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="justify-self-start">
            {onExitToClient && (
              <button
                type="button"
                onClick={onExitToClient}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] active:scale-95 text-xs font-extrabold text-[#1F1713] inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>App Cliente</span>
              </button>
            )}
          </div>

          <span className="justify-self-center font-['Nunito',sans-serif] text-[22px] sm:text-2xl font-black tracking-tight text-[#D71920] leading-none whitespace-nowrap">
            Saborô<span className="text-[#F2A20C]">.</span>
          </span>

          <div className="justify-self-end">
            <button
              type="button"
              onClick={() => void onLogout()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF0F0] border border-[#F3C8CA] hover:bg-[#FFE3E3] active:scale-95 text-[#D71920] text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3.5 sm:px-4 pt-4 sm:pt-5 space-y-4">
        {/* Card de Cadastro Inicial (separado do card da loja) */}
        {!loadingStore && !remoteStore && !syncedStore && (
          <form
            onSubmit={handleCreateQuickStore}
            className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-3.5"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#D71920]/10 text-[#D71920] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#1F1713]">
                  Finalize o cadastro da sua loja
                </h2>
                <p className="text-xs text-[#6E5C52] truncate">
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
                className="px-3.5 py-2.5 rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] text-sm font-semibold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
              />
              <input
                type="tel"
                required
                maxLength={15}
                value={setupWhatsapp}
                onChange={(e) => setSetupWhatsapp(e.target.value)}
                placeholder="WhatsApp com DDD"
                className="px-3.5 py-2.5 rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] text-sm font-semibold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
              />
              <button
                type="submit"
                disabled={savingSetup}
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] active:scale-[0.98] text-white text-xs sm:text-sm font-extrabold transition disabled:opacity-60"
              >
                {savingSetup ? 'Ativando...' : 'Ativar Minha Loja'}
              </button>
            </div>
          </form>
        )}

        {/* Card Resumo da Loja Ativa */}
        <section className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <StoreAvatarBadge store={currentRestaurantObj} size="lg" animated />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-extrabold text-[#1F1713] truncate">
                    {storeName}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] text-[11px] font-bold whitespace-nowrap">
                    {storeCity}
                  </span>
                </div>
                <p className="text-xs text-[#6E5C52] tabular-nums">
                  WhatsApp: {storeWhatsapp}
                </p>
                <p className="text-xs text-[#6E5C52] tabular-nums">
                  Faturamento:{' '}
                  <strong className="text-[#1F1713] font-extrabold">
                    {formatBRL(totalRevenue)}
                  </strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={togglingOpen}
              onClick={() => void handleToggleStoreOpen()}
              className={`w-full sm:w-auto min-h-[46px] px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold tracking-wide transition active:scale-[0.98] shrink-0 disabled:opacity-70 inline-flex items-center justify-center gap-2 ${
                storeIsOpen
                  ? 'bg-[#D71920] hover:bg-[#B8141A] text-white shadow-xs'
                  : 'bg-[#FFF0F0] hover:bg-[#FFE3E3] text-[#D71920] border-2 border-[#D71920]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  storeIsOpen ? 'bg-white animate-pulse' : 'bg-[#D71920]'
                }`}
              />
              <span>{storeIsOpen ? 'LOJA ABERTA' : 'LOJA FECHADA'}</span>
            </button>
          </div>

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

          {isAdminPartner && (
            <div className="pt-3 border-t border-[#EADFCF] grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setStoreSubTab('admin');
                  setAdminViewMode('master_home');
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] active:scale-[0.99] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Cards Oficiais, Espaços &amp; PIX Master</span>
              </button>
              {onOpenMasterAdmin && (
                <button
                  type="button"
                  onClick={onOpenMasterAdmin}
                  className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] active:scale-[0.99] text-[#1F1713] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D71920] shrink-0" />
                  <span className="truncate">Abrir Painel Master Completo</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* 4 Abas Horizontais Sem Cortes */}
        <nav
          aria-label="Navegação do Painel do Lojista"
          className="grid grid-cols-4 gap-1.5 sm:gap-2"
        >
          <button
            type="button"
            onClick={() => setStoreSubTab('orders')}
            className={`min-h-[44px] px-1.5 sm:px-2 py-2.5 rounded-2xl text-[11px] sm:text-sm font-extrabold flex items-center justify-center gap-1 whitespace-nowrap transition ${
              storeSubTab === 'orders'
                ? 'bg-[#D71920] text-white shadow-xs'
                : 'bg-white border border-[#EADFCF] text-[#5C493F] hover:bg-[#FFFDF9]'
            }`}
          >
            <span>Pedidos</span>
            {mergedOrders.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                  storeSubTab === 'orders'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#FFF7EC] text-[#D71920]'
                }`}
              >
                {mergedOrders.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setStoreSubTab('menu')}
            className={`min-h-[44px] px-1.5 sm:px-2 py-2.5 rounded-2xl text-[11px] sm:text-sm font-extrabold flex items-center justify-center gap-1 whitespace-nowrap transition ${
              storeSubTab === 'menu'
                ? 'bg-[#D71920] text-white shadow-xs'
                : 'bg-white border border-[#EADFCF] text-[#5C493F] hover:bg-[#FFFDF9]'
            }`}
          >
            <span>Cardápio</span>
            {menuItems.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                  storeSubTab === 'menu'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#FFF7EC] text-[#D71920]'
                }`}
              >
                {menuItems.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setStoreSubTab('coupons')}
            className={`min-h-[44px] px-1 sm:px-2 py-2.5 rounded-2xl text-[11px] sm:text-sm font-extrabold flex items-center justify-center gap-[3px] sm:gap-1.5 whitespace-nowrap transition ${
              storeSubTab === 'coupons'
                ? 'bg-[#D71920] text-white shadow-xs'
                : 'bg-white border border-[#EADFCF] text-[#5C493F] hover:bg-[#FFFDF9]'
            }`}
          >
            <span
              className={`inline-flex items-center justify-center shrink-0 ${
                storeSubTab === 'coupons'
                  ? 'w-4 h-4'
                  : 'w-4 h-4 sm:w-5 sm:h-5 rounded-md bg-[#D71920]'
              }`}
            >
              <img
                src="/assets/aistudio/lucros_4415bfec.png"
                alt=""
                aria-hidden="true"
                className="w-3 h-3 sm:w-3.5 sm:h-3.5 object-contain brightness-0 invert"
              />
            </span>
            <span>Cupons</span>
            {storeCoupons.length > 0 && (
              <span
                className={`px-1 sm:px-1.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-extrabold tabular-nums ${
                  storeSubTab === 'coupons'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#FFF7EC] text-[#D71920]'
                }`}
              >
                {storeCoupons.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setStoreSubTab('admin')}
            className={`min-h-[44px] px-1.5 sm:px-2 py-2.5 rounded-2xl text-[11px] sm:text-sm font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              storeSubTab === 'admin'
                ? 'bg-[#D71920] text-white shadow-xs'
                : 'bg-white border border-[#EADFCF] text-[#5C493F] hover:bg-[#FFFDF9]'
            }`}
          >
            <span
              className={`inline-flex items-center justify-center shrink-0 ${
                storeSubTab === 'admin'
                  ? 'w-4 h-4'
                  : 'w-5 h-5 rounded-md bg-[#D71920]'
              }`}
            >
              <img
                src="/assets/aistudio/lucros_4415bfec.png"
                alt=""
                aria-hidden="true"
                className="w-3.5 h-3.5 object-contain brightness-0 invert"
              />
            </span>
            <span>Ads</span>
          </button>
        </nav>

        {/* ABA 1: PEDIDOS DA LOJA (SOMENTE PEDIDOS REAIS) */}
        {storeSubTab === 'orders' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3 px-0.5">
              <h2 className="text-base font-extrabold text-[#1F1713]">
                Pedidos da Loja
              </h2>
              <span className="text-[11px] font-bold text-[#6E5C52] tabular-nums">
                {mergedOrders.length === 0
                  ? 'Tempo real'
                  : `${mergedOrders.length} ${mergedOrders.length === 1 ? 'pedido' : 'pedidos'}`}
              </span>
            </div>

            {mergedOrders.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center border border-[#EADFCF] shadow-xs space-y-1.5">
                <p className="text-sm font-extrabold text-[#1F1713]">
                  Aguardando pedidos dos clientes
                </p>
                <p className="text-xs text-[#6E5C52] max-w-sm mx-auto leading-relaxed">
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
            storeName={storeName}
            items={menuItems}
            onAddItem={handleAddMenuItem}
            onUpdateItem={handleUpdateMenuItem}
            onDeleteItem={handleDeleteMenuItem}
            onToggleAvailable={handleToggleItemAvailability}
            onToast={notify}
          />
        )}

        {/* ABA 3: CUPONS */}
        {storeSubTab === 'coupons' && (
          <section className="space-y-4">
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#D71920] text-[11px] font-extrabold">
                  ⚡ Entrega Expressa
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-[#1F1713]">
                  Entrega Turbo (até 20 min)
                </h3>
                <p className="text-xs text-[#6E5C52]">
                  Destaca sua loja na opção rápida de entrega do App Cliente.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={storeTurboDelivery}
                aria-label="Ativar Entrega Turbo (até 20 min)"
                onClick={() => void handleToggleTurboDelivery()}
                className={`min-h-[44px] px-4 py-2 rounded-2xl inline-flex items-center justify-between sm:justify-center gap-3 font-extrabold text-xs transition shrink-0 ${
                  storeTurboDelivery
                    ? 'bg-[#D71920] text-white shadow-xs'
                    : 'bg-[#FFF7EC] border border-[#EADFCF] text-[#4A3B33] hover:bg-[#F7EBDC]'
                }`}
              >
                <span>{storeTurboDelivery ? 'Turbo Ativado' : 'Turbo Desativado'}</span>
                <span
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    storeTurboDelivery ? 'bg-white/25' : 'bg-[#DECBB5]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      storeTurboDelivery ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>

            <OwnerCouponsSection
              storeName={storeName}
              coupons={storeCoupons}
              onCreateCoupon={handleCreateStoreCoupon}
              onUpdateCoupon={handleEditStoreCoupon}
              onDeleteCoupon={handleRemoveStoreCoupon}
              onToggleCoupon={handleToggleCoupon}
              onToast={notify}
            />
          </section>
        )}

        {/* ABA 4: ADMIN HOME / ESPAÇOS PAGOS / PREÇOS SEMANAIS & PIX MASTER */}
        {storeSubTab === 'admin' && (
          <section className="space-y-4">
            {isAdminPartner && (
              <div className="bg-white rounded-3xl p-3 border border-[#EADFCF] shadow-xs grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdminViewMode('master_home')}
                  className={`min-h-[42px] px-3 py-2 rounded-2xl text-xs font-extrabold transition ${
                    adminViewMode === 'master_home'
                      ? 'bg-[#D71920] text-white shadow-xs'
                      : 'bg-[#FFF7EC] text-[#5C493F] hover:bg-[#F7EBDC]'
                  }`}
                >
                  Admin Home &amp; PIX Master
                </button>
                <button
                  type="button"
                  onClick={() => setAdminViewMode('store_boost')}
                  className={`min-h-[42px] px-3 py-2 rounded-2xl text-xs font-extrabold transition ${
                    adminViewMode === 'store_boost'
                      ? 'bg-[#D71920] text-white shadow-xs'
                      : 'bg-[#FFF7EC] text-[#5C493F] hover:bg-[#F7EBDC]'
                  }`}
                >
                  Impulsionar Esta Loja
                </button>
              </div>
            )}

            {isAdminPartner && adminViewMode === 'master_home' ? (
              <AdminMasterBoostsSection
                stores={stores || [currentRestaurantObj]}
                coupons={coupons || storeCoupons}
                packages={boostPackages}
                requests={boostRequests}
                promoCards={promoCards}
                promoBoostConfig={promoBoostConfig}
                masterPixKey={masterPixKey}
                masterWhatsapp={masterWhatsapp}
                onUpdatePackagePrice={(spaceId, price) =>
                  onUpdateBoostPackagePrice?.(spaceId, price)
                }
                onUpdateMasterPixKey={(pix) => onUpdateMasterPixKey?.(pix)}
                onUpdateMasterWhatsapp={(wa) => onUpdateMasterWhatsapp?.(wa)}
                onApproveRequest={(reqId) => onApproveBoostRequest?.(reqId)}
                onRejectRequest={(reqId) => onRejectBoostRequest?.(reqId)}
                onMasterSetStoreBoost={(storeId, spaceId, mode) =>
                  onMasterSetStoreBoost?.(storeId, spaceId, mode)
                }
                onSavePromoCard={onSavePromoCard}
                onDeletePromoCard={onDeletePromoCard}
                onMovePromoCardPriority={onMovePromoCardPriority}
                onSavePromoBoostConfig={onSavePromoBoostConfig}
                onToast={notify}
              />
            ) : (
              <OwnerBoostSection
                store={currentRestaurantObj}
                storeCoupons={storeCoupons}
                storePromoCards={storePromoCards}
                promoBoostConfig={promoBoostConfig}
                packages={boostPackages}
                masterPixKey={masterPixKey}
                masterWhatsapp={masterWhatsapp}
                onRequestBoost={(spaceId) =>
                  onRequestStoreBoost?.(user.uid, spaceId, currentRestaurantObj)
                }
                onSavePromoCard={onSavePromoCard}
                onDeletePromoCard={onDeletePromoCard}
                onToast={notify}
              />
            )}
          </section>
        )}
      </main>
    </div>
  );
};
