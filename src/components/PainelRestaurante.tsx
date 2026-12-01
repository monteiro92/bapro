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
import { LogOut, Plus, Store, Rocket } from 'lucide-react';
import { ImpulsionarTab } from './ImpulsionarTab';
import {
  OwnerCouponInput,
  OwnerCouponsSection,
  OwnerMenuSection,
} from './OwnerMenuAndCoupons';
import { OwnerNeighborhoodFeesSection } from './OwnerNeighborhoodFeesSection';
import { OwnerStoreIdentityEditor } from './OwnerStoreIdentityEditor';
import { StoreAvatarBadge } from './StoreAvatarBadge';
import { formatBRL, getStoreAvatarTheme, isStoreTurboDelivery } from '../data/saboroData';
import {
  db,
  FirestoreOrderDoc,
  handleFirestoreError,
  OperationType,
  PartnerStoreDoc,
  subscribeStorePromoCards,
  syncStoreTurboDelivery,
} from '../firebase';
import {
  AdminOrderLifecycleStatus,
  BranchOrder,
  CategoryKey,
  Coupon,
  MenuItem,
  OrderStatus,
  PromoBoostConfig,
  PromoCarouselCard,
  Restaurant,
  StoreNeighborhoodFee,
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
  onSyncCustomerOrderStatus?: (orderId: string, status: OrderStatus) => void;
  onExitToClient?: () => void;
  onToast?: (msg: string) => void;
}

type StoreSubTab = 'orders' | 'menu' | 'coupons' | 'neighborhoods' | 'boost';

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
  promoCards,
  promoBoostConfig,
  onSavePromoCard,
  onDeletePromoCard,
  onSyncCustomerOrderStatus,
  onExitToClient,
  onToast,
}) => {
  const [storeSubTab, setStoreSubTab] = useState<StoreSubTab>('orders');
  const [remoteStore, setRemoteStore] = useState<PartnerStoreDoc | null>(null);
  const [remotePromoCards, setRemotePromoCards] = useState<PromoCarouselCard[]>([]);
  const [loadingStore, setLoadingStore] = useState(true);
  const [remoteOrders, setRemoteOrders] = useState<FirestoreOrderDoc[]>([]);
  const [localFallbackOrders, setLocalFallbackOrders] = useState<BranchOrder[]>([]);
  const [localMenu, setLocalMenu] = useState<MenuItem[]>([
    {
      id: `item-${user.uid.slice(0, 6)}`,
      name: 'Prato Destaque da Casa',
      description: 'Preparado na hora pelo restaurante parceiro',
      price: 29.9,
      available: true,
    },
  ]);
  const [localCoupons, setLocalCoupons] = useState<Coupon[]>([]);
  const [localNeighborhoodFees, setLocalNeighborhoodFees] = useState<StoreNeighborhoodFee[]>([]);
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

  useEffect(() => {
    const unsub = subscribeStorePromoCards(user.uid, setRemotePromoCards);
    return () => unsub();
  }, [user.uid]);

  const storePromoCards = useMemo(() => {
    const map = new Map<string, PromoCarouselCard>();
    (promoCards || [])
      .filter((c) => c.storeId === user.uid && !c.isOfficial)
      .forEach((c) => map.set(c.id, c));
    remotePromoCards.forEach((c) => map.set(c.id, c));
    return Array.from(map.values());
  }, [promoCards, remotePromoCards, user.uid]);

  const syncedStore = useMemo(
    () => stores?.find((s) => s.id === user.uid) || null,
    [stores, user.uid]
  );

  const remoteStoreExtended = remoteStore as (PartnerStoreDoc & { cidade?: string; emDestaque?: boolean; destaqueAte?: string; saldoCupons?: number; bannerUrl?: string }) | null;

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

  const mergedOrders = useMemo<BranchOrder[]>(() => {
    const map = new Map<string, BranchOrder>();

    syncedStore?.liveOrders.forEach((o) => {
      map.set(o.id.replace(/^#/, '').toLowerCase(), o);
    });
    localFallbackOrders.forEach((o) => {
      map.set(o.id.replace(/^#/, '').toLowerCase(), o);
    });
    remoteOrders.forEach((ro) => {
      map.set(ro.id.replace(/^#/, '').toLowerCase(), {
        id: `#${ro.codigo.replace(/^#/, '')}`,
        customer: ro.clienteNome,
        phone: ro.clienteTelefone,
        address: ro.endereco,
        items: ro.resumoItens,
        total: ro.total,
        payment: ro.formaPagamento,
        status: ro.status,
        horario: ro.horario,
        restaurantId: ro.restaurantId,
        lojaNome: ro.lojaNome,
      });
    });

    return Array.from(map.values());
  }, [syncedStore, localFallbackOrders, remoteOrders]);

  const menuItems = syncedStore?.menu || localMenu;
  const neighborhoodFees =
    syncedStore?.neighborhoodFees ||
    remoteStore?.neighborhoodFees ||
    localNeighborhoodFees;
  const storeCoupons = useMemo(() => {
    if (coupons) return coupons.filter((c) => c.restaurantId === user.uid);
    return localCoupons;
  }, [coupons, localCoupons, user.uid]);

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
      city: 'Balsas - MA',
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
          ? `⚡ Entrega Turbo (20 min) ativada para ${storeName}!`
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
    const customerStatusMap: Record<AdminOrderLifecycleStatus, OrderStatus> = {
      aguardando_pix: 'recebido',
      pix_recebido: 'preparo',
      em_rota: 'entrega',
      concluido: 'entregue',
      recusado: 'recusado',
    };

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

    setLocalFallbackOrders((prev) =>
      prev.map((ord) =>
        ord.id === orderId || ord.id.replace(/^#/, '') === normalizedId
          ? { ...ord, status: novoStatus }
          : ord
      )
    );
  };

  const handleSimulateOrder = () => {
    const code = `#SB-${Math.floor(8510 + Math.random() * 480)}`;
    const firstAvailable =
      menuItems.find((m) => m.available !== false) || menuItems[0];
    const orderTotal = firstAvailable ? firstAvailable.price : 34.9;
    const simulated: BranchOrder = {
      id: code,
      customer: 'Cliente Saborô',
      phone: '5599999999999',
      address: 'Centro · Balsas - MA',
      items: firstAvailable ? `1x ${firstAvailable.name}` : '1x Combo Especial',
      total: orderTotal,
      payment: 'PIX (Aguardando)',
      status: 'aguardando_pix',
      horario: new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      restaurantId: user.uid,
      lojaNome: storeName,
    };

    if (setStores && syncedStore) {
      setStores((prev) =>
        prev.map((s) =>
          s.id === user.uid
            ? {
                ...s,
                revenue: s.revenue + orderTotal,
                liveOrders: [simulated, ...s.liveOrders],
              }
            : s
        )
      );
    } else {
      setLocalFallbackOrders((prev) => [simulated, ...prev]);
    }

    notify(`Pedido simulado ${code} recebido!`);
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
      leftBg: '#1F2937',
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

  const handleUpdateNeighborhoodFees = async (nextEntries: StoreNeighborhoodFee[]) => {
    setLocalNeighborhoodFees(nextEntries);
    if (setStores) {
      setStores((prev) => {
        const exists = prev.some((s) => s.id === user.uid);
        if (exists) {
          return prev.map((s) =>
            s.id === user.uid ? { ...s, neighborhoodFees: nextEntries } : s
          );
        }
        return [{ ...currentRestaurantObj, neighborhoodFees: nextEntries }, ...prev];
      });
    }
    if (remoteStore) {
      try {
        await updateDoc(doc(db, 'stores', user.uid), {
          neighborhoodFees: nextEntries.slice(0, 50),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `stores/${user.uid}`);
      }
    }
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
    <div className="min-h-dvh bg-[#F6F7F9] text-[#1A1A1A] pb-16">
      {localNotice && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-[420px] bg-gray-900/95 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold backdrop-blur-md"
        >
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-extrabold shrink-0">
            ✓
          </span>
          <span className="truncate">{localNotice}</span>
        </div>
      )}

      {/* Cabeçalho Sticky */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onExitToClient && (
              <button
                type="button"
                onClick={onExitToClient}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 active:scale-95 text-xs font-extrabold text-gray-800 transition whitespace-nowrap shrink-0"
              >
                &lt; App Cliente
              </button>
            )}
            <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#D92027] leading-none shrink-0">
              Saborô<span className="text-[#FFB52E]">.</span>
            </span>
            <span className="px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-extrabold bg-gray-100 text-gray-800 whitespace-nowrap truncate max-w-[160px]">
              {getStoreAvatarTheme(currentRestaurantObj).icon} {storeName}
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            {onExitToClient && (
              <button
                type="button"
                onClick={onExitToClient}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 active:scale-95 text-xs font-extrabold text-gray-800 transition whitespace-nowrap shrink-0"
              >
                Sair / Ir para o App
              </button>
            )}
            <button
              type="button"
              onClick={() => void onLogout()}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] text-xs font-extrabold flex items-center gap-1.5 transition shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Encerrar Sessão</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-4 pt-5 space-y-5">
        {!loadingStore && !remoteStore && !syncedStore && (
          <form
            onSubmit={handleCreateQuickStore}
            className="bg-white rounded-[20px] p-5 border border-orange-200 shadow-xs space-y-3"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#EA580C]/10 text-[#EA580C] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-gray-900">
                  Finalize o cadastro da sua loja
                </h2>
                <p className="text-xs text-gray-500">
                  Vincule o nome e WhatsApp do restaurante à sua conta ({user.email}).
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
                className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#EA580C]"
              />
              <input
                type="tel"
                required
                maxLength={15}
                value={setupWhatsapp}
                onChange={(e) => setSetupWhatsapp(e.target.value)}
                placeholder="WhatsApp com DDD"
                className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#EA580C]"
              />
              <button
                type="submit"
                disabled={savingSetup}
                className="min-h-[42px] px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold transition disabled:opacity-60"
              >
                {savingSetup ? 'Salvando...' : 'Ativar Minha Loja'}
              </button>
            </div>
          </form>
        )}

        {/* Card Principal da Loja */}
        <div className="bg-white rounded-[20px] p-4 sm:p-5 border border-gray-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <StoreAvatarBadge store={currentRestaurantObj} size="lg" animated />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold text-gray-950 truncate">
                  {storeName}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold">
                  {remoteStoreExtended?.cidade || syncedStore?.city || 'Balsas - MA'}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5 tabular-nums">
                WhatsApp: {storeWhatsapp} · Faturamento:{' '}
                <strong className="text-gray-900">{formatBRL(totalRevenue)}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={togglingOpen}
            onClick={() => void handleToggleStoreOpen()}
            className={`min-h-[46px] px-5 py-2.5 rounded-2xl text-white text-xs font-extrabold tracking-wide transition shrink-0 disabled:opacity-70 ${
              storeIsOpen
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-gray-700 hover:bg-gray-800'
            }`}
          >
            {storeIsOpen ? 'LOJA ABERTA' : 'LOJA FECHADA'}
          </button>
        </div>

        <OwnerStoreIdentityEditor
          storeId={user.uid}
          storeName={storeName}
          category={currentRestaurantObj.category}
          icon={getStoreAvatarTheme(currentRestaurantObj).icon}
          logoUrl={currentRestaurantObj.logoUrl}
          onSave={handleUpdateStoreIdentity}
          onToast={notify}
        />

        {/* 5 Abas da Loja */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setStoreSubTab('orders')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              storeSubTab === 'orders'
                ? 'font-extrabold bg-[#D92027] text-white'
                : 'font-bold bg-white border border-gray-200 text-gray-700'
            }`}
          >
            🛵 Pedidos ao Vivo ({mergedOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setStoreSubTab('menu')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              storeSubTab === 'menu'
                ? 'font-extrabold bg-[#D92027] text-white'
                : 'font-bold bg-white border border-gray-200 text-gray-700'
            }`}
          >
            🍔 Meu Cardápio ({menuItems.length})
          </button>
          <button
            type="button"
            onClick={() => setStoreSubTab('coupons')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              storeSubTab === 'coupons'
                ? 'font-extrabold bg-[#D92027] text-white'
                : 'font-bold bg-white border border-gray-200 text-gray-700'
            }`}
          >
            🎟️ Meus Cupons &amp; Turbo ({storeCoupons.length})
          </button>
          <button
            type="button"
            onClick={() => setStoreSubTab('neighborhoods')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              storeSubTab === 'neighborhoods'
                ? 'font-extrabold bg-[#D92027] text-white'
                : 'font-bold bg-white border border-gray-200 text-gray-700'
            }`}
          >
            📍 Bairros &amp; Taxas ({neighborhoodFees.length})
          </button>
          <button
            type="button"
            onClick={() => setStoreSubTab('boost')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              storeSubTab === 'boost'
                ? 'font-extrabold bg-[#D92027] text-white'
                : 'font-bold bg-white border border-gray-200 text-gray-700'
            }`}
          >
            <Rocket className="w-3.5 h-3.5 inline mr-1" /> Impulsionar
          </button>
        </div>

        {storeSubTab === 'boost' && (
          <ImpulsionarTab
            loja={{
              id: user.uid,
              nome: storeName,
              cidade: remoteStoreExtended?.cidade || 'Balsas - MA',
              email: user.email || '',
              emDestaque: Boolean(remoteStoreExtended?.emDestaque),
              destaqueAte: remoteStoreExtended?.destaqueAte,
              saldoCupons: Number(remoteStoreExtended?.saldoCupons || 0),
              bannerUrl: remoteStoreExtended?.bannerUrl,
            }}
            storeCoupons={storeCoupons}
            storePromoCards={storePromoCards}
            promoBoostConfig={promoBoostConfig}
            onSavePromoCard={onSavePromoCard}
            onDeletePromoCard={onDeletePromoCard}
            onIrParaCupons={() => setStoreSubTab('coupons')}
            onToast={notify}
          />
        )}

        {/* ABA 1: PEDIDOS AO VIVO */}
        {storeSubTab === 'orders' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-gray-900">
                Pedidos da Loja
              </h2>
              <button
                type="button"
                onClick={handleSimulateOrder}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Simular Pedido</span>
              </button>
            </div>

            {mergedOrders.length === 0 ? (
              <div className="bg-white rounded-[20px] p-8 text-center text-xs text-gray-500 border border-gray-200/80">
                Nenhum pedido na fila agora. Novos pedidos dos clientes aparecerão
                aqui em tempo real.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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

        {/* ABA 2: MEU CARDÁPIO */}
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

        {/* ABA 3: MEUS CUPONS & TURBO */}
        {storeSubTab === 'coupons' && (
          <section className="space-y-4">
            <div className="bg-white rounded-[20px] p-4 sm:p-5 border border-amber-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                  ⚡ Entrega Expressa Saborô
                </div>
                <h3 className="text-sm sm:text-base font-extrabold text-gray-950">
                  Ativar Entrega Turbo (até 20 min)
                </h3>
                <p className="text-xs text-gray-500">
                  Quando ativado, sua loja aparece no pop-up &quot;⚡ FOME 20m&quot; do App do Cliente.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={storeTurboDelivery}
                aria-label="Ativar Entrega Turbo (até 20 min)"
                onClick={() => void handleToggleTurboDelivery()}
                className={`min-h-[44px] px-4 py-2 rounded-2xl inline-flex items-center gap-3 font-extrabold text-xs transition shrink-0 ${
                  storeTurboDelivery
                    ? 'bg-[#FFB52E] text-neutral-950 shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <span>{storeTurboDelivery ? '⚡ Turbo Ativado' : 'Desativado'}</span>
                <span
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    storeTurboDelivery ? 'bg-neutral-950/20' : 'bg-gray-300'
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

        {/* ABA 4: BAIRROS & TAXAS */}
        {storeSubTab === 'neighborhoods' && (
          <OwnerNeighborhoodFeesSection
            storeName={storeName}
            storeCity={remoteStoreExtended?.cidade || syncedStore?.city || 'Balsas - MA'}
            entries={neighborhoodFees}
            baseDeliveryFee={syncedStore?.deliveryFee ?? 0}
            onChangeEntries={(entries) => void handleUpdateNeighborhoodFees(entries)}
            onToast={notify}
          />
        )}
      </main>
    </div>
  );
};
