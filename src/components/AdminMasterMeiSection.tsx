import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  CheckCircle2,
  Clock,
  History,
  Image as ImageIcon,
  Layers,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  appendMeiAuditLogFirestore,
  isVerifiedAdminUser,
  MeiAuditLogDoc,
  MeiStoreQuotaDoc,
  saveMeiStoreQuotaFirestore,
  setStoreStatusFirestore,
  subscribeAllMeiQuotas,
  subscribeMeiAuditLogs,
  updateStoreMeiInfoFirestore,
} from '../firebase';
import type { CategoryKey, Restaurant } from '../types/saboro';
import { StoreAvatarBadge } from './StoreAvatarBadge';

interface AdminMasterMeiSectionProps {
  stores: Restaurant[];
  setStores: React.Dispatch<React.SetStateAction<Restaurant[]>>;
  activeCities: string[];
  authUser: User | null;
  onToast: (msg: string) => void;
}

type MeiFilterKey =
  | 'todos'
  | 'ativo'
  | 'desativado'
  | 'mei_gratis'
  | 'com_story'
  | 'com_destaque'
  | 'com_banner';

type SlotFieldKey = 'slotStory' | 'slotHighlight' | 'slotBanner';

interface SlotDefinition {
  key: SlotFieldKey;
  title: string;
  position: string;
  icon: React.FC<{ className?: string }>;
}

const SLOT_DEFINITIONS: SlotDefinition[] = [
  {
    key: 'slotStory',
    title: 'MEU STORY',
    position: 'Topo da Home',
    icon: Sparkles,
  },
  {
    key: 'slotHighlight',
    title: 'MEU DESTAQUE',
    position: 'Em Alta Agora',
    icon: Layers,
  },
  {
    key: 'slotBanner',
    title: 'MEU BANNER NO APP',
    position: 'Banner Principal',
    icon: ImageIcon,
  },
];

const CATEGORY_OPTIONS: Exclude<CategoryKey, 'Todos'>[] = [
  'Lanches',
  'Pizzas',
  'Restaurantes',
  'Bebidas',
];

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addFiveCalendarMonths(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1 + 5, d);
  // Evita pular de mês em dias 29/30/31 (ex.: 31/09 -> último dia de fevereiro)
  if (target.getDate() !== d) {
    target.setDate(0);
  }
  const ny = target.getFullYear();
  const nm = String(target.getMonth() + 1).padStart(2, '0');
  const nd = String(target.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function formatDateBR(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '—';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function formatDateTimeBR(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isFreePlanCurrentlyActive(quota: MeiStoreQuotaDoc, todayStr: string): boolean {
  if (!quota.freePlanEnabled) return false;
  if (!quota.freePlanEndDate) return true;
  return quota.freePlanEndDate >= todayStr;
}

function getDefaultNeighborhoodForStore(store: Restaurant): string {
  const firstFee = store.neighborhoodFees?.[0]?.neighborhood?.trim();
  if (firstFee) return firstFee;
  return 'Centro';
}

function buildEffectiveQuota(
  store: Restaurant,
  remote?: MeiStoreQuotaDoc
): MeiStoreQuotaDoc {
  const isBlocked = Boolean(store.bloqueada);
  return {
    storeId: store.id,
    storeName: store.name,
    city: remote?.city || store.city || 'Redenção - PA',
    category: remote?.category || store.category || 'Restaurantes',
    neighborhood: remote?.neighborhood || getDefaultNeighborhoodForStore(store),
    isMei: remote ? remote.isMei : true,
    active: remote ? remote.active && !isBlocked : !isBlocked,
    freePlanEnabled: remote?.freePlanEnabled ?? false,
    freePlanStartDate: remote?.freePlanStartDate || '',
    freePlanEndDate: remote?.freePlanEndDate || '',
    slotStory: remote?.slotStory === 1 ? 1 : 0,
    slotHighlight: remote?.slotHighlight === 1 ? 1 : 0,
    slotBanner: remote?.slotBanner === 1 ? 1 : 0,
    updatedAt: remote?.updatedAt || '',
    updatedByEmail: remote?.updatedByEmail || '',
  };
}

interface EditMeiDraft {
  storeId: string;
  storeName: string;
  category: Exclude<CategoryKey, 'Todos'>;
  city: string;
  neighborhood: string;
  isMei: boolean;
  active: boolean;
  freePlanEnabled: boolean;
  freePlanStartDate: string;
  freePlanEndDate: string;
  slotStory: 0 | 1;
  slotHighlight: 0 | 1;
  slotBanner: 0 | 1;
}

export const AdminMasterMeiSection: React.FC<AdminMasterMeiSectionProps> = ({
  stores,
  setStores,
  activeCities,
  authUser,
  onToast,
}) => {
  const isAdmin = isVerifiedAdminUser(authUser);
  const [quotasMap, setQuotasMap] = useState<Record<string, MeiStoreQuotaDoc>>({});
  const [auditLogs, setAuditLogs] = useState<MeiAuditLogDoc[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<MeiFilterKey>('todos');
  const [savingStoreId, setSavingStoreId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditMeiDraft | null>(null);
  const [savingModal, setSavingModal] = useState(false);

  const todayStr = getTodayDateInput();

  useEffect(() => {
    if (!isAdmin) {
      setLoadingCloud(false);
      return;
    }
    setLoadingCloud(true);
    const unsubQuotas = subscribeAllMeiQuotas(
      (map) => {
        setQuotasMap(map);
        setLoadingCloud(false);
      },
      () => setLoadingCloud(false)
    );
    const unsubLogs = subscribeMeiAuditLogs((logs) => {
      setAuditLogs(logs);
    });
    return () => {
      unsubQuotas();
      unsubLogs();
    };
  }, [isAdmin]);

  const rows = useMemo(() => {
    return stores.map((store) => {
      const quota = buildEffectiveQuota(store, quotasMap[store.id]);
      return { store, quota };
    });
  }, [stores, quotasMap]);

  const kpis = useMemo(() => {
    let totalMeis = 0;
    let meiFreeActive = 0;
    let activeStores = 0;
    let inactiveStores = 0;
    let usedStories = 0;
    let usedHighlights = 0;
    let usedBanners = 0;

    rows.forEach(({ quota }) => {
      if (quota.isMei) totalMeis += 1;
      if (quota.isMei && isFreePlanCurrentlyActive(quota, todayStr)) {
        meiFreeActive += 1;
      }
      if (quota.active) activeStores += 1;
      else inactiveStores += 1;
      usedStories += quota.slotStory;
      usedHighlights += quota.slotHighlight;
      usedBanners += quota.slotBanner;
    });

    return {
      totalMeis,
      meiFreeActive,
      activeStores,
      inactiveStores,
      usedStories,
      usedHighlights,
      usedBanners,
      totalSlotsUsed: usedStories + usedHighlights + usedBanners,
    };
  }, [rows, todayStr]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter(({ store, quota }) => {
      if (q) {
        const hay = `${store.name} ${quota.category} ${quota.neighborhood} ${quota.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      switch (activeFilter) {
        case 'ativo':
          return quota.active;
        case 'desativado':
          return !quota.active;
        case 'mei_gratis':
          return quota.isMei && isFreePlanCurrentlyActive(quota, todayStr);
        case 'com_story':
          return quota.slotStory === 1;
        case 'com_destaque':
          return quota.slotHighlight === 1;
        case 'com_banner':
          return quota.slotBanner === 1;
        default:
          return true;
      }
    });
  }, [rows, searchQuery, activeFilter, todayStr]);

  const handleQuickToggleActive = async (store: Restaurant, currentQuota: MeiStoreQuotaDoc) => {
    if (!isAdmin) {
      onToast('Conecte sua conta Google Admin Master para alterar lojas.');
      return;
    }
    const nextActive = !currentQuota.active;
    const nextBlocked = !nextActive;
    setSavingStoreId(store.id);

    setStores((prev) =>
      prev.map((s) =>
        s.id === store.id
          ? { ...s, bloqueada: nextBlocked, isOpen: nextBlocked ? false : s.isOpen }
          : s
      )
    );

    const statusOk = await setStoreStatusFirestore(
      store.id,
      { bloqueada: nextBlocked, ...(nextBlocked ? { aberta: false } : {}) },
      store.isOpen,
      Boolean(store.bloqueada)
    ).catch(() => false);

    const quotaRes = await saveMeiStoreQuotaFirestore({
      ...currentQuota,
      storeId: store.id,
      storeName: store.name,
      active: nextActive,
    });

    if (quotaRes.ok) {
      await appendMeiAuditLogFirestore({
        storeId: store.id,
        storeName: store.name,
        message: `${store.name}: ${nextActive ? 'Ativada' : 'Desativada'}`,
      });
      onToast(
        nextActive
          ? `${store.name} ativada e salva na nuvem.`
          : `${store.name} desativada e registrada no histórico.`
      );
    } else if (!statusOk) {
      onToast(quotaRes.error || 'Não foi possível atualizar o status da loja.');
    } else {
      onToast(quotaRes.error || 'Status alterado, mas falhou ao gravar cota MEI.');
    }

    setSavingStoreId(null);
  };

  const handleQuickToggleSlot = async (
    store: Restaurant,
    currentQuota: MeiStoreQuotaDoc,
    slotDef: SlotDefinition
  ) => {
    if (!isAdmin) {
      onToast('Conecte sua conta Google Admin Master para alterar cotas.');
      return;
    }
    const oldValue = currentQuota[slotDef.key];
    const nextValue: 0 | 1 = oldValue === 1 ? 0 : 1;
    setSavingStoreId(store.id);

    const res = await saveMeiStoreQuotaFirestore({
      ...currentQuota,
      storeId: store.id,
      storeName: store.name,
      [slotDef.key]: nextValue,
    });

    if (res.ok) {
      await appendMeiAuditLogFirestore({
        storeId: store.id,
        storeName: store.name,
        message: `${store.name}: ${slotDef.title} alterado de ${oldValue}/1 para ${nextValue}/1`,
      });
      onToast(`${store.name}: ${slotDef.title} atualizado para ${nextValue}/1.`);
    } else {
      onToast(res.error || 'Não foi possível salvar a cota.');
    }
    setSavingStoreId(null);
  };

  const openEditModal = (store: Restaurant, quota: MeiStoreQuotaDoc) => {
    const validCat: Exclude<CategoryKey, 'Todos'> =
      quota.category === 'Lanches' ||
      quota.category === 'Pizzas' ||
      quota.category === 'Restaurantes' ||
      quota.category === 'Bebidas'
        ? quota.category
        : 'Restaurantes';
    const start = quota.freePlanStartDate || todayStr;
    const end = quota.freePlanEndDate || addFiveCalendarMonths(start);
    setEditDraft({
      storeId: store.id,
      storeName: store.name,
      category: validCat,
      city: quota.city || 'Redenção - PA',
      neighborhood: quota.neighborhood || getDefaultNeighborhoodForStore(store),
      isMei: quota.isMei,
      active: quota.active,
      freePlanEnabled: quota.freePlanEnabled,
      freePlanStartDate: start,
      freePlanEndDate: end,
      slotStory: quota.slotStory,
      slotHighlight: quota.slotHighlight,
      slotBanner: quota.slotBanner,
    });
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft || !isAdmin) return;
    const originalStore = stores.find((s) => s.id === editDraft.storeId);
    if (!originalStore) return;
    const prevQuota = buildEffectiveQuota(originalStore, quotasMap[originalStore.id]);
    const cleanName = editDraft.storeName.trim() || originalStore.name;
    const cleanNeighborhood = editDraft.neighborhood.trim() || 'Centro';
    const cleanCity = editDraft.city.trim() || 'Redenção - PA';
    const startDate = editDraft.freePlanEnabled
      ? editDraft.freePlanStartDate || todayStr
      : editDraft.freePlanStartDate;
    const endDate = editDraft.freePlanEnabled
      ? addFiveCalendarMonths(startDate)
      : editDraft.freePlanEndDate;

    setSavingModal(true);

    const quotaRes = await saveMeiStoreQuotaFirestore({
      storeId: originalStore.id,
      storeName: cleanName,
      city: cleanCity,
      category: editDraft.category,
      neighborhood: cleanNeighborhood,
      isMei: editDraft.isMei,
      active: editDraft.active,
      freePlanEnabled: editDraft.freePlanEnabled,
      freePlanStartDate: startDate,
      freePlanEndDate: endDate,
      slotStory: editDraft.slotStory,
      slotHighlight: editDraft.slotHighlight,
      slotBanner: editDraft.slotBanner,
    });

    if (!quotaRes.ok) {
      onToast(quotaRes.error || 'Erro ao salvar alterações do MEI.');
      setSavingModal(false);
      return;
    }

    const nextBlocked = !editDraft.active;
    const storePatchChanged =
      cleanName !== originalStore.name ||
      editDraft.category !== originalStore.category ||
      cleanCity !== originalStore.city ||
      nextBlocked !== Boolean(originalStore.bloqueada);

    if (storePatchChanged) {
      const parts = cleanName.split(' ');
      setStores((prev) =>
        prev.map((s) =>
          s.id === originalStore.id
            ? {
                ...s,
                name: cleanName,
                displayPart1: parts[0] || cleanName,
                displayPart2: parts.slice(1).join(' ') || cleanCity.split(' - ')[0],
                category: editDraft.category,
                city: cleanCity,
                bloqueada: nextBlocked,
                isOpen: nextBlocked ? false : s.isOpen,
              }
            : s
        )
      );
      await updateStoreMeiInfoFirestore(originalStore.id, {
        nome: cleanName,
        categoria: editDraft.category,
        cidade: cleanCity,
        bloqueada: nextBlocked,
      });
      if (nextBlocked !== Boolean(originalStore.bloqueada)) {
        await setStoreStatusFirestore(
          originalStore.id,
          { bloqueada: nextBlocked, ...(nextBlocked ? { aberta: false } : {}) },
          originalStore.isOpen,
          Boolean(originalStore.bloqueada)
        ).catch(() => false);
      }
    }

    // Registrar alterações detalhadas no histórico de auditoria
    const changes: string[] = [];
    if (prevQuota.active !== editDraft.active) {
      changes.push(editDraft.active ? 'Ativada' : 'Desativada');
    }
    if (prevQuota.storeName !== cleanName) {
      changes.push(`Nome alterado para "${cleanName}"`);
    }
    if (prevQuota.category !== editDraft.category) {
      changes.push(`Categoria alterada para ${editDraft.category}`);
    }
    if (prevQuota.neighborhood !== cleanNeighborhood) {
      changes.push(`Bairro alterado para ${cleanNeighborhood}`);
    }
    if (prevQuota.isMei !== editDraft.isMei) {
      changes.push(editDraft.isMei ? 'Marcada como MEI' : 'Removida da lista MEI');
    }
    if (prevQuota.freePlanEnabled !== editDraft.freePlanEnabled) {
      changes.push(
        editDraft.freePlanEnabled
          ? `MEI 5 meses grátis ativado (até ${formatDateBR(endDate)})`
          : 'MEI 5 meses grátis desativado'
      );
    } else if (
      editDraft.freePlanEnabled &&
      prevQuota.freePlanStartDate !== startDate
    ) {
      changes.push(
        `MEI 5 meses grátis renovado (${formatDateBR(startDate)} a ${formatDateBR(endDate)})`
      );
    }
    SLOT_DEFINITIONS.forEach((slot) => {
      const oldV = prevQuota[slot.key];
      const newV = editDraft[slot.key];
      if (oldV !== newV) {
        changes.push(`${slot.title} alterado de ${oldV}/1 para ${newV}/1`);
      }
    });

    if (changes.length > 0) {
      for (const msg of changes) {
        await appendMeiAuditLogFirestore({
          storeId: originalStore.id,
          storeName: cleanName,
          message: `${cleanName}: ${msg}`,
        });
      }
    } else {
      await appendMeiAuditLogFirestore({
        storeId: originalStore.id,
        storeName: cleanName,
        message: `${cleanName}: Cadastro MEI revisado e salvo`,
      });
    }

    onToast(`${cleanName} atualizado com sucesso na nuvem!`);
    setSavingModal(false);
    setEditDraft(null);
  };

  const filterChips: { key: MeiFilterKey; label: string }[] = [
    { key: 'todos', label: 'Todos' },
    { key: 'ativo', label: 'Ativo' },
    { key: 'desativado', label: 'Desativado' },
    { key: 'mei_gratis', label: 'MEI 5 Meses Grátis' },
    { key: 'com_story', label: 'Com Story (1/1)' },
    { key: 'com_destaque', label: 'Com Destaque (1/1)' },
    { key: 'com_banner', label: 'Com Banner (1/1)' },
  ];

  const cityChoices = useMemo(() => {
    const base = new Set(['Redenção - PA', ...activeCities]);
    if (editDraft?.city) base.add(editDraft.city);
    return Array.from(base);
  }, [activeCities, editDraft?.city]);

  return (
    <section className="space-y-5 bg-[#F8F8F9] rounded-3xl p-3 sm:p-5 border border-[#ECECEF]">
      {/* Cabeçalho da seção */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#D92027]">
            Saborô. · Redenção–PA · &ldquo;Pediu. Saboreou. Chegou!&rdquo;
          </p>
          <h2 className="text-lg sm:text-xl font-black text-[#1F1713] mt-0.5">
            Gestão de MEIs &amp; Cotas de Destaque
          </h2>
          <p className="text-xs text-[#6E5C52] mt-0.5">
            Ative ou desative lojas, acompanhe o benefício de 5 meses grátis e controle os slots 0/1 ↔ 1/1 em tempo real na nuvem.
          </p>
        </div>
        {loadingCloud && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6E5C52]">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            Sincronizando…
          </span>
        )}
      </div>

      {/* 1. KPIs no topo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-white rounded-2xl p-4 border border-[#E6E6EA] shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#6E5C52]">Total de MEIs</span>
            <Store className="w-4 h-4 text-[#D92027]" />
          </div>
          <p className="text-2xl font-black text-[#1F1713] mt-1">{kpis.totalMeis}</p>
          <p className="text-[10px] font-semibold text-[#6E5C52] mt-0.5">
            de {stores.length} {stores.length === 1 ? 'loja' : 'lojas'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#E6E6EA] shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#6E5C52]">MEIs 5 Meses Grátis</span>
            <Calendar className="w-4 h-4 text-[#B45309]" />
          </div>
          <p className="text-2xl font-black text-[#B45309] mt-1">{kpis.meiFreeActive}</p>
          <p className="text-[10px] font-semibold text-[#6E5C52] mt-0.5">
            benefícios ativos agora
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#E6E6EA] shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#6E5C52]">Lojas Ativas / Desativadas</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-1">
            {kpis.activeStores}
            <span className="text-sm font-bold text-[#8E8E95] mx-1">/</span>
            <span className="text-lg text-[#D92027]">{kpis.inactiveStores}</span>
          </p>
          <p className="text-[10px] font-semibold text-[#6E5C52] mt-0.5">
            ativas vs. desativadas
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#E6E6EA] shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#6E5C52]">Slots Ocupados (1/1)</span>
            <Sparkles className="w-4 h-4 text-[#FFB52E]" />
          </div>
          <p className="text-2xl font-black text-[#1F1713] mt-1">{kpis.totalSlotsUsed}</p>
          <p className="text-[10px] font-bold text-[#6E5C52] mt-0.5">
            Story: {kpis.usedStories} · Dest.: {kpis.usedHighlights} · Banner: {kpis.usedBanners}
          </p>
        </div>
      </div>

      {/* 2. Busca e Filtros rápidos */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-[#E6E6EA] shadow-xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8E8E95] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome, categoria ou bairro (Redenção–PA)..."
            className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-[#F8F8F9] border border-[#E2E2E6] focus:border-[#D92027] text-xs sm:text-sm font-semibold text-[#1F1713] placeholder:text-[#8E8E95] outline-none transition"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {filterChips.map((chip) => {
            const selected = activeFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setActiveFilter(chip.key)}
                className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  selected
                    ? 'bg-[#D92027] text-white shadow-xs'
                    : 'bg-[#F8F8F9] border border-[#E2E2E6] text-[#4B4B52] hover:bg-[#EFEFF2]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Cards responsivos de MEIs e Empresas */}
      {filteredRows.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-[#E6E6EA] text-center">
          <p className="text-sm font-extrabold text-[#1F1713]">Nenhuma loja encontrada</p>
          <p className="text-xs text-[#6E5C52] mt-1">
            Ajuste a busca ou o filtro selecionado para ver os MEIs cadastrados.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {filteredRows.map(({ store, quota }) => {
            const isSaving = savingStoreId === store.id;
            const freeActive = quota.isMei && isFreePlanCurrentlyActive(quota, todayStr);

            return (
              <div
                key={store.id}
                className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E6E6EA] shadow-xs flex flex-col justify-between space-y-4"
              >
                {/* Cabeçalho do Card */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StoreAvatarBadge store={store} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm sm:text-base font-extrabold text-[#1F1713] truncate">
                            {store.name}
                          </h3>
                          {quota.isMei && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FFB52E]/25 text-[#7A4A00] text-[10px] font-black shrink-0">
                              MEI
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-[#6E5C52] truncate mt-0.5">
                          {quota.category} · {quota.neighborhood} · {quota.city}
                        </p>
                      </div>
                    </div>

                    {/* Toggle rápido Ativar / Desativar loja */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={quota.active}
                      aria-label={`${quota.active ? 'Desativar' : 'Ativar'} loja ${store.name}`}
                      disabled={isSaving}
                      onClick={() => void handleQuickToggleActive(store, quota)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-extrabold shrink-0 transition cursor-pointer disabled:opacity-60 ${
                        quota.active
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          quota.active ? 'bg-emerald-500' : 'bg-gray-400'
                        }`}
                      />
                      <span>{quota.active ? 'Ativo' : 'Desativado'}</span>
                    </button>
                  </div>

                  {/* Benefício MEI 5 meses grátis */}
                  <div
                    className={`rounded-2xl px-3 py-2 border flex items-center justify-between gap-2 text-[11px] ${
                      freeActive
                        ? 'bg-[#FFF8E7] border-[#FFB52E]/60 text-[#7A4A00]'
                        : 'bg-[#F8F8F9] border-[#E6E6EA] text-[#6E5C52]'
                    }`}
                  >
                    <span className="font-extrabold inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      {freeActive
                        ? 'MEI — 5 meses grátis ativo'
                        : 'MEI — 5 meses grátis inativo'}
                    </span>
                    <span className="font-bold tabular-nums shrink-0">
                      {quota.freePlanEnabled && quota.freePlanEndDate
                        ? `até ${formatDateBR(quota.freePlanEndDate)}`
                        : '—'}
                    </span>
                  </div>

                  {/* Bloco: Controle de Cotas de Destaque (0/1 ↔ 1/1) */}
                  <div className="space-y-2 pt-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#6E5C52]">
                      Controle de Cotas de Destaque
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {SLOT_DEFINITIONS.map((slot) => {
                        const Icon = slot.icon;
                        const isActiveSlot = quota[slot.key] === 1;
                        return (
                          <button
                            key={slot.key}
                            type="button"
                            disabled={isSaving}
                            onClick={() => void handleQuickToggleSlot(store, quota, slot)}
                            title={`Clique para alternar ${slot.title} (${slot.position})`}
                            className={`rounded-2xl p-2.5 border text-left transition cursor-pointer disabled:opacity-60 ${
                              isActiveSlot
                                ? 'bg-emerald-50/70 border-emerald-200 hover:bg-emerald-50'
                                : 'bg-[#F8F8F9] border-[#E2E2E6] hover:bg-[#EFEFF2]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <Icon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isActiveSlot ? 'text-emerald-700' : 'text-[#8E8E95]'
                                }`}
                              />
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                                  isActiveSlot
                                    ? 'bg-[#FFB52E] text-[#1F1713]'
                                    : 'bg-gray-200 text-gray-600'
                                }`}
                              >
                                {isActiveSlot ? '1/1' : '0/1'}
                              </span>
                            </div>
                            <p
                              className={`text-[10px] font-black mt-1.5 leading-tight ${
                                isActiveSlot ? 'text-[#1F1713]' : 'text-[#5A5A63]'
                              }`}
                            >
                              {slot.title}
                            </p>
                            <p className="text-[9px] font-semibold text-[#6E5C52] leading-tight mt-0.5">
                              {slot.position}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Rodapé do Card */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#ECECEF]">
                  <span className="text-[10px] font-semibold text-[#8E8E95] truncate tabular-nums">
                    {quota.updatedAt
                      ? `Atualizado em ${formatDateTimeBR(quota.updatedAt)}`
                      : 'Ainda não configurado'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditModal(store, quota)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#D92027] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Atualizar MEI</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Histórico / Auditoria */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E6E6EA] shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#D92027]" />
            <h3 className="text-sm sm:text-base font-black text-[#1F1713]">
              Histórico e Auditoria
            </h3>
          </div>
          <span className="text-[11px] font-bold text-[#6E5C52] tabular-nums">
            {auditLogs.length} {auditLogs.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-[#6E5C52] bg-[#F8F8F9] rounded-2xl px-3.5 py-3">
            Nenhuma alteração registrada ainda. As próximas ativações, desativações e mudanças de slots aparecerão aqui automaticamente.
          </p>
        ) : (
          <div className="divide-y divide-[#ECECEF] max-h-[260px] overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
                <p className="font-bold text-[#1F1713]">{log.message}</p>
                <span className="text-[11px] font-semibold text-[#6E5C52] inline-flex items-center gap-1 shrink-0 tabular-nums">
                  <Clock className="w-3 h-3" />
                  {formatDateTimeBR(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Atualizar MEI */}
      {editDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Atualizar MEI"
          onClick={() => !savingModal && setEditDraft(null)}
          className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#E6E6EA] flex flex-col overflow-hidden"
          >
            <div className="shrink-0 px-5 py-4 border-b border-[#ECECEF] flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#D92027]">
                  Saborô. · Admin Master
                </p>
                <h3 className="text-base sm:text-lg font-black text-[#1F1713]">
                  Atualizar MEI
                </h3>
              </div>
              <button
                type="button"
                disabled={savingModal}
                onClick={() => setEditDraft(null)}
                aria-label="Fechar modal Atualizar MEI"
                className="w-9 h-9 rounded-full bg-[#F8F8F9] hover:bg-[#ECECEF] text-[#4B4B52] flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="saboro-mei-edit-form"
              onSubmit={(e) => void handleSaveModal(e)}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
            >
              {/* Dados básicos da loja */}
              <div className="space-y-3">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6E5C52]">
                  Dados da loja
                </p>
                <div>
                  <label className="text-[11px] font-bold text-[#4B4B52] block mb-1">
                    Nome da loja
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={editDraft.storeName}
                    onChange={(e) =>
                      setEditDraft((d) => (d ? { ...d, storeName: e.target.value } : d))
                    }
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F8F8F9] border border-[#E2E2E6] focus:border-[#D92027] text-sm font-semibold text-[#1F1713] outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-[#4B4B52] block mb-1">
                      Categoria
                    </label>
                    <select
                      value={editDraft.category}
                      onChange={(e) =>
                        setEditDraft((d) =>
                          d
                            ? {
                                ...d,
                                category: e.target.value as Exclude<CategoryKey, 'Todos'>,
                              }
                            : d
                        )
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F8F8F9] border border-[#E2E2E6] focus:border-[#D92027] text-sm font-semibold text-[#1F1713] outline-none"
                    >
                      {CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#4B4B52] block mb-1">
                      Bairro (Redenção–PA)
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={editDraft.neighborhood}
                      onChange={(e) =>
                        setEditDraft((d) => (d ? { ...d, neighborhood: e.target.value } : d))
                      }
                      placeholder="Ex.: Centro"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F8F8F9] border border-[#E2E2E6] focus:border-[#D92027] text-sm font-semibold text-[#1F1713] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-[#4B4B52] block mb-1">
                    Cidade
                  </label>
                  <select
                    value={editDraft.city}
                    onChange={(e) =>
                      setEditDraft((d) => (d ? { ...d, city: e.target.value } : d))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F8F8F9] border border-[#E2E2E6] focus:border-[#D92027] text-sm font-semibold text-[#1F1713] outline-none"
                  >
                    {cityChoices.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditDraft((d) => (d ? { ...d, active: !d.active } : d))}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                      editDraft.active
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-gray-100 border-gray-200 text-gray-600'
                    }`}
                  >
                    {editDraft.active ? 'Loja: Ativa ✓' : 'Loja: Desativada'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditDraft((d) => (d ? { ...d, isMei: !d.isMei } : d))}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                      editDraft.isMei
                        ? 'bg-[#FFB52E]/25 border-[#FFB52E] text-[#7A4A00]'
                        : 'bg-gray-100 border-gray-200 text-gray-600'
                    }`}
                  >
                    {editDraft.isMei ? 'Cadastro MEI: Sim' : 'Cadastro MEI: Não'}
                  </button>
                </div>
              </div>

              {/* MEI — 5 meses grátis */}
              <div className="rounded-2xl p-4 bg-[#FFF8E7] border border-[#FFB52E]/60 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-black text-[#1F1713]">
                      MEI — 5 meses grátis
                    </p>
                    <p className="text-[11px] text-[#7A4A00]">
                      Calcula automaticamente 5 meses a partir da data inicial.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editDraft.freePlanEnabled}
                    onClick={() =>
                      setEditDraft((d) => {
                        if (!d) return d;
                        const nextEnabled = !d.freePlanEnabled;
                        const start = d.freePlanStartDate || todayStr;
                        return {
                          ...d,
                          freePlanEnabled: nextEnabled,
                          freePlanStartDate: start,
                          freePlanEndDate: addFiveCalendarMonths(start),
                        };
                      })
                    }
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                      editDraft.freePlanEnabled ? 'bg-emerald-600' : 'bg-[#D6C7B5]'
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                        editDraft.freePlanEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {editDraft.freePlanEnabled && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-extrabold text-[#7A4A00] block mb-1">
                          Data de início
                        </label>
                        <input
                          type="date"
                          value={editDraft.freePlanStartDate}
                          onChange={(e) => {
                            const nextStart = e.target.value;
                            setEditDraft((d) =>
                              d
                                ? {
                                    ...d,
                                    freePlanStartDate: nextStart,
                                    freePlanEndDate: addFiveCalendarMonths(nextStart),
                                  }
                                : d
                            );
                          }}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#FFB52E]/70 text-xs font-bold text-[#1F1713] outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-extrabold text-[#7A4A00] block mb-1">
                          Término automático (+5 meses)
                        </label>
                        <div className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white/70 border border-[#FFB52E]/40 text-xs font-black text-[#1F1713] tabular-nums flex items-center">
                          {formatDateBR(addFiveCalendarMonths(editDraft.freePlanStartDate))}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setEditDraft((d) =>
                          d
                            ? {
                                ...d,
                                freePlanStartDate: todayStr,
                                freePlanEndDate: addFiveCalendarMonths(todayStr),
                              }
                            : d
                        )
                      }
                      className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white border border-[#FFB52E] text-[11px] font-extrabold text-[#7A4A00] hover:bg-[#FFF3D1] inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Renovar 5 meses a partir de hoje</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Controle de Cotas de Destaque (0/1 ↔ 1/1) */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6E5C52]">
                  Cotas de Destaque (0/1 ↔ 1/1)
                </p>
                {SLOT_DEFINITIONS.map((slot) => {
                  const Icon = slot.icon;
                  const active = editDraft[slot.key] === 1;
                  return (
                    <div
                      key={slot.key}
                      className={`rounded-2xl p-3 border flex items-center justify-between gap-3 transition ${
                        active
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : 'bg-[#F8F8F9] border-[#E2E2E6]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-emerald-700' : 'text-[#8E8E95]'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-[#1F1713]">{slot.title}</p>
                          <p className="text-[11px] font-semibold text-[#6E5C52]">
                            Posição: {slot.position}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
                            active
                              ? 'bg-[#FFB52E] text-[#1F1713]'
                              : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {active ? '1/1' : '0/1'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={active}
                          onClick={() =>
                            setEditDraft((d) =>
                              d ? { ...d, [slot.key]: active ? 0 : 1 } : d
                            )
                          }
                          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                            active ? 'bg-emerald-600' : 'bg-gray-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                              active ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </form>

            <div className="shrink-0 px-5 py-3.5 border-t border-[#ECECEF] bg-[#F8F8F9] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingModal}
                onClick={() => setEditDraft(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E2E2E6] text-xs font-bold text-[#4B4B52] hover:bg-[#EFEFF2] transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="saboro-mei-edit-form"
                disabled={savingModal}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#D92027] hover:bg-[#B8141A] text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-60"
              >
                {savingModal ? 'Salvando…' : 'Salvar alterações'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
