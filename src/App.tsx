import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useCidadesAtendidas } from './hooks/useCidadesAtendidas';
import type { User } from 'firebase/auth';
import { AdminMasterPanel } from './components/AdminMasterPanel';
import { CheckoutOverlay } from './components/CheckoutOverlay';
import { CouponsPopupModal } from './components/CouponsPopupModal';
import { RestaurantCardArtwork } from './components/FoodIllustrations';
import { CategoriasCarousel } from './components/CategoriasCarousel';
import { ManagementPortal, PortalInitialFocus } from './components/ManagementPortal';
import { OwnerIsolatedPanel } from './components/OwnerIsolatedPanel';
import { PainelRestaurante } from './components/PainelRestaurante';
import { PainelRestauranteProtegido } from './components/PainelRestauranteProtegido';
import { OfflineIndicator, PWAInstallMenuRow } from './components/PWAInstallBanner';
import { RestaurantMenuSheet } from './components/RestaurantMenuSheet';
import { BannerCarrossel3 } from './components/RestaurantesDestaqueCarousel';
import { VitrineEntregaGratis } from './components/VitrineEntregaGratis';
import { ListaLojasSaboro } from './components/ListaLojasSaboro';
import { BotaoFomeAgora } from './components/BotaoFomeAgora';
import { EntregaTurboModal } from './components/EntregaTurboModal';
import { StoriesPromocionais } from './components/StoriesPromocionais';
import { HeaderSaboro } from './components/HeaderSaboro';
import { AvatarBadge, SeletorAvatarPerfil } from './components/SeletorAvatarPerfil';
import { SplashScreen } from './components/SplashScreen';
import { TrackOrderPage, TrackOrderViewData } from './components/TrackOrderPage';
import {
  COUPONS,
  extractNeighborhoodShortName,
  formatBRL,
  getEffectiveDeliveryFee,
  getStoreAvatarTheme,
  INITIAL_NOTIFICATIONS,
  isStoreTurboDelivery,
  NEIGHBORHOODS,
  normalizeGeoText,
  resolveMenuItemImage,
  RESTAURANTS,
} from './data/saboroData';
import {
  createFirestoreOrder,
  getPartnerStoreByUid,
  isVerifiedAdminUser,
  PartnerStoreDoc,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
  subscribeActiveImpulsionamentos,
  subscribeEntregaTurbo,
  subscribeOrdersForUser,
  syncStoreTurboDelivery,
} from './firebase';
import {
  AdminOrderLifecycleStatus,
  BranchOrderStatus,
  CartState,
  CategoryKey,
  Coupon,
  MenuItem,
  Neighborhood,
  NotificationItem,
  OrderRecord,
  OrderStatus,
  Restaurant,
  RestaurantId,
  TabKey,
} from './types/saboro';

type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEYS = {
  CART: 'saboro_cart_v1',
  ORDERS: 'saboro_orders_v2',
  COUPON: 'saboro_coupon_v1',
  NEIGHBORHOOD: 'saboro_neighborhood_v1',
  NEIGHBORHOOD_CHOSEN: 'saboro_neighborhood_chosen_v1',
  STORES: 'saboro_stores_v2',
  COUPONS_LIST: 'saboro_coupons_list_v2',
  COMMISSION: 'saboro_commission_v1',
  THEME: 'saboro_theme_v1',
};

function extractTrackedOrderIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/(SB-\d{4})\/?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).replace(/^#/, '').trim().toUpperCase() || null;
  } catch {
    return match[1].replace(/^#/, '').trim().toUpperCase() || null;
  }
}

function resolveInitialPortalFocusFromUrl(): PortalInitialFocus | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const panel = (params.get('painel') || '').toLowerCase();

  if (
    /^\/(parceiros?|dono)\/?$/i.test(path) ||
    hash === '#/dono' ||
    hash === '#/parceiro' ||
    panel === 'dono' ||
    panel === 'parceiro' ||
    panel === 'parceiros'
  ) {
    return 'dono';
  }
  if (
    /^\/(admin|master)\/?$/i.test(path) ||
    hash === '#/master' ||
    hash === '#/admin' ||
    panel === 'admin' ||
    panel === 'master'
  ) {
    return 'master';
  }
  if (/^\/gestao\/?$/i.test(path) || hash === '#/gestao') {
    return 'choice';
  }
  return null;
}

function clearPanelRouteFromUrl() {
  if (typeof window === 'undefined') return;
  const path = window.location.pathname;
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (
    /^\/(parceiros?|dono|admin|master|gestao)\/?$/i.test(path) ||
    ['#/dono', '#/parceiro', '#/master', '#/admin', '#/gestao'].includes(hash) ||
    params.has('painel')
  ) {
    window.history.replaceState({}, '', '/');
  }
}

function mapBranchToCustomerStatus(status: BranchOrderStatus): OrderStatus {
  if (status === 'novo' || status === 'aguardando_pix') return 'recebido';
  if (status === 'preparo' || status === 'pix_recebido') return 'preparo';
  if (status === 'entrega' || status === 'em_rota') return 'entrega';
  if (status === 'concluido') return 'entregue';
  if (status === 'recusado') return 'recusado';
  return 'recebido';
}

function mapCustomerToLifecycleStatus(status: OrderStatus): AdminOrderLifecycleStatus {
  if (status === 'recebido') return 'aguardando_pix';
  if (status === 'preparo') return 'pix_recebido';
  if (status === 'entrega') return 'em_rota';
  if (status === 'entregue') return 'concluido';
  return 'recusado';
}

function normalizeBranchToLifecycleStatus(
  status: BranchOrderStatus
): AdminOrderLifecycleStatus {
  if (status === 'novo' || status === 'aguardando_pix') return 'aguardando_pix';
  if (status === 'preparo' || status === 'pix_recebido') return 'pix_recebido';
  if (status === 'entrega' || status === 'em_rota') return 'em_rota';
  if (status === 'concluido') return 'concluido';
  return 'recusado';
}

export default function App() {
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(() =>
    extractTrackedOrderIdFromUrl()
  );
  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    extractTrackedOrderIdFromUrl() ? 'pedidos' : 'inicio'
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('Todos');
  const [homeSearch, setHomeSearch] = useState('');
  const [tabSearch, setTabSearch] = useState('');
  const [isTurboModalOpen, setIsTurboModalOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.THEME);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });
  const lojasSectionRef = useRef<HTMLDivElement | null>(null);
  const [activeBoosts, setActiveBoosts] = useState<{ lojaId: string; tipo: 'banner_topo' | 'fome_20m' | 'entrega_gratis'; status: string; aprovadoPorMaster: boolean; dataInicio: { toMillis: () => number }; dataExpiracao: { toMillis: () => number }; isBonusGratuito?: boolean }[]>([]);

  useEffect(() => subscribeActiveImpulsionamentos(setActiveBoosts), []);
  const [campaignClock, setCampaignClock] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setCampaignClock(Date.now()), 60000); return () => window.clearInterval(timer); }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, themeMode);
    } catch {
      // ignore
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark =
        themeMode === 'dark' || (themeMode === 'system' && mediaQuery.matches);
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.dataset.themePref = themeMode;
      const metaTheme = document.getElementById('saboro-theme-color');
      if (metaTheme) {
        metaTheme.setAttribute('content', isDark ? '#211613' : '#FFFFFF');
      }
    };

    applyTheme();
    if (themeMode !== 'system') return;

    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [themeMode]);

  const [selectedNeighborhoodId, setSelectedNeighborhoodId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.NEIGHBORHOOD) || 'centro-balsas';
    } catch {
      return 'centro-balsas';
    }
  });
  const [hasChosenNeighborhood, setHasChosenNeighborhood] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.NEIGHBORHOOD_CHOSEN) === '1';
    } catch {
      return false;
    }
  });

  const [activeCouponId, setActiveCouponId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.COUPON) || null;
    } catch {
      return null;
    }
  });

  const [cart, setCart] = useState<CartState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CART);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { restaurantId: null, items: [] };
  });

  const [orders, setOrders] = useState<OrderRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ORDERS);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [stores, setStores] = useState<Restaurant[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STORES);
      if (saved) {
        const parsed = JSON.parse(saved) as Restaurant[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((store) => {
            const defaultStore = RESTAURANTS.find((r) => r.id === store.id);
            const normalizedIcon =
              store.id === 'brasa' && store.icon === '🔥'
                ? '🍔'
                : store.id === 'saboro-express' && store.icon === '🥩'
                  ? '🍛'
                  : store.icon || getStoreAvatarTheme(store).icon;
            return {
              ...store,
              icon: normalizedIcon,
              menu: (store.menu || []).map((item) => {
                const defaultItem = defaultStore?.menu.find((m) => m.id === item.id);
                const isLegacyAcaiNinhoUrl =
                  item.id === 'acai-700-ninho' &&
                  typeof item.imageUrl === 'string' &&
                  item.imageUrl.includes('photo-1501443762994');
                const resolvedImg =
                  (!isLegacyAcaiNinhoUrl ? item.imageUrl : undefined) ||
                  defaultItem?.imageUrl ||
                  resolveMenuItemImage(item, store.category);
                return { ...item, imageUrl: resolvedImg };
              }),
            };
          });
        }
      }
    } catch {
      // ignore
    }
    return RESTAURANTS;
  });

  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.COUPONS_LIST);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return COUPONS.map((c) => ({ ...c, active: true, isPopup: true }));
  });

  const [commissionPct, setCommissionPct] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.COMMISSION);
      if (saved) return Number(saved) || 10;
    } catch {
      // ignore
    }
    return 10;
  });

  const [pausedCities, setPausedCities] = useState<string[]>([]);
  const cidadesAtendidas = useCidadesAtendidas();
  const activeCities = useMemo(
    () =>
      cidadesAtendidas
        .map((cidade) => `${cidade.nome} - ${cidade.uf}`)
        .filter((cityLabel) => !pausedCities.includes(cityLabel)),
    [cidadesAtendidas, pausedCities]
  );

  const toggleCityActive = (cityState: string) => {
    setPausedCities((prev) => {
      const exists = prev.includes(cityState);
      const next = exists ? prev.filter((c) => c !== cityState) : [...prev, cityState];
      showToast(exists ? `${cityState} ativada na plataforma!` : `${cityState} pausada temporariamente.`);
      return next;
    });
  };

  const [portalFocus, setPortalFocus] = useState<PortalInitialFocus | null>(() =>
    resolveInitialPortalFocusFromUrl()
  );
  const [isolatedOwnerStoreId, setIsolatedOwnerStoreId] = useState<string | null>(null);
  const [isMasterUnlocked, setIsMasterUnlocked] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [showSplash, setShowSplash] = useState(
    () => !extractTrackedOrderIdFromUrl() && !resolveInitialPortalFocusFromUrl()
  );
  const [isCouponsPopupOpen, setIsCouponsPopupOpen] = useState(false);
  const [isNeighborhoodModalOpen, setIsNeighborhoodModalOpen] = useState(false);
  const [neighborhoodCityFilter, setNeighborhoodCityFilter] = useState<'Balsas - MA' | 'Riachão - MA'>('Balsas - MA');
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [openMenuRestaurantId, setOpenMenuRestaurantId] = useState<RestaurantId | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [couponBtnBouncing, setCouponBtnBouncing] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [customerAvatarId, setCustomerAvatarId] = useState('chef-laranja');
  const [isPartnerAuthOpen, setIsPartnerAuthOpen] = useState<boolean>(false);
  const [isPartnerStoreOwner, setIsPartnerStoreOwner] = useState(false);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  };

  const upsertPartnerStoreIntoState = (storeData: PartnerStoreDoc) => {
    const cleanDigits = storeData.whatsapp.replace(/\D/g, '');
    const waDigits = cleanDigits.startsWith('55') ? cleanDigits : `55${cleanDigits}`;
    const parts = storeData.nome.trim().split(/\s+/);
    const displayPart1 = parts[0] || storeData.nome;
    const displayPart2 = parts.slice(1).join(' ') || 'Parceiro';

    setStores((prev) => {
      const exists = prev.some((s) => s.id === storeData.ownerId);
      const nextCategory = storeData.categoria;
      const nextIcon = storeData.icone;
      const nextLogoUrl = storeData.logoUrl !== undefined ? (storeData.logoUrl || undefined) : undefined;
      if (exists) {
        return prev.map((s) =>
          s.id === storeData.ownerId
            ? {
                ...s,
                name: storeData.nome,
                displayPart1,
                displayPart2,
                whatsappNumber: waDigits,
                isOpen: storeData.aberta,
                ...(nextCategory ? { category: nextCategory } : {}),
                ...(nextIcon ? { icon: nextIcon } : {}),
                ...(storeData.logoUrl !== undefined ? { logoUrl: nextLogoUrl } : {}),
                turboDelivery:
                  typeof storeData.turboDelivery === 'boolean'
                    ? storeData.turboDelivery
                    : s.turboDelivery,
                neighborhoodFees: storeData.neighborhoodFees || s.neighborhoodFees,
              }
            : s
        );
      }
      const createdCategory = nextCategory || 'Restaurantes';
      const createdIcon = nextIcon || getStoreAvatarTheme({ name: storeData.nome, category: createdCategory }).icon;
      const starterItem: MenuItem = {
        id: `item-${storeData.ownerId.slice(0, 6)}`,
        name: `Especial ${displayPart1}`,
        description: 'Prato destaque cadastrado pelo restaurante parceiro',
        price: 29.9,
        available: true,
      };
      starterItem.imageUrl = resolveMenuItemImage(starterItem, createdCategory);
      const created: Restaurant = {
        id: storeData.ownerId,
        name: storeData.nome,
        displayPart1,
        displayPart2,
        subtitle: 'Parceiro Saborô',
        city: 'Balsas - MA',
        category: createdCategory,
        icon: createdIcon,
        ...(nextLogoUrl ? { logoUrl: nextLogoUrl } : {}),
        rating: 5.0,
        deliveryFee: 0,
        eta: '25-35 min',
        turboDelivery: Boolean(storeData.turboDelivery),
        promoBadge: 'Nova Loja',
        cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
        ownerName: storeData.email.split('@')[0] || 'Parceiro',
        whatsappNumber: waDigits,
        whatsappDisplay: storeData.whatsapp,
        isOpen: storeData.aberta,
        revenue: 0,
        neighborhoodFees: storeData.neighborhoodFees || [],
        liveOrders: [],
        menu: [starterItem],
      };
      return [created, ...prev];
    });
  };

  useEffect(() => {
    const unsubscribe = subscribeAuthState((user) => {
      setAuthUser(user);
      if (!user) {
        setIsPartnerStoreOwner(false);
        return;
      }
      if (!isVerifiedAdminUser(user)) {
        void getPartnerStoreByUid(user.uid)
          .then((storeDoc) => {
            if (storeDoc) {
              setIsPartnerStoreOwner(true);
              upsertPartnerStoreIntoState(storeDoc);
            } else {
              setIsPartnerStoreOwner(false);
            }
          })
          .catch(() => {
            setIsPartnerStoreOwner(false);
          });
      } else {
        setIsPartnerStoreOwner(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    return subscribeEntregaTurbo((remoteMap) => {
      if (Object.keys(remoteMap).length === 0) return;
      setStores((prev) => {
        let changed = false;
        const next = prev.map((store) => {
          if (
            Object.prototype.hasOwnProperty.call(remoteMap, store.id) &&
            store.turboDelivery !== remoteMap[store.id]
          ) {
            changed = true;
            return { ...store, turboDelivery: remoteMap[store.id] };
          }
          return store;
        });
        return changed ? next : prev;
      });
    });
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      setTrackedOrderId(extractTrackedOrderIdFromUrl());
      const focus = resolveInitialPortalFocusFromUrl();
      if (focus) {
        setIsolatedOwnerStoreId(null);
        setIsMasterUnlocked(false);
        setIsPartnerAuthOpen(false);
        setPortalFocus(focus);
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    if (!authUser || isPartnerAuthOpen) return;
    if (!authUser.emailVerified && !isPartnerStoreOwner) return;
    const unsubscribe = subscribeOrdersForUser(
      authUser,
      (remoteOrders) => {
      if (remoteOrders.length === 0) return;

      setStores((prev) =>
        prev.map((store) => {
          const storeRemoteOrders = remoteOrders.filter(
            (ro) => ro.restaurantId === store.id
          );
          if (storeRemoteOrders.length === 0) return store;

          const existingById = new Map(
            store.liveOrders.map((lo) => [lo.id.replace(/^#/, '').toLowerCase(), lo])
          );
          storeRemoteOrders.forEach((ro) => {
            existingById.set(ro.id.replace(/^#/, '').toLowerCase(), {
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
          return { ...store, liveOrders: Array.from(existingById.values()) };
        })
      );

      setOrders((prev) => {
        const map = new Map(prev.map((o) => [o.id.replace(/^#/, '').toLowerCase(), o]));
        remoteOrders.forEach((ro) => {
          const key = ro.id.replace(/^#/, '').toLowerCase();
          const mappedStatus = mapBranchToCustomerStatus(ro.status);
          const existingOrder = map.get(key);
          if (existingOrder) {
            map.set(key, { ...existingOrder, status: mappedStatus });
          } else {
            map.set(key, {
              id: ro.codigo.replace(/^#/, ''),
              restaurantId: ro.restaurantId,
              restaurantName: ro.lojaNome,
              items: [
                {
                  id: `remote-${ro.id}`,
                  name: ro.resumoItens,
                  description: '',
                  price: ro.total,
                  qty: 1,
                },
              ],
              subtotal: ro.total,
              discount: 0,
              deliveryFee: 0,
              total: ro.total,
              neighborhood: '',
              address: ro.endereco,
              customerName: ro.clienteNome,
              customerPhone: ro.clienteTelefone,
              paymentLabel: ro.formaPagamento,
              whatsappMessage: '',
              whatsappUrl: 'https://wa.me/',
              createdAt: ro.horario,
              status: mappedStatus,
            });
          }
        });
        return Array.from(map.values());
      });
    },
      isPartnerStoreOwner
    );
    return () => unsubscribe();
  }, [authUser, isPartnerStoreOwner, isPartnerAuthOpen]);

  const handlePartnerLoginSuccess = (
    user: User,
    storeData: PartnerStoreDoc | null
  ) => {
    if (storeData) {
      setIsPartnerStoreOwner(true);
      upsertPartnerStoreIntoState(storeData);
    }
    showToast(`Bem-vindo ao painel, ${storeData?.nome || user.email || 'Parceiro'}!`);
  };

  const handleGoogleSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      showToast(`Conectado como ${user.email || user.displayName || 'Google'}`);
    } catch {
      showToast('Não foi possível conectar a conta Google agora.');
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await signOutFirebase();
      showToast('Conta Google desconectada.');
    } catch {
      showToast('Erro ao desconectar conta.');
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    } catch {
      // ignore
    }
  }, [orders]);

  useEffect(() => {
    try {
      if (activeCouponId) localStorage.setItem(STORAGE_KEYS.COUPON, activeCouponId);
      else localStorage.removeItem(STORAGE_KEYS.COUPON);
    } catch {
      // ignore
    }
  }, [activeCouponId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NEIGHBORHOOD, selectedNeighborhoodId);
    } catch {
      // ignore
    }
  }, [selectedNeighborhoodId]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.NEIGHBORHOOD_CHOSEN,
        hasChosenNeighborhood ? '1' : '0'
      );
    } catch {
      // ignore
    }
  }, [hasChosenNeighborhood]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.STORES, JSON.stringify(stores));
    } catch {
      // ignore
    }
  }, [stores]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COUPONS_LIST, JSON.stringify(coupons));
    } catch {
      // ignore
    }
  }, [coupons]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COMMISSION, String(commissionPct));
    } catch {
      // ignore
    }
  }, [commissionPct]);

  const availableNeighborhoods = useMemo<Neighborhood[]>(() => {
    const seen = new Set<string>();
    const list: Neighborhood[] = [];

    const addIfMissing = (item: Neighborhood) => {
      const short = extractNeighborhoodShortName(item.label);
      const key = `${normalizeGeoText(short)}|${normalizeGeoText(item.cityState)}`;
      if (!short || seen.has(key)) return;
      seen.add(key);
      list.push(item);
    };

    NEIGHBORHOODS.forEach(addIfMissing);

    stores.forEach((store) => {
      (store.neighborhoodFees || []).forEach((entry) => {
        const cityState = entry.cityState || store.city || 'Balsas - MA';
        const cityShort = cityState.split(' - ')[0].trim();
        const shortName = entry.neighborhood.trim();
        if (!shortName) return;
        const slug = normalizeGeoText(`${shortName}-${cityShort}`).replace(/[^a-z0-9]+/g, '-');
        addIfMissing({
          id: `custom-${slug}`,
          label: `${shortName}, ${cityShort}`,
          cityState,
          extraFee: entry.isFree ? 0 : Number(entry.fee || 0),
        });
      });
    });

    return list;
  }, [stores]);

  const neighborhoodGroups = useMemo(() => {
    const groups = new Map<string, Neighborhood[]>();
    availableNeighborhoods.forEach((n) => {
      const existing = groups.get(n.cityState) || [];
      existing.push(n);
      groups.set(n.cityState, existing);
    });
    return Array.from(groups.entries());
  }, [availableNeighborhoods]);

  const filteredNeighborhoodGroups = useMemo(
    () =>
      neighborhoodGroups.filter(
        ([cityState]) => normalizeGeoText(cityState) === normalizeGeoText(neighborhoodCityFilter)
      ),
    [neighborhoodGroups, neighborhoodCityFilter]
  );

  const currentNeighborhood = useMemo(
    () =>
      availableNeighborhoods.find((n) => n.id === selectedNeighborhoodId) ||
      availableNeighborhoods[0] ||
      NEIGHBORHOODS[0],
    [availableNeighborhoods, selectedNeighborhoodId]
  );

  useEffect(() => {
    if (isNeighborhoodModalOpen && hasChosenNeighborhood) {
      setNeighborhoodCityFilter(
        normalizeGeoText(currentNeighborhood.cityState).includes('riachao')
          ? 'Riachão - MA'
          : 'Balsas - MA'
      );
    }
  }, [isNeighborhoodModalOpen, hasChosenNeighborhood, currentNeighborhood.cityState]);

  const activeCoupon = useMemo(
    () => coupons.find((c) => c.id === activeCouponId && c.active !== false) || null,
    [activeCouponId, coupons]
  );

  const activeMenuRestaurant = useMemo(
    () => stores.find((r) => r.id === openMenuRestaurantId) || null,
    [stores, openMenuRestaurantId]
  );

  const unreadNotifCount = notifications.filter((n) => n.unread).length;
  const activeOrdersCount = orders.filter((o) => o.status !== 'entregue').length;
  const cartQty = cart.items.reduce((sum, i) => sum + i.qty, 0);
  const pedidosBadgeCount = cartQty > 0 ? cartQty : activeOrdersCount;

  const filteredHomeRestaurants = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    return stores.filter((r) => {
      const catMatch = selectedCategory === 'Todos' || r.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      const inStore =
        r.name.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      const inMenu = r.menu.some(
        (m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
      );
      return inStore || inMenu;
    });
  }, [stores, selectedCategory, homeSearch]);

  const turboStoresCount = useMemo(
    () => stores.filter((s) => s.isOpen && activeBoosts.some((boost) => boost.lojaId === s.id && boost.tipo === 'fome_20m' && boost.aprovadoPorMaster === true && boost.status === 'ativo' && boost.dataInicio.toMillis() <= campaignClock && campaignClock < boost.dataExpiracao.toMillis())).length,
    [stores, activeBoosts, campaignClock]
  );

  const ofertasEntregaGratis = useMemo(() => {
    const elegiveis = stores.filter((store) => {
      if (!store.isOpen || !activeBoosts.some((boost) => boost.lojaId === store.id && boost.tipo === 'entrega_gratis' && boost.aprovadoPorMaster === true && boost.status === 'ativo' && boost.dataInicio.toMillis() <= campaignClock && campaignClock < boost.dataExpiracao.toMillis())) return false;
      if (hasChosenNeighborhood) {
        return (
          store.city === currentNeighborhood.cityState &&
          Math.round(getEffectiveDeliveryFee(store, currentNeighborhood) * 100) === 0
        );
      }
      return Math.round(Number(store.deliveryFee ?? 0) * 100) === 0;
    });

    const ordenadas = [...elegiveis].sort((a, b) => {
      const aMatch = a.city === currentNeighborhood.cityState ? 0 : 1;
      const bMatch = b.city === currentNeighborhood.cityState ? 0 : 1;
      return aMatch - bMatch;
    });

    return ordenadas.flatMap((store) => {
      const demoStore = RESTAURANTS.find((r) => r.id === store.id);
      return store.menu
        .filter((item) => item.available)
        .slice(0, 2)
        .map((item) => {
          const fallbackImage =
            item.imageUrl ||
            demoStore?.menu.find((m) => m.id === item.id)?.imageUrl ||
            resolveMenuItemImage(item, store.category);
          return {
            id: `${store.id}-${item.id}`,
            lojaId: store.id,
            lojaNome: store.name,
            titulo: item.name,
            precoPromo: formatBRL(item.price),
            tempo: store.eta,
            entregaGratis: true,
            destaque: Boolean(item.tag),
            imagemUrl: fallbackImage,
          };
        });
    });
  }, [stores, currentNeighborhood, hasChosenNeighborhood, activeBoosts, campaignClock]);

  const searchTabResults = useMemo(() => {
    const q = tabSearch.trim().toLowerCase();
    return stores.filter((r) => {
      if (!q) return true;
      if (q === 'grátis' || q === 'gratis') {
        return hasChosenNeighborhood
          ? Math.round(getEffectiveDeliveryFee(r, currentNeighborhood) * 100) === 0
          : Math.round(Number(r.deliveryFee ?? 0) * 100) === 0;
      }
      const inStore =
        r.name.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      const inMenu = r.menu.some(
        (m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
      );
      return inStore || inMenu;
    });
  }, [stores, tabSearch, currentNeighborhood, hasChosenNeighborhood]);

  const handleAddItemToCart = (
    restaurant: Restaurant,
    item: MenuItem,
    replaceCart = false,
    quantity = 1,
    notes = ''
  ) => {
    const safeQty = Math.max(1, Math.floor(quantity));
    const cleanNotes = notes.trim();
    setCart((prev) => {
      const baseItems = replaceCart || prev.restaurantId !== restaurant.id ? [] : prev.items;
      const existing = baseItems.find((i) => i.id === item.id);
      const nextItems = existing
        ? baseItems.map((i) => {
            if (i.id !== item.id) return i;
            const mergedNotes = cleanNotes
              ? i.notes && i.notes !== cleanNotes
                ? `${i.notes}; ${cleanNotes}`
                : cleanNotes
              : i.notes;
            return {
              ...i,
              qty: i.qty + safeQty,
              ...(mergedNotes ? { notes: mergedNotes } : {}),
            };
          })
        : [
            ...baseItems,
            {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price,
              qty: safeQty,
              ...(cleanNotes ? { notes: cleanNotes } : {}),
            },
          ];
      return { restaurantId: restaurant.id, items: nextItems };
    });
    showToast(
      safeQty > 1
        ? `${safeQty}x ${item.name} adicionado à sacola!`
        : `${item.name} adicionado à sacola!`
    );
  };

  const handleUpdateCartQty = (itemId: string, delta: number) => {
    setCart((prev) => {
      const nextItems = prev.items
        .map((i) => (i.id === itemId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0);
      return {
        restaurantId: nextItems.length > 0 ? prev.restaurantId : null,
        items: nextItems,
      };
    });
  };

  const handleCenterCouponsClick = (_e: React.MouseEvent<HTMLButtonElement>) => {
    setCouponBtnBouncing(true);
    window.setTimeout(() => setCouponBtnBouncing(false), 500);
    setIsCouponsPopupOpen(true);
  };

  const handleActivateCoupon = (couponId: string, clientX?: number, clientY?: number) => {
    const found = coupons.find((c) => c.id === couponId);
    if (!found) return;
    if (activeCouponId === couponId) {
      setActiveCouponId(null);
      showToast(`Cupom ${found.code} desativado.`);
      return;
    }
    setActiveCouponId(couponId);
    showToast(`Cupom ${found.code} ativado (${found.discountLabel} ${found.discountSuffix})!`);
  };

  const handleAddMasterPopupCoupon = (code: string, store: string, offText: string) => {
    const isPercent = offText.includes('%');
    const numericMatch = offText.match(/\d+/);
    const numValue = numericMatch ? parseInt(numericMatch[0], 10) : 15;
    const discountLabel = isPercent ? `${numValue}%` : `R$ ${numValue}`;
    const newCoupon: Coupon = {
      id: `mc-${Date.now()}`,
      code,
      restaurantId: 'all',
      storeTitle: store,
      storeSub: 'Balsas & Riachão',
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel: 'promoção master',
      description: `Cupom oficial ${code} publicado pelo Master Admin para ${store}.`,
      type: isPercent ? 'percent' : 'fixed',
      value: numValue,
      minOrder: 0,
      leftBg: '#141414',
      accentText: 'text-amber-400',
      emoji: '🎟️',
      active: true,
      isPopup: true,
    };
    setCoupons((prev) => [newCoupon, ...prev]);
    showToast(`Cupom ${code} publicado no Pop-up do app!`);
  };

  const handleAddStoreCoupon = (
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
  ) => {
    const isPercent = details?.type ? details.type === 'percent' : offText.includes('%');
    const numericMatch = offText.match(/\d+(?:[.,]\d+)?/);
    const numValue =
      details?.value ?? (numericMatch ? parseFloat(numericMatch[0].replace(',', '.')) : 15);
    const discountLabel = isPercent ? `${numValue}%` : `R$ ${numValue}`;
    const minOrder = Math.max(0, details?.minOrder ?? 0);
    const newCoupon: Coupon = {
      id: `sc-${Date.now()}`,
      code,
      restaurantId: store.id,
      storeTitle: store.name,
      storeSub: store.city.split(' - ')[0] || store.city,
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel: details?.conditionLabel || `exclusivo ${store.displayPart1}`,
      description:
        details?.description || `Cupom exclusivo ${code} válido apenas em ${store.name}.`,
      type: isPercent ? 'percent' : 'fixed',
      value: numValue,
      minOrder,
      leftBg: '#1F2937',
      accentText: 'text-amber-400',
      emoji: store.icon || '🎟️',
      active: true,
      isPopup: false,
    };
    setCoupons((prev) => [newCoupon, ...prev]);
    showToast(`Cupom ${code} criado para ${store.name}!`);
  };

  const handleUpdateCoupon = (couponId: string, patch: Partial<Coupon>) => {
    setCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, ...patch } : c))
    );
    showToast('Cupom atualizado!');
  };

  const handleDeleteCoupon = (couponId: string) => {
    setCoupons((prev) => prev.filter((c) => c.id !== couponId));
    setActiveCouponId((prev) => (prev === couponId ? null : prev));
    showToast('Cupom excluído.');
  };

  const handleToggleCouponActive = (couponId: string) => {
    setCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, active: c.active === false } : c))
    );
  };

  const handleCopyText = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(message);
    } catch {
      showToast(message);
    }
  };

  const handleOrderConfirmed = (newOrder: OrderRecord) => {
    const horarioAtual = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const resumoItens = newOrder.items
      .map((it) => (it.notes ? `${it.qty}x ${it.name} (${it.notes})` : `${it.qty}x ${it.name}`))
      .join(', ');
    const fullAddress = `${newOrder.address} (${newOrder.neighborhood})`;

    setOrders((prev) => [newOrder, ...prev]);
    setStores((prev) =>
      prev.map((s) =>
        s.id === newOrder.restaurantId
          ? {
              ...s,
              revenue: s.revenue + newOrder.total,
              liveOrders: [
                {
                  id: `#${newOrder.id}`,
                  customer: newOrder.customerName,
                  phone: `55${newOrder.customerPhone.replace(/\D/g, '')}`,
                  address: fullAddress,
                  items: resumoItens,
                  total: newOrder.total,
                  payment: newOrder.paymentLabel,
                  status: 'aguardando_pix',
                  horario: horarioAtual,
                  restaurantId: newOrder.restaurantId,
                  lojaNome: newOrder.restaurantName,
                },
                ...s.liveOrders,
              ],
            }
          : s
      )
    );
    setCart({ restaurantId: null, items: [] });

    const lojaWhatsapp =
      stores.find((s) => s.id === newOrder.restaurantId)?.whatsappNumber || '';

    void createFirestoreOrder({
      id: newOrder.id,
      restaurantId: newOrder.restaurantId,
      lojaNome: newOrder.restaurantName,
      lojaWhatsapp,
      clienteNome: newOrder.customerName,
      clienteTelefone: newOrder.customerPhone,
      endereco: fullAddress,
      resumoItens,
      formaPagamento: newOrder.paymentLabel,
      total: newOrder.total,
      horario: horarioAtual,
    }).catch((err) => {
      console.error('Erro ao gravar pedido no Firestore:', err);
    });
  };

  const handleSyncCustomerOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o))
    );
  };

  const trackedLocalFallback = useMemo<TrackOrderViewData | null>(() => {
    if (!trackedOrderId) return null;
    const normalized = trackedOrderId.replace(/^#/, '').toLowerCase();

    const localOrder = orders.find(
      (o) => o.id.replace(/^#/, '').toLowerCase() === normalized
    );
    if (localOrder) {
      const storeMatch = stores.find((s) => s.id === localOrder.restaurantId);
      return {
        id: localOrder.id.replace(/^#/, ''),
        codigo: localOrder.id.replace(/^#/, ''),
        lojaNome: localOrder.restaurantName,
        lojaWhatsapp: storeMatch?.whatsappNumber,
        clienteNome: localOrder.customerName,
        resumoItens: localOrder.items
          .map((it) => (it.notes ? `${it.qty}x ${it.name} (${it.notes})` : `${it.qty}x ${it.name}`))
          .join(', '),
        endereco: `${localOrder.address} · ${localOrder.neighborhood}`,
        total: localOrder.total,
        status: mapCustomerToLifecycleStatus(localOrder.status),
      };
    }

    for (const store of stores) {
      const live = store.liveOrders.find(
        (lo) => lo.id.replace(/^#/, '').toLowerCase() === normalized
      );
      if (live) {
        return {
          id: live.id.replace(/^#/, ''),
          codigo: live.id.replace(/^#/, ''),
          lojaNome: store.name,
          lojaWhatsapp: store.whatsappNumber,
          clienteNome: live.customer,
          resumoItens: live.items,
          endereco: live.address,
          total: live.total,
          status: normalizeBranchToLifecycleStatus(live.status),
        };
      }
    }

    return null;
  }, [trackedOrderId, orders, stores]);

  const handleOpenTrackOrder = (orderId: string) => {
    const cleanId = orderId.replace(/^#/, '').trim();
    setTrackedOrderId(cleanId);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/${encodeURIComponent(cleanId)}`);
    }
  };

  const handleClearTracking = (goHome = false) => {
    setTrackedOrderId(null);
    if (
      typeof window !== 'undefined' &&
      /^\/SB-\d{4}\/?$/i.test(window.location.pathname)
    ) {
      window.history.replaceState({}, '', '/');
    }
    if (goHome) setActiveTab('inicio');
  };

  return (
    <>
      <OfflineIndicator />

      {/* Toast Flutuante Global */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-[420px] bg-gray-900/95 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold backdrop-blur-md"
        >
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-extrabold shrink-0">
            ✓
          </span>
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      {isPartnerAuthOpen ? (
        <PainelRestauranteProtegido
          onLoginSuccess={handlePartnerLoginSuccess}
          onCancel={() => {
            setIsPartnerAuthOpen(false);
            clearPanelRouteFromUrl();
          }}
        >
          {({ usuario, sair }) => (
            <PainelRestaurante
              user={usuario}
              onLogout={sair}
              stores={stores}
              setStores={setStores}
              coupons={coupons}
              onAddStoreCoupon={handleAddStoreCoupon}
              onUpdateCoupon={handleUpdateCoupon}
              onDeleteCoupon={handleDeleteCoupon}
              onToggleCouponActive={handleToggleCouponActive}
              onSyncCustomerOrderStatus={handleSyncCustomerOrderStatus}
              onExitToClient={() => {
                setIsPartnerAuthOpen(false);
                clearPanelRouteFromUrl();
              }}
              onToast={showToast}
            />
          )}
        </PainelRestauranteProtegido>
      ) : isolatedOwnerStoreId ? (
        (() => {
          const ownerStore =
            stores.find((s) => s.id === isolatedOwnerStoreId) || stores[0];
          if (!ownerStore) return null;
          return (
            <OwnerIsolatedPanel
              store={ownerStore}
              storeCoupons={coupons.filter((c) => c.restaurantId === ownerStore.id)}
              onToggleOpen={() => {
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id ? { ...s, isOpen: !s.isOpen } : s
                  )
                );
                showToast(
                  ownerStore.isOpen
                    ? `${ownerStore.name} fechada no App Cliente.`
                    : `${ownerStore.name} aberta no App Cliente!`
                );
              }}
              onToggleTurbo={() => {
                const nextTurbo = !isStoreTurboDelivery(ownerStore);
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id ? { ...s, turboDelivery: nextTurbo } : s
                  )
                );
                void syncStoreTurboDelivery(ownerStore.id, nextTurbo);
                showToast(
                  nextTurbo
                    ? `⚡ Entrega Turbo (20 min) ativada em ${ownerStore.name}!`
                    : `Entrega Turbo desativada em ${ownerStore.name}.`
                );
              }}
              onSimulateOrder={() => {
                const code = `#SB-${Math.floor(8510 + Math.random() * 480)}`;
                const firstAvailable =
                  ownerStore.menu.find((m) => m.available !== false) ||
                  ownerStore.menu[0];
                const orderTotal = firstAvailable ? firstAvailable.price : 34.9;
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id
                      ? {
                          ...s,
                          revenue: s.revenue + orderTotal,
                          liveOrders: [
                            {
                              id: code,
                              customer: 'Cliente Saborô',
                              phone: '5599999999999',
                              address: `Centro - ${s.city}`,
                              items: firstAvailable
                                ? `1x ${firstAvailable.name}`
                                : '1x Combo Especial',
                              total: orderTotal,
                              payment: 'PIX (Aguardando)',
                              status: 'aguardando_pix',
                              horario: new Date().toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              }),
                            },
                            ...s.liveOrders,
                          ],
                        }
                      : s
                  )
                );
                showToast(`Novo pedido ${code} recebido!`);
              }}
              onOrderStatusChange={(orderId, novoStatus) => {
                const normalizedId = orderId.replace(/^#/, '');
                const customerStatusMap: Record<AdminOrderLifecycleStatus, OrderStatus> = {
                  aguardando_pix: 'recebido',
                  pix_recebido: 'preparo',
                  em_rota: 'entrega',
                  concluido: 'entregue',
                  recusado: 'recusado',
                };
                handleSyncCustomerOrderStatus(normalizedId, customerStatusMap[novoStatus]);
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id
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
              }}
              onAddMenuItem={(newItem) => {
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id
                      ? { ...s, menu: [newItem, ...s.menu] }
                      : s
                  )
                );
                showToast('Produto adicionado e sincronizado com o App Cliente!');
              }}
              onUpdateMenuItem={(itemId, patch) => {
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id
                      ? {
                          ...s,
                          menu: s.menu.map((item) =>
                            item.id === itemId ? { ...item, ...patch } : item
                          ),
                        }
                      : s
                  )
                );
                showToast('Produto atualizado no cardápio!');
              }}
              onDeleteMenuItem={(itemId) => {
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id
                      ? {
                          ...s,
                          menu: s.menu.filter((item) => item.id !== itemId),
                        }
                      : s
                  )
                );
                showToast('Produto excluído do cardápio.');
              }}
              onToggleMenuItemAvailable={(itemId) => {
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id
                      ? {
                          ...s,
                          menu: s.menu.map((item) =>
                            item.id === itemId
                              ? { ...item, available: item.available === false }
                              : item
                          ),
                        }
                      : s
                  )
                );
              }}
              onUpdateNeighborhoodFees={(nextEntries) => {
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id
                      ? { ...s, neighborhoodFees: nextEntries }
                      : s
                  )
                );
              }}
              onCreateCoupon={(input) => {
                handleAddStoreCoupon(ownerStore, input.code, input.offText, {
                  type: input.type,
                  value: input.value,
                  minOrder: input.minOrder,
                  conditionLabel: input.conditionLabel,
                  description: input.description,
                });
              }}
              onUpdateCoupon={handleUpdateCoupon}
              onDeleteCoupon={handleDeleteCoupon}
              onToggleCouponActive={handleToggleCouponActive}
              onUpdateIdentity={(patch) => {
                setStores((prev) =>
                  prev.map((s) =>
                    s.id === ownerStore.id
                      ? {
                          ...s,
                          category: patch.category,
                          icon: patch.icon,
                          logoUrl: patch.logoUrl,
                        }
                      : s
                  )
                );
                showToast(`Aparência de ${ownerStore.name} atualizada no App Cliente!`);
              }}
              onExitToClient={() => {
                setIsolatedOwnerStoreId(null);
                setPortalFocus(null);
                clearPanelRouteFromUrl();
              }}
              onToast={showToast}
            />
          );
        })()
      ) : isMasterUnlocked ? (
        <AdminMasterPanel
          stores={stores}
          setStores={setStores}
          coupons={coupons}
          onAddPopupCoupon={handleAddMasterPopupCoupon}
          onToggleCouponActive={handleToggleCouponActive}
          onAddStoreCoupon={handleAddStoreCoupon}
          onUpdateCoupon={handleUpdateCoupon}
          onDeleteCoupon={handleDeleteCoupon}
          onSyncCustomerOrderStatus={handleSyncCustomerOrderStatus}
          commissionPct={commissionPct}
          setCommissionPct={setCommissionPct}
          activeCities={activeCities}
          onToggleCityActive={toggleCityActive}
          authUser={authUser}
          onSignInGoogle={() => void handleGoogleSignIn()}
          onSignOutGoogle={() => void handleGoogleSignOut()}
          onExitAdmin={() => {
            setIsMasterUnlocked(false);
            setPortalFocus(null);
            clearPanelRouteFromUrl();
          }}
          onSignOutMaster={() => {
            setIsMasterUnlocked(false);
            setPortalFocus('master');
          }}
          onToast={showToast}
        />
      ) : portalFocus ? (
        <ManagementPortal
          stores={stores}
          authUser={authUser}
          masterPinExpected="9999"
          initialFocus={portalFocus}
          onEnterOwnerStore={(storeId) => {
            setPortalFocus(null);
            setIsMasterUnlocked(false);
            setIsolatedOwnerStoreId(storeId);
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', '/#/dono');
            }
          }}
          onEnterMaster={() => {
            setPortalFocus(null);
            setIsolatedOwnerStoreId(null);
            setIsMasterUnlocked(true);
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', '/#/master');
            }
          }}
          onOpenPartnerEmailAuth={() => {
            setPortalFocus(null);
            setIsPartnerAuthOpen(true);
          }}
          onSignInGoogle={() => handleGoogleSignIn()}
          onExitToClient={() => {
            setPortalFocus(null);
            clearPanelRouteFromUrl();
          }}
        />
      ) : trackedOrderId ? (
        <TrackOrderPage
          orderId={trackedOrderId}
          localFallback={trackedLocalFallback}
          onBackToApp={() => handleClearTracking(true)}
        />
      ) : (
        <div className="saboro-app min-h-dvh bg-[var(--saboro-bg)] text-[var(--saboro-text)] flex flex-col">

      {/* Cabeçalho Superior Branco Sticky */}
      {activeTab === 'inicio' && (
        <HeaderSaboro
          bairroSelecionado={
            hasChosenNeighborhood
              ? extractNeighborhoodShortName(currentNeighborhood.label)
              : null
          }
          notificacoesNaoLidas={unreadNotifCount}
          avatarInicial={
            authUser?.displayName?.trim()?.[0] ||
            authUser?.email?.trim()?.[0] ||
            'K'
          }
          onAbrirSeletorBairro={() => setIsNeighborhoodModalOpen(true)}
          onAbrirNotificacoes={() => setIsNotificationsOpen(true)}
          onAbrirPainelAdmin={() => setActiveTab('perfil')}
        />
      )}

      {/* Área Principal de Conteúdo */}
      <main className="flex-1 w-full max-w-[480px] md:max-w-3xl lg:max-w-5xl mx-auto pb-[calc(112px+env(safe-area-inset-bottom,0px))]">
        {/* ======================== TELA 1: INÍCIO ======================== */}
        {activeTab === 'inicio' && (
          <div>
            {/* Barra de Pesquisa mantida fixa abaixo do cabeçalho branco */}
            <div className="sticky top-[calc(env(safe-area-inset-top,0px)+var(--saboro-ios-top-pad,0px)+61px)] z-30 bg-[var(--saboro-bg)]/95 backdrop-blur-md px-4 pt-2.5 pb-2 border-b border-[var(--saboro-border)]/40">
              <div className="relative flex items-center min-h-[44px] bg-[var(--saboro-surface)] rounded-full shadow-xs border border-[var(--saboro-border)] px-4 py-2.5 focus-within:ring-2 focus-within:ring-[#D92027]/30 transition">
                <svg className="w-5 h-5 text-[var(--saboro-muted)] mr-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="text"
                  value={homeSearch}
                  onChange={(e) => setHomeSearch(e.target.value)}
                  placeholder="Qual comida ou restaurante você procura?"
                  className="w-full bg-transparent text-sm text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)] focus:outline-none font-medium"
                />
                {homeSearch && (
                  <button
                    type="button"
                    onClick={() => setHomeSearch('')}
                    aria-label="Limpar busca"
                    className="text-xs font-bold text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] px-2 py-1"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
            {/* Banner de Cupom Ativo */}
            {activeCoupon && (
              <div className="mx-4 mt-2 mb-1 bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-3.5 py-2.5 rounded-2xl shadow-sm flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center text-sm shrink-0">
                    🎟️
                  </span>
                  <div className="truncate">
                    <p className="text-[11px] font-semibold text-emerald-100 leading-tight">
                      Cupom Ativo no App
                    </p>
                    <p className="text-xs font-extrabold truncate">
                      {activeCoupon.storeTitle} • {activeCoupon.discountLabel}{' '}
                      {activeCoupon.discountSuffix}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('cupons')}
                    className="px-2.5 py-1.5 rounded-xl bg-white text-emerald-700 text-[11px] font-extrabold active:scale-95 transition"
                  >
                    Ver
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCouponId(null);
                      showToast('Cupom removido.');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-black/20 hover:bg-black/30 text-white text-[11px] font-bold active:scale-95 transition"
                  >
                    Sair
                  </button>
                </div>
              </div>
            )}

            <StoriesPromocionais
              stores={stores.filter((store) => normalizeGeoText(store.city) === normalizeGeoText(currentNeighborhood.cityState) || normalizeGeoText(currentNeighborhood.cityState).includes(normalizeGeoText(store.city)))}
              onSelectStore={(storeId) => setOpenMenuRestaurantId(storeId)}
            />

            {/* Carrossel horizontal de categorias */}
            <div className="px-4 mt-2">
              <CategoriasCarousel
                categoriaAtiva={selectedCategory}
                onSelecionarCategoria={setSelectedCategory}
              />
            </div>

            <div className="mt-5 px-4">
              <BannerCarrossel3
                cidadeFiltro={currentNeighborhood.cityState}
                dadosLoja={Object.fromEntries(stores.map((store) => [
                  store.id,
                  {
                    nota: store.rating.toFixed(1),
                    tempo: store.eta,
                    taxa: hasChosenNeighborhood
                      ? (Math.round(getEffectiveDeliveryFee(store, currentNeighborhood) * 100) === 0
                        ? 'Grátis'
                        : formatBRL(getEffectiveDeliveryFee(store, currentNeighborhood)))
                      : 'Selecione bairro',
                  },
                ]))}
                onSelecionarLoja={(lojaId) => {
                  if (stores.some((store) => store.id === lojaId)) {
                    setOpenMenuRestaurantId(lojaId);
                  } else {
                    showToast('Este restaurante ainda não está disponível no cardápio.');
                  }
                }}
              />
            </div>

            <div className="px-4 mt-3">
              <VitrineEntregaGratis
                itens={ofertasEntregaGratis}
                emptyMessage={hasChosenNeighborhood ? 'Nenhum item com entrega grátis neste bairro.' : 'Selecione seu bairro para consultar a entrega grátis.'}
                onSelecionarItem={(item) => {
                  const lojaExiste = stores.some((store) => store.id === item.lojaId);
                  if (lojaExiste) {
                    setOpenMenuRestaurantId(item.lojaId);
                  } else {
                    showToast('Esta loja não está disponível no momento.');
                  }
                }}
                onVerMais={() => {
                  setTabSearch('Grátis');
                  setActiveTab('buscar');
                }}
              />
            </div>

            {/* Seção: Lojas */}
            <div ref={lojasSectionRef} className="px-4 mt-5 scroll-mt-[calc(env(safe-area-inset-top,0px)+var(--saboro-ios-top-pad,0px)+128px)]">
              <ListaLojasSaboro
                lojas={filteredHomeRestaurants.map((rest) => {
                  const cupom = coupons.find(
                    (item) =>
                      item.active !== false &&
                      (item.restaurantId === rest.id || item.restaurantId === 'all')
                  );
                  const avatarTheme = getStoreAvatarTheme(rest);
                  return {
                    id: rest.id,
                    nome: rest.name,
                    nota: rest.rating,
                    categoria: rest.category,
                    logoUrl: rest.logoUrl,
                    seloVerificado: rest.seloVerificado,
                    seloAte: rest.seloAte,
                    seloQualidade: rest.seloQualidade,
                    emDestaque: rest.emDestaque,
                    tempo: isStoreTurboDelivery(rest) ? '15-20 min' : rest.eta,
                    aberta: rest.isOpen,
                    entregaGratis: hasChosenNeighborhood && Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0,
                    taxaEntrega: hasChosenNeighborhood
                      ? formatBRL(getEffectiveDeliveryFee(rest, currentNeighborhood))
                      : 'Selecione bairro',
                    cupomTexto: cupom ? (cupom.discountLabel + ' ' + cupom.discountSuffix).trim() : rest.promoBadge,
                    icone: avatarTheme.icon,
                    corFundo: avatarTheme.bgHex,
                  };
                })}
                onAbrirLoja={(loja) => setOpenMenuRestaurantId(loja.id)}
              />
            </div>
          </div>
        )}

        {/* ======================== TELA 2: BUSCAR ======================== */}
        {activeTab === 'buscar' && (
          <div className="px-4 pt-4">
            <h1 className="text-2xl font-extrabold text-[var(--saboro-text)] mb-3">
              Buscar no <span className="text-[#D92027]">Saborô<span className="text-[#FFB52E]">.</span></span>
            </h1>

            <div className="relative flex items-center bg-[var(--saboro-surface)] border border-[var(--saboro-border)] shadow-xs rounded-full px-4 py-3 mb-4 focus-within:ring-2 focus-within:ring-[#D92027]/25 transition">
              <svg className="w-5 h-5 text-[var(--saboro-muted)] mr-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={tabSearch}
                onChange={(e) => setTabSearch(e.target.value)}
                placeholder="Digite prato, pizza, lanche ou loja..."
                className="w-full bg-transparent text-sm text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)] focus:outline-none font-medium"
              />
              {tabSearch && (
                <button
                  type="button"
                  onClick={() => setTabSearch('')}
                  className="text-xs font-bold text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] px-2"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 mb-5">
              {[
                { label: '🍔 Hambúrguer', query: 'Burger' },
                { label: '🍕 Pizza', query: 'Pizza' },
                { label: '🥤 Açaí', query: 'Açaí' },
                { label: '🥩 Picanha', query: 'Picanha' },
                { label: '🛵 Entrega Grátis', query: 'Grátis' },
              ].map((tag) => (
                <button
                  key={tag.query}
                  type="button"
                  onClick={() => setTabSearch(tag.query)}
                  className="px-3.5 py-2 rounded-full bg-[var(--saboro-surface)] border border-[var(--saboro-border)] text-xs font-bold text-[var(--saboro-text)] hover:border-[var(--saboro-red)] hover:text-[var(--saboro-red)] transition"
                >
                  {tag.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchTabResults.map((rest) => (
                <button
                  key={rest.id}
                  type="button"
                  onClick={() => setOpenMenuRestaurantId(rest.id)}
                  className={`bg-[var(--saboro-surface)] rounded-2xl p-4 shadow-xs border border-[var(--saboro-border)] flex items-center justify-between gap-3 text-left hover:border-[var(--saboro-red)]/50 active:scale-[0.99] transition ${
                    !rest.isOpen ? 'opacity-75' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[var(--saboro-text)] truncate">{rest.name}</h3>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                          rest.isOpen
                            ? 'bg-red-50 dark:bg-red-950/45 text-[var(--saboro-red)]'
                            : 'bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)]'
                        }`}
                      >
                        {rest.isOpen ? rest.promoBadge : 'Fechada'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--saboro-muted)] mt-0.5 truncate">
                      {rest.category} · {rest.city}
                    </p>
                    <p className="text-xs font-bold text-[var(--saboro-text)] mt-1.5 tabular-nums">
                      <span className="text-amber-500">★</span> {rest.rating.toFixed(1)} ·{' '}
                      {rest.eta} ·{' '}
                      <span className={hasChosenNeighborhood && Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0 ? 'text-[var(--saboro-red)]' : ''}>
                        {hasChosenNeighborhood
                          ? (Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0 ? 'Grátis' : formatBRL(getEffectiveDeliveryFee(rest, currentNeighborhood)))
                          : 'Selecione bairro'}
                      </span>
                    </p>
                  </div>
                  <span className="text-[var(--saboro-muted)] font-extrabold text-sm shrink-0">&gt;</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ======================== TELA 3: CUPONS ======================== */}
        {activeTab === 'cupons' && (
          <div className="px-4 pt-4">
            <div className="flex items-center justify-between mb-1">
              <h1 className="text-2xl font-extrabold text-[var(--saboro-text)]">Cupons Ativos</h1>
              <span className="px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/45 text-[var(--saboro-red)] text-xs font-extrabold tabular-nums">
                {coupons.filter((c) => c.active !== false).length} disponíveis
              </span>
            </div>
            <p className="text-xs text-[var(--saboro-muted)] font-medium mb-4">
              Ative um cupom abaixo para aplicar o desconto automaticamente na sua sacola
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {coupons
                .filter((c) => c.active !== false)
                .map((coupon) => {
                const isActive = activeCouponId === coupon.id;
                return (
                  <div
                    key={coupon.id}
                    className={`bg-[var(--saboro-surface)] rounded-3xl overflow-hidden shadow-sm border-2 transition ${
                      isActive ? 'border-emerald-500' : 'border-[var(--saboro-border)]'
                    }`}
                  >
                    <div className="h-24 flex relative">
                      <div
                        className="w-[46%] text-white p-3 flex flex-col items-center justify-center text-center"
                        style={{ backgroundColor: coupon.leftBg }}
                      >
                        <span className="text-xl leading-none mb-0.5">{coupon.emoji}</span>
                        <p className="text-xs font-extrabold leading-tight">{coupon.storeTitle}</p>
                        <p className="text-[10px] text-gray-300 font-semibold mt-0.5">
                          {coupon.storeSub}
                        </p>
                      </div>
                      <div className="w-[10px] bg-[#D92027] ticket-dots-line shrink-0" />
                      <div className="flex-1 bg-[#D92027] text-white p-3 flex flex-col items-center justify-center text-center">
                        <p className="text-2xl font-extrabold leading-none tabular-nums">
                          {coupon.discountLabel}{' '}
                          <span className="text-xs">{coupon.discountSuffix}</span>
                        </p>
                        <span className="mt-1.5 bg-[#FACC15] text-gray-950 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          {coupon.conditionLabel}
                        </span>
                      </div>
                    </div>

                    <div className="p-4">
                      <p className="text-xs text-[var(--saboro-muted)] leading-relaxed">{coupon.description}</p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(coupon.code, `Código ${coupon.code} copiado!`)
                          }
                          className="px-3 py-2 rounded-xl bg-[var(--saboro-surface-alt)] hover:brightness-95 text-xs font-extrabold text-[var(--saboro-text)] transition"
                        >
                          Código: {coupon.code}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleActivateCoupon(coupon.id, e.clientX, e.clientY)}
                          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                            isActive
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[var(--saboro-red)] hover:brightness-95 text-white'
                          }`}
                        >
                          {isActive ? '✓ Ativo' : 'Ativar Cupom'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================== TELA 4: PEDIDOS ======================== */}
        {activeTab === 'pedidos' && (
          <div className="px-4 pt-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h1 className="text-2xl font-extrabold text-[var(--saboro-text)]">Meus Pedidos</h1>
              {cartQty > 0 && (
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(true)}
                  className="px-3.5 py-2 rounded-full bg-[var(--saboro-red)] text-white text-xs font-extrabold shadow-sm active:scale-95 transition tabular-nums shrink-0"
                >
                  🛍️ Abrir Sacola ({cartQty})
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--saboro-muted)] font-medium mb-4">
              Acompanhe seus pedidos enviados pelo WhatsApp em tempo real
            </p>

            {orders.length === 0 ? (
              <div className="bg-[var(--saboro-surface)] rounded-3xl p-8 text-center border border-[var(--saboro-border)]">
                <p className="text-sm font-extrabold text-[var(--saboro-text)]">Nenhum pedido ainda</p>
                <p className="text-xs text-[var(--saboro-muted)] mt-1">
                  Escolha um restaurante na aba Início para fazer seu primeiro pedido.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {orders.map((order) => {
                  const statusLabels: Record<OrderStatus, string> = {
                    recebido: 'Pedido recebido',
                    preparo: 'PIX Confirmado • Em preparo',
                    entrega: 'Saiu para entrega',
                    entregue: 'Pedido entregue',
                    recusado: 'Pedido recusado',
                  };
                  const steps: OrderStatus[] = ['recebido', 'preparo', 'entrega', 'entregue'];
                  const isRefused = order.status === 'recusado';
                  const currentStepIdx = isRefused ? -1 : steps.indexOf(order.status);

                  return (
                    <div
                      key={order.id}
                      className="bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-sm border border-[var(--saboro-border)]"
                    >
                      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--saboro-border)]">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[var(--saboro-text)] truncate">
                            {order.restaurantName}
                          </p>
                          <p className="text-[11px] text-[var(--saboro-muted)] font-medium tabular-nums">
                            Pedido #{order.id} · {order.createdAt}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold whitespace-nowrap shrink-0 ${
                            isRefused
                              ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                              : order.status === 'entregue'
                                ? 'bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)]'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {statusLabels[order.status]}
                        </span>
                      </div>

                      {/* Barra de Progresso */}
                      {!isRefused && (
                        <div className="grid grid-cols-4 gap-1.5 my-3">
                          {steps.map((step, i) => (
                            <div
                              key={step}
                              className={`h-1.5 rounded-full transition-colors ${
                                i <= currentStepIdx ? 'bg-[var(--saboro-red)]' : 'bg-[var(--saboro-border)]'
                              }`}
                            />
                          ))}
                        </div>
                      )}

                      <div className="space-y-1 text-xs text-[var(--saboro-text)]">
                        {order.items.map((it) => (
                          <p key={it.id} className="font-semibold tabular-nums">
                            {it.qty}x {it.name}
                          </p>
                        ))}
                      </div>

                      <div className="mt-3 pt-3 border-t border-[var(--saboro-border)] flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-xs tabular-nums">
                          <span className="text-[var(--saboro-muted)]">Total: </span>
                          <span className="font-extrabold text-[var(--saboro-text)]">
                            {formatBRL(order.total)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleOpenTrackOrder(order.id)}
                            className="px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 hover:bg-orange-100 dark:hover:bg-orange-950/70 text-[#EA580C] dark:text-orange-300 text-[11px] font-extrabold transition"
                          >
                            📍 Acompanhar
                          </button>
                          <a
                            href={order.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-[#25D366] text-white text-[11px] font-extrabold"
                          >
                            WhatsApp
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================== TELA 5: PERFIL ======================== */}
        {activeTab === 'perfil' && (
          <div className="px-4 pt-4">
            <div className="bg-[var(--saboro-surface)] rounded-3xl p-5 shadow-sm border border-[var(--saboro-border)] flex items-center gap-4">
              <AvatarBadge avatarId={customerAvatarId} size="lg" />
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold text-[var(--saboro-text)] truncate">
                  {authUser?.displayName || authUser?.email?.split('@')[0] || 'Cliente Saborô'}
                </h1>
                <p className="text-xs text-[var(--saboro-muted)] font-medium">
                  {currentNeighborhood.cityState} · {currentNeighborhood.label}
                </p>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold select-none">
                  Cliente Saborô
                </span>
              </div>
            </div>

            <div className="mt-4">
              <SeletorAvatarPerfil
                userId={authUser?.uid}
                avatarAtual={customerAvatarId}
                onSalvar={setCustomerAvatarId}
                onErro={showToast}
              />
            </div>

            {/* Aparência / Tema do App */}
            <section
              aria-label="Aparência do aplicativo"
              className="mt-4 bg-[var(--saboro-surface)] rounded-2xl p-4 shadow-sm border border-[var(--saboro-border)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-extrabold text-[var(--saboro-text)] text-sm">Aparência</h2>
                  <p className="text-[11px] text-[var(--saboro-muted)]">
                    Escolha entre o tema claro Saborô ou modo escuro
                  </p>
                </div>
              </div>

              <div
                role="radiogroup"
                aria-label="Tema do aplicativo"
                className="grid grid-cols-3 gap-1.5 bg-[var(--saboro-surface-alt)] p-1 rounded-2xl border border-[var(--saboro-border)]"
              >
                {[
                  { id: 'light' as ThemeMode, label: 'Claro', icon: Sun },
                  { id: 'dark' as ThemeMode, label: 'Escuro', icon: Moon },
                  { id: 'system' as ThemeMode, label: 'Automático', icon: Monitor },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = themeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setThemeMode(opt.id);
                        showToast(
                          opt.id === 'light'
                            ? 'Tema Claro Saborô ativado.'
                            : opt.id === 'dark'
                              ? 'Tema Escuro ativado.'
                              : 'Tema Automático (sistema) ativado.'
                        );
                      }}
                      className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
                        active
                          ? 'bg-[var(--saboro-red)] text-white shadow-sm'
                          : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="mt-4 bg-[var(--saboro-surface)] rounded-3xl overflow-hidden shadow-sm border border-[var(--saboro-border)] divide-y divide-[var(--saboro-border)]">
              <button
                type="button"
                onClick={() => setIsNeighborhoodModalOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[var(--saboro-surface-alt)] transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">📍</span>
                  <div>
                    <p className="text-sm font-bold text-[var(--saboro-text)]">Endereços de entrega</p>
                    <p className="text-xs text-[var(--saboro-muted)]">
                      Bairro atual: {currentNeighborhood.label}
                    </p>
                  </div>
                </div>
                <span className="text-[var(--saboro-muted)] font-bold">&gt;</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCouponsPopupOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[var(--saboro-surface-alt)] transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">🎟️</span>
                  <div>
                    <p className="text-sm font-bold text-[var(--saboro-text)]">Abrir Pop-up de Cupons</p>
                    <p className="text-xs text-[var(--saboro-muted)]">Visualizar promoções relâmpago</p>
                  </div>
                </div>
                <span className="text-[var(--saboro-muted)] font-bold">&gt;</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pedidos')}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[var(--saboro-surface-alt)] transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">🧾</span>
                  <div>
                    <p className="text-sm font-bold text-[var(--saboro-text)]">Histórico de pedidos</p>
                    <p className="text-xs text-[var(--saboro-muted)] tabular-nums">
                      {orders.length} pedido(s) registrados
                    </p>
                  </div>
                </div>
                <span className="text-[var(--saboro-muted)] font-bold">&gt;</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSplash(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[var(--saboro-surface-alt)] transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">✨</span>
                  <div>
                    <p className="text-sm font-bold text-[var(--saboro-text)]">Tela de abertura (Splash)</p>
                    <p className="text-xs text-[var(--saboro-muted)]">Reproduzir animação inicial do Saborô.</p>
                  </div>
                </div>
                <span className="text-[var(--saboro-muted)] font-bold">&gt;</span>
              </button>

              <PWAInstallMenuRow onToast={showToast} />

              <button
                type="button"
                onClick={() =>
                  authUser ? void handleGoogleSignOut() : void handleGoogleSignIn()
                }
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[var(--saboro-surface-alt)] transition"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">☁️</span>
                  <div>
                    <p className="text-sm font-bold text-[var(--saboro-text)]">
                      {authUser ? 'Conta Google Conectada' : 'Conectar Conta Google'}
                    </p>
                    <p className="text-xs text-[var(--saboro-muted)] truncate max-w-[220px]">
                      {authUser
                        ? `${authUser.email} (toque para sair)`
                        : 'Sincronize pedidos na nuvem em tempo real'}
                    </p>
                  </div>
                </div>
                <span className="text-[var(--saboro-muted)] font-bold">&gt;</span>
              </button>
            </div>

            <div className="mt-6 pb-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setPortalFocus('choice');
                  if (typeof window !== 'undefined') {
                    window.history.pushState({}, '', '/#/gestao');
                  }
                }}
                className="text-xs font-semibold text-[var(--saboro-muted)] hover:text-[var(--saboro-red)] underline underline-offset-4 transition py-2 px-3"
              >
                Área do Parceiro / Gestão
              </button>
            </div>
          </div>
        )}
      </main>

      {activeTab === 'inicio' && !isCheckoutOpen && !openMenuRestaurantId && (
        <BotaoFomeAgora
          aberto={isTurboModalOpen}
          quantidadeLojas={turboStoresCount}
          onAbrirPopup={() => setIsTurboModalOpen(true)}
        />
      )}

      {/* Barra de Navegação Inferior Fixa */}
      <nav
        aria-label="Navegação principal"
        className="fixed bottom-0 md:bottom-3 left-1/2 -translate-x-1/2 w-full max-w-[480px] md:max-w-xl z-40 bg-[var(--saboro-surface)]/95 backdrop-blur-md border-t md:border border-[var(--saboro-border)] md:rounded-3xl shadow-[0_-6px_24px_rgba(15,23,42,0.07)] pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="grid grid-cols-5 items-end h-[74px] pb-2 px-1">
          {/* 1. Início */}
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'inicio' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
            </svg>
            <span className={`text-[11px] leading-none ${activeTab === 'inicio' ? 'font-extrabold' : 'font-bold'}`}>
              Início
            </span>
          </button>

          {/* 2. Buscar */}
          <button
            type="button"
            onClick={() => setActiveTab('buscar')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'buscar' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
            </svg>
            <span className={`text-[11px] leading-none ${activeTab === 'buscar' ? 'font-extrabold' : 'font-bold'}`}>
              Buscar
            </span>
          </button>

          {/* 3. Botão Central Elevado 'Cupons' */}
          <div className="flex flex-col items-center justify-end relative h-full">
            <div className="relative w-16 h-[47px] flex items-start justify-center shrink-0">
              
              <button
                type="button"
                onClick={handleCenterCouponsClick}
                aria-label="Abrir Cupons"
                className={`center-coupon-btn w-16 h-16 aspect-square rounded-full shrink-0 overflow-hidden text-white focus:outline-none ${
                  couponBtnBouncing ? 'animate-elastic' : ''
                }`}
              >
                <span className="center-coupon-shimmer" />
                <svg className="w-7 h-7 relative z-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                  />
                </svg>
              </button>
              {activeCoupon && (
                <span className="absolute -top-5 -right-1 z-[43] bg-emerald-500 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full border-2 border-[var(--saboro-surface)] shadow">
                  ON
                </span>
              )}
            </div>
            <span className="text-[11px] leading-none font-extrabold text-[var(--saboro-red)] mt-1">Cupons</span>
          </div>

          {/* 4. Pedidos (abre Sacola & Pagamento diretamente quando há itens na sacola) */}
          <button
            type="button"
            onClick={() => {
              if (cartQty > 0) {
                setIsCheckoutOpen(true);
              } else {
                setActiveTab('pedidos');
              }
            }}
            aria-label={cartQty > 0 ? `Abrir Sacola (${cartQty})` : 'Meus Pedidos'}
            className={`relative flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'pedidos' || isCheckoutOpen
                ? 'text-[var(--saboro-red)]'
                : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <div className="relative">
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
              {pedidosBadgeCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--saboro-red)] text-white text-[10px] font-extrabold flex items-center justify-center shadow tabular-nums">
                  {pedidosBadgeCount > 99 ? '99+' : pedidosBadgeCount}
                </span>
              )}
            </div>
            <span className={`text-[11px] ${activeTab === 'pedidos' || isCheckoutOpen ? 'font-extrabold' : 'font-bold'}`}>
              Pedidos
            </span>
          </button>

          {/* 5. Perfil */}
          <button
            type="button"
            onClick={() => setActiveTab('perfil')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'perfil' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
              />
            </svg>
            <span className={`text-[11px] ${activeTab === 'perfil' ? 'font-extrabold' : 'font-bold'}`}>
              Perfil
            </span>
          </button>
        </div>
      </nav>

      {/* Pop-up Central de Cupons */}
      <CouponsPopupModal
        isOpen={isCouponsPopupOpen}
        coupons={coupons}
        activeCouponId={activeCouponId}
        onClose={() => setIsCouponsPopupOpen(false)}
        onActivateCoupon={handleActivateCoupon}
        onViewAllCoupons={() => setActiveTab('cupons')}
      />

      {/* Modal Seletor de Bairros */}
      {isNeighborhoodModalOpen && (
        <div
          onClick={() => setIsNeighborhoodModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Selecionar bairro"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] bg-white dark:bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-3xl p-5 shadow-2xl max-h-[82vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="shrink-0">
              <h3 className="text-lg font-extrabold text-[var(--saboro-text)] mb-1">Onde vamos entregar?</h3>
              <p className="text-xs text-[var(--saboro-muted)] mb-3.5">
                Selecione seu bairro em Balsas ou Riachão - MA
              </p>
              <div className="flex items-center gap-2 mb-4" role="tablist" aria-label="Filtrar cidade">
                {(['Balsas - MA', 'Riachão - MA'] as const).map((city) => {
                  const isActive = neighborhoodCityFilter === city;
                  return (
                    <button
                      key={city}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setNeighborhoodCityFilter(city)}
                      className={`flex-1 py-2 px-3.5 rounded-full text-xs font-extrabold transition ${
                        isActive
                          ? 'bg-[var(--saboro-red)] text-white shadow-sm'
                          : 'bg-[var(--saboro-surface-alt)] text-[var(--saboro-text)] border border-[var(--saboro-border)] hover:border-[var(--saboro-red)]/40'
                      }`}
                    >
                      {city}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-4 overflow-y-auto overscroll-contain scroll-smooth no-scrollbar pr-0.5 pb-4">
              {filteredNeighborhoodGroups.map(([cityState, items]) => (
                <div key={cityState} className="space-y-2">
                  <p className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--saboro-muted)]">
                    {cityState}
                  </p>
                  <div className="space-y-2">
                    {items.map((n) => {
                      const isSelected = n.id === selectedNeighborhoodId && hasChosenNeighborhood;
                      const shortName = extractNeighborhoodShortName(n.label);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setSelectedNeighborhoodId(n.id);
                            setHasChosenNeighborhood(true);
                            setIsNeighborhoodModalOpen(false);
                            showToast(`Entrega definida para ${shortName} (${cityState})`);
                          }}
                          className={`w-full p-3.5 rounded-2xl text-left flex items-center justify-between font-bold text-sm transition ${
                            isSelected
                              ? 'bg-red-50 dark:bg-red-950/40 border border-[var(--saboro-red)]/35 text-[var(--saboro-red)]'
                              : 'bg-[var(--saboro-surface-alt)] hover:bg-red-50/70 dark:hover:bg-red-950/25 text-[var(--saboro-text)]'
                          }`}
                        >
                          <span className="truncate">📍 {shortName}</span>
                          <span
                            className={`text-xs font-extrabold shrink-0 ${
                              isSelected ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)]'
                            }`}
                          >
                            {isSelected ? 'Selecionado ✓' : 'Selecionar'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Notificações */}
      {isNotificationsOpen && (
        <div
          onClick={() => setIsNotificationsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Notificações"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] bg-white dark:bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-3xl p-5 shadow-2xl max-h-[82vh] overflow-y-auto no-scrollbar animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-extrabold text-[var(--saboro-text)]">Notificações</h3>
              {unreadNotifCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
                  }
                  className="text-xs font-extrabold text-[var(--saboro-red)]"
                >
                  Marcar lidas
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {notifications.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => {
                    setNotifications((prev) =>
                      prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
                    );
                    setIsNotificationsOpen(false);
                    if (notif.actionTab) setActiveTab(notif.actionTab);
                  }}
                  className={`w-full p-3.5 rounded-2xl text-left border transition ${
                    notif.unread
                      ? 'bg-red-50/50 dark:bg-red-950/35 border-red-200/70 dark:border-red-900/50'
                      : 'bg-[var(--saboro-surface-alt)] border-[var(--saboro-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[var(--saboro-text)]">{notif.title}</p>
                    <span className="text-[10px] font-semibold text-[var(--saboro-muted)] shrink-0">
                      {notif.time}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--saboro-muted)] mt-1 leading-relaxed">{notif.body}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Cardápio Rápido do Restaurante */}
      <RestaurantMenuSheet
        restaurant={activeMenuRestaurant}
        cart={cart}
        effectiveDeliveryFee={
          activeMenuRestaurant
            ? getEffectiveDeliveryFee(activeMenuRestaurant, currentNeighborhood)
            : undefined
        }
        onClose={() => setOpenMenuRestaurantId(null)}
        onAddItem={handleAddItemToCart}
        onUpdateQty={handleUpdateCartQty}
        onOpenCheckout={() => setIsCheckoutOpen(true)}
      />

      {/* Tela Dedicada de Checkout -> WhatsApp */}
      <CheckoutOverlay
        isOpen={isCheckoutOpen}
        cart={cart}
        stores={stores}
        coupons={coupons}
        neighborhood={currentNeighborhood}
        hasChosenNeighborhood={hasChosenNeighborhood}
        activeCoupon={activeCoupon}
        onClose={() => setIsCheckoutOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onOpenNeighborhoodModal={() => setIsNeighborhoodModalOpen(true)}
        onOpenCouponsTab={() => setActiveTab('cupons')}
        onCopyText={handleCopyText}
        onOrderConfirmed={handleOrderConfirmed}
        onGoToOrders={() => setActiveTab('pedidos')}
        onToast={showToast}
      />

      {/* Pop-up Exclusivo de Entrega Turbo (até 20 min) */}
      <EntregaTurboModal
        isOpen={isTurboModalOpen}
        stores={stores.map((store) => ({ ...store, turboDelivery: activeBoosts.some((boost) => boost.lojaId === store.id && boost.tipo === 'fome_20m' && boost.aprovadoPorMaster === true && boost.status === 'ativo' && boost.dataInicio.toMillis() <= campaignClock && campaignClock < boost.dataExpiracao.toMillis()) }))}
        currentNeighborhood={currentNeighborhood}
        hasChosenNeighborhood={hasChosenNeighborhood}
        onClose={() => setIsTurboModalOpen(false)}
        onSelectRestaurant={(restaurantId) => setOpenMenuRestaurantId(restaurantId)}
      />

      {/* Splash Screen Inicial */}
      <SplashScreen visible={showSplash} onFinish={() => setShowSplash(false)} />
    </div>
      )}
    </>
  );
}
