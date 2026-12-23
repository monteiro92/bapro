import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Edit3,
  Gift,
  LayoutTemplate,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import { formatBRL } from '../data/saboroData';
import { isVerifiedAdminUser } from '../firebase';
import type {
  DivulgacaoAdminOverviewResponse,
  DivulgacaoConfig,
  DivulgacaoOrder,
  DivulgacaoPackage,
  DivulgacaoTemplate,
  DivulgacaoTemplateLayoutStyle,
  DivulgacaoWallet,
} from '../types/divulgacao';
import type { Restaurant } from '../types/saboro';

interface AdminMasterDivulgacaoSectionProps {
  authUser: User | null;
  stores: Restaurant[];
  onToast: (msg: string) => void;
}

type MasterDivTab = 'stores' | 'history' | 'templates' | 'pricing';

const LAYOUT_STYLE_LABELS: Record<DivulgacaoTemplateLayoutStyle, string> = {
  promocao: 'Promoção de produtos',
  lancamento: 'Lançamento de pratos',
  combo: 'Combos e ofertas',
  individual: 'Produto individual',
  institucional: 'Arte institucional',
};

function formatDatePt(iso?: string): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function getDateNDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function orderBadge(status: DivulgacaoOrder['status']): { label: string; cls: string } {
  switch (status) {
    case 'paid':
      return { label: 'Pago', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'pending':
      return { label: 'Pendente', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'manual':
      return { label: 'Manual', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
    case 'refunded':
      return { label: 'Estornado', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    default:
      return { label: 'Cancelado', cls: 'bg-stone-100 text-stone-600 border-stone-200' };
  }
}

const EMPTY_TEMPLATE_DRAFT: Omit<DivulgacaoTemplate, 'id'> & { id: string } = {
  id: '',
  name: '',
  category: 'promocao',
  description: '',
  headlineDefault: 'Oferta especial de hoje',
  badgeLabel: 'PROMOÇÃO',
  ctaLabel: 'Peça no Saborô',
  primaryColor: '#D73837',
  secondaryColor: '#8F1116',
  accentColor: '#FFC64A',
  textColor: '#FFFFFF',
  layoutStyle: 'promocao',
  active: true,
  sortOrder: 10,
};

export const AdminMasterDivulgacaoSection: React.FC<AdminMasterDivulgacaoSectionProps> = ({
  authUser,
  stores,
  onToast,
}) => {
  const isAdmin = isVerifiedAdminUser(authUser);
  const [subTab, setSubTab] = useState<MasterDivTab>('stores');
  const [historyMode, setHistoryMode] = useState<'orders' | 'generations'>('orders');

  // Filtros
  const [storeFilter, setStoreFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Dados remotos
  const [data, setData] = useState<DivulgacaoAdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Edição de preços e cota gratuita
  const [freeDraft, setFreeDraft] = useState(2);
  const [packagesDraft, setPackagesDraft] = useState<DivulgacaoPackage[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);

  // Modal de modelo (criar / editar)
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateDraft, setTemplateDraft] = useState(EMPTY_TEMPLATE_DRAFT);
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Modal de liberação manual de créditos
  const [creditTarget, setCreditTarget] = useState<{ storeId: string; storeName: string; city: string } | null>(null);
  const [creditsToGrant, setCreditsToGrant] = useState('5');
  const [creditNote, setCreditNote] = useState('');
  const [grantingCredits, setGrantingCredits] = useState(false);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      if (!authUser) throw new Error('Conecte a conta Admin Master.');
      const token = await authUser.getIdToken();
      const headers = new Headers(init.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers, cache: 'no-store' });
    },
    [authUser]
  );

  const loadOverview = useCallback(async () => {
    if (!isAdmin || !authUser) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (storeFilter.trim()) qs.set('store', storeFilter.trim());
      if (cityFilter) qs.set('city', cityFilter);
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      const url = `/api/admin/divulgacao/overview${qs.toString() ? `?${qs.toString()}` : ''}`;
      const resp = await authFetch(url);
      const payload = (await resp.json().catch(() => ({}))) as Partial<DivulgacaoAdminOverviewResponse> & {
        error?: string;
      };
      if (!resp.ok) {
        setError(payload?.error || 'Não foi possível carregar os dados de Divulgação.');
        return;
      }
      const typed = payload as DivulgacaoAdminOverviewResponse;
      setData(typed);
      setFreeDraft(typed.config.freeFlyersPerMonth);
      setPackagesDraft(typed.config.packages.map((p) => ({ ...p })));
    } catch {
      setError('Falha de conexão ao carregar o painel de Divulgação.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, authUser, cityFilter, endDate, isAdmin, startDate, storeFilter]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const mergedStoreRows = useMemo(() => {
    const map = new Map<string, DivulgacaoWallet>();
    const monthKey = data?.monthKey || '';
    for (const w of data?.wallets || []) {
      map.set(w.storeId, w);
    }
    for (const s of stores) {
      if (map.has(s.id)) continue;
      const hay = `${s.name || ''} ${s.id}`.toLowerCase();
      if (storeFilter.trim() && !hay.includes(storeFilter.trim().toLowerCase())) continue;
      if (cityFilter && (s.city || '').toLowerCase() !== cityFilter.toLowerCase()) continue;
      map.set(s.id, {
        storeId: s.id,
        storeName: s.name || 'Loja Saborô',
        city: s.city || '',
        monthKey,
        freeUsedMonth: 0,
        paidCredits: 0,
        totalGenerated: 0,
        totalSpent: 0,
        blocked: false,
        updatedAt: '',
      });
    }
    return Array.from(map.values()).sort(
      (a, b) => (b.totalGenerated || 0) - (a.totalGenerated || 0) || (b.totalSpent || 0) - (a.totalSpent || 0)
    );
  }, [cityFilter, data?.monthKey, data?.wallets, storeFilter, stores]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>(data?.report?.availableCities || []);
    for (const s of stores) {
      if (s.city?.trim()) set.add(s.city.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [data?.report?.availableCities, stores]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const resp = await authFetch('/api/admin/divulgacao/config', {
        method: 'PUT',
        body: JSON.stringify({
          freeFlyersPerMonth: Math.max(0, Math.min(100, Math.round(Number(freeDraft) || 0))),
          packages: packagesDraft.map((p) => ({
            ...p,
            credits: Math.round(Number(p.credits) || 1),
            price: Number(p.price) || 1,
          })),
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as { config?: DivulgacaoConfig; error?: string };
      if (!resp.ok) {
        onToast(payload?.error || 'Não foi possível salvar os preços.');
        return;
      }
      if (payload.config) {
        setFreeDraft(payload.config.freeFlyersPerMonth);
        setPackagesDraft(payload.config.packages.map((p) => ({ ...p })));
      }
      onToast('Preços e cota gratuita salvos com sucesso!');
      void loadOverview();
    } finally {
      setSavingConfig(false);
    }
  };

  const openCreateTemplate = () => {
    setEditingTemplateId(null);
    setTemplateDraft({
      ...EMPTY_TEMPLATE_DRAFT,
      sortOrder: (data?.templates?.length || 0) + 1,
    });
    setShowTemplateModal(true);
  };

  const openEditTemplate = (tpl: DivulgacaoTemplate) => {
    setEditingTemplateId(tpl.id);
    setTemplateDraft({ ...tpl });
    setShowTemplateModal(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTemplate(true);
    try {
      const isEdit = Boolean(editingTemplateId);
      const resp = await authFetch(
        isEdit
          ? `/api/admin/divulgacao/templates/${encodeURIComponent(editingTemplateId!)}`
          : '/api/admin/divulgacao/templates',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(templateDraft),
        }
      );
      const payload = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        onToast(payload?.error || 'Não foi possível salvar o modelo.');
        return;
      }
      setShowTemplateModal(false);
      onToast(isEdit ? 'Modelo atualizado!' : 'Novo modelo criado!');
      void loadOverview();
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleToggleTemplate = async (tpl: DivulgacaoTemplate) => {
    const resp = await authFetch(`/api/admin/divulgacao/templates/${encodeURIComponent(tpl.id)}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !tpl.active }),
    });
    const payload = (await resp.json().catch(() => ({}))) as { error?: string };
    if (!resp.ok) {
      onToast(payload?.error || 'Não foi possível alterar o status do modelo.');
      return;
    }
    onToast(tpl.active ? `Modelo "${tpl.name}" desativado.` : `Modelo "${tpl.name}" ativado.`);
    void loadOverview();
  };

  const handleGrantCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditTarget) return;
    setGrantingCredits(true);
    try {
      const resp = await authFetch(
        `/api/admin/divulgacao/stores/${encodeURIComponent(creditTarget.storeId)}/credits`,
        {
          method: 'POST',
          body: JSON.stringify({
            storeName: creditTarget.storeName,
            city: creditTarget.city,
            credits: Math.round(Number(creditsToGrant) || 0),
            note: creditNote.trim(),
          }),
        }
      );
      const payload = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        onToast(payload?.error || 'Não foi possível liberar créditos.');
        return;
      }
      onToast(`+${creditsToGrant} créditos liberados para ${creditTarget.storeName}!`);
      setCreditTarget(null);
      setCreditNote('');
      setCreditsToGrant('5');
      void loadOverview();
    } finally {
      setGrantingCredits(false);
    }
  };

  const handleToggleBlockStore = async (row: DivulgacaoWallet) => {
    const nextBlocked = !row.blocked;
    const resp = await authFetch(
      `/api/admin/divulgacao/stores/${encodeURIComponent(row.storeId)}/block`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          storeName: row.storeName,
          city: row.city,
          blocked: nextBlocked,
        }),
      }
    );
    const payload = (await resp.json().catch(() => ({}))) as { error?: string };
    if (!resp.ok) {
      onToast(payload?.error || 'Não foi possível atualizar o bloqueio da loja.');
      return;
    }
    onToast(
      nextBlocked
        ? `${row.storeName} bloqueada para Divulgação.`
        : `${row.storeName} liberada para Divulgação!`
    );
    void loadOverview();
  };

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-3xl p-6 border border-[#EADFCF] text-center text-sm font-bold text-[#5C493F]">
        Acesso exclusivo do Admin Master autenticado.
      </div>
    );
  }

  const report = data?.report;

  return (
    <section className="space-y-4">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black text-[#1F1713]">Controle de Divulgação</h2>
          <p className="text-xs text-[#6E5C52]">
            Gerencie modelos, preços, cota gratuita mensal, créditos, bloqueios e faturamento.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white border border-[#EADFCF] hover:bg-[#FFFDF9] text-xs font-extrabold text-[#1F1713] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center gap-2 text-xs font-bold text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPIs de faturamento e uso */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-white rounded-3xl p-4 border border-[#EADFCF] shadow-xs">
          <p className="text-[11px] font-bold text-[#6E5C52]">Faturamento Divulgação</p>
          <p className="text-xl font-black text-emerald-700 mt-1">
            {formatBRL(report?.totalRevenue || 0)}
          </p>
          <p className="text-[10px] font-semibold text-[#6E5C52] mt-0.5">
            {report?.paidOrdersCount || 0} pagos • {report?.pendingOrdersCount || 0} pendentes
          </p>
        </div>
        <div className="bg-white rounded-3xl p-4 border border-[#EADFCF] shadow-xs">
          <p className="text-[11px] font-bold text-[#6E5C52]">Flyers Gerados</p>
          <p className="text-xl font-black text-[#1F1713] mt-1">
            {report?.totalGenerations || 0}
          </p>
          <p className="text-[10px] font-semibold text-[#6E5C52] mt-0.5">
            {report?.freeGenerations || 0} grátis • {report?.paidGenerations || 0} pagos
          </p>
        </div>
        <div className="bg-white rounded-3xl p-4 border border-[#EADFCF] shadow-xs">
          <p className="text-[11px] font-bold text-[#6E5C52]">Empresas Ativas</p>
          <p className="text-xl font-black text-[#D71920] mt-1">
            {report?.activeStoresCount || 0}
          </p>
          <p className="text-[10px] font-semibold text-[#6E5C52] mt-0.5">
            {report?.blockedStoresCount || 0} bloqueada(s)
          </p>
        </div>
        <div className="bg-white rounded-3xl p-4 border border-[#EADFCF] shadow-xs">
          <p className="text-[11px] font-bold text-[#6E5C52]">Créditos Manuais</p>
          <p className="text-xl font-black text-sky-700 mt-1">
            {report?.manualCreditsGranted || 0}
          </p>
          <p className="text-[10px] font-semibold text-[#6E5C52] mt-0.5">
            {report?.manualGrantsCount || 0} liberações
          </p>
        </div>
      </div>

      {/* Sub-abas */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {[
          { id: 'stores' as const, label: 'Empresas & Créditos', icon: Store },
          { id: 'history' as const, label: 'Compras & Histórico', icon: Wallet },
          { id: 'templates' as const, label: `Modelos (${data?.templates?.length || 0})`, icon: LayoutTemplate },
          { id: 'pricing' as const, label: 'Preços & Cota Grátis', icon: Settings2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-2xl text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition cursor-pointer ${
                active
                  ? 'bg-[#1F1713] text-white font-extrabold'
                  : 'bg-white border border-[#EADFCF] text-[#5C493F] font-bold hover:bg-[#FFFDF9]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Barra de filtros para Empresas e Histórico */}
      {(subTab === 'stores' || subTab === 'history') && (
        <div className="bg-white rounded-3xl p-4 border border-[#EADFCF] shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
          <div>
            <label className="block text-[10px] font-bold text-[#6E5C52] mb-1">Empresa</label>
            <input
              type="text"
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              placeholder="Buscar nome ou ID…"
              className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-[#FFF7EC] text-xs font-semibold focus:outline-none focus:border-[#D71920]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-[#6E5C52] mb-1">Cidade</label>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-[#FFF7EC] text-xs font-bold focus:outline-none"
            >
              <option value="">Todas as cidades</option>
              {cityOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-[#6E5C52] mb-1">De</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-[#FFF7EC] text-xs font-semibold focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-[#6E5C52] mb-1">Até</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-[#FFF7EC] text-xs font-semibold focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                setStartDate(getDateNDaysAgo(7));
                setEndDate(getDateNDaysAgo(0));
              }}
              className="flex-1 min-h-[34px] px-2 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] text-[10px] font-extrabold text-[#5C493F] cursor-pointer"
            >
              7d
            </button>
            <button
              type="button"
              onClick={() => {
                setStartDate(getDateNDaysAgo(30));
                setEndDate(getDateNDaysAgo(0));
              }}
              className="flex-1 min-h-[34px] px-2 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] text-[10px] font-extrabold text-[#5C493F] cursor-pointer"
            >
              30d
            </button>
            <button
              type="button"
              onClick={() => {
                setStoreFilter('');
                setCityFilter('');
                setStartDate('');
                setEndDate('');
              }}
              className="flex-1 min-h-[34px] px-2 rounded-xl bg-[#FFF0F0] border border-[#F3C8CA] text-[10px] font-extrabold text-[#D71920] cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>
      )}

      {/* ABA 1: EMPRESAS & CRÉDITOS */}
      {subTab === 'stores' && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-3">
          {mergedStoreRows.length === 0 ? (
            <p className="text-xs text-[#6E5C52] py-6 text-center">
              Nenhuma empresa encontrada com os filtros selecionados.
            </p>
          ) : (
            <div className="space-y-2.5">
              {mergedStoreRows.map((row) => (
                <div
                  key={row.storeId}
                  className="p-3.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-[#1F1713] truncate">{row.storeName}</p>
                      {row.blocked ? (
                        <span className="px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-extrabold">
                          Bloqueada
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold">
                          Ativa
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6E5C52] mt-0.5 tabular-nums">
                      {row.city || 'Sem cidade'} • Grátis no mês: {row.freeUsedMonth}/{data?.config.freeFlyersPerMonth ?? 2} • Extras: {row.paidCredits} • Gerados: {row.totalGenerated} • Gasto: {formatBRL(row.totalSpent)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCreditTarget({
                          storeId: row.storeId,
                          storeName: row.storeName,
                          city: row.city,
                        })
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      Liberar créditos
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleBlockStore(row)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                        row.blocked
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                      }`}
                    >
                      {row.blocked ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      {row.blocked ? 'Liberar' : 'Bloquear'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 2: COMPRAS & HISTÓRICO */}
      {subTab === 'history' && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setHistoryMode('orders')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                historyMode === 'orders'
                  ? 'bg-[#D71920] text-white'
                  : 'bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F]'
              }`}
            >
              Compras & Pagamentos ({data?.orders?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setHistoryMode('generations')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                historyMode === 'generations'
                  ? 'bg-[#D71920] text-white'
                  : 'bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F]'
              }`}
            >
              Artes Geradas ({data?.generations?.length || 0})
            </button>
          </div>

          {historyMode === 'orders' ? (
            (data?.orders?.length || 0) === 0 ? (
              <p className="text-xs text-[#6E5C52] py-6 text-center">Nenhuma compra ou liberação no período.</p>
            ) : (
              <div className="divide-y divide-[#F0E6D8]">
                {data!.orders.map((ord) => {
                  const st = orderBadge(ord.status);
                  return (
                    <div key={ord.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-extrabold text-[#1F1713]">
                          {ord.storeName} — {ord.packageName} (+{ord.credits})
                        </p>
                        <p className="text-[11px] text-[#6E5C52] tabular-nums">
                          {ord.city || 'Sem cidade'} • {ord.amount > 0 ? formatBRL(ord.amount) : 'Sem custo'} • {formatDatePt(ord.createdAt)}
                          {ord.note ? ` • ${ord.note}` : ''}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          ) : (data?.generations?.length || 0) === 0 ? (
            <p className="text-xs text-[#6E5C52] py-6 text-center">Nenhuma arte gerada no período.</p>
          ) : (
            <div className="divide-y divide-[#F0E6D8]">
              {data!.generations.map((gen) => (
                <div key={gen.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-extrabold text-[#1F1713]">
                      {gen.storeName} — {gen.productName}
                    </p>
                    <p className="text-[11px] text-[#6E5C52]">
                      {gen.city || 'Sem cidade'} • {gen.templateName} • {gen.format === 'story' ? 'Story' : 'Feed'} • {formatDatePt(gen.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${
                      gen.creditSource === 'paid'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-[#FFF7EC] text-[#5C493F] border-[#EADFCF]'
                    }`}
                  >
                    {gen.creditSource === 'paid' ? 'Pago' : 'Grátis'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: MODELOS DE FLYER */}
      {subTab === 'templates' && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#6E5C52]">
              Crie, edite, ative ou desative os modelos disponíveis no painel dos restaurantes.
            </p>
            <button
              type="button"
              onClick={openCreateTemplate}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8161C] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo modelo
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(data?.templates || []).map((tpl) => (
              <div
                key={tpl.id}
                className="p-4 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] flex items-start gap-3"
              >
                <div
                  className="w-14 h-20 rounded-xl shrink-0 border border-black/10 flex flex-col justify-between p-1.5"
                  style={{
                    background: `linear-gradient(160deg, ${tpl.primaryColor}, ${tpl.secondaryColor})`,
                  }}
                >
                  <span
                    className="block h-2 w-8 rounded-full"
                    style={{ backgroundColor: tpl.accentColor }}
                  />
                  <span className="block h-4 rounded-md bg-white/90" />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#1F1713] truncate">{tpl.name}</p>
                      <p className="text-[11px] font-semibold text-[#6E5C52]">
                        {LAYOUT_STYLE_LABELS[tpl.layoutStyle]} • Ordem {tpl.sortOrder}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold shrink-0 ${
                        tpl.active
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-stone-100 text-stone-600 border-stone-200'
                      }`}
                    >
                      {tpl.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5C493F] line-clamp-2">{tpl.description}</p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditTemplate(tpl)}
                      className="min-h-[32px] px-2.5 py-1 rounded-xl bg-white border border-[#EADFCF] text-[11px] font-extrabold text-[#1F1713] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleTemplate(tpl)}
                      className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] text-[11px] font-extrabold text-[#5C493F] cursor-pointer"
                    >
                      {tpl.active ? 'Desativar' : 'Ativar'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ABA 4: PREÇOS & COTA GRATUITA */}
      {subTab === 'pricing' && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-5"
        >
          <div className="max-w-xs">
            <label className="block text-xs font-extrabold text-[#1F1713] mb-1">
              Flyers gratuitos por mês (por empresa)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={freeDraft}
              onChange={(e) => setFreeDraft(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADFCF] bg-[#FFF7EC] text-sm font-black text-[#1F1713]"
            />
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-black text-[#1F1713]">Pacotes pagos</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {packagesDraft.map((pkg, idx) => (
                <div
                  key={pkg.id}
                  className="p-4 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold text-[#6E5C52]">{pkg.id}</span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1F1713] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pkg.active}
                        onChange={(e) =>
                          setPackagesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, active: e.target.checked } : item))
                          )
                        }
                        className="accent-[#D71920]"
                      />
                      Ativo
                    </label>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#6E5C52] mb-0.5">Nome</label>
                    <input
                      type="text"
                      value={pkg.name}
                      onChange={(e) =>
                        setPackagesDraft((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-bold"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-[#6E5C52] mb-0.5">Créditos</label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={pkg.credits}
                        onChange={(e) =>
                          setPackagesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, credits: Number(e.target.value) } : item))
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-black"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#6E5C52] mb-0.5">Preço (R$)</label>
                      <input
                        type="number"
                        min={1}
                        step="0.10"
                        value={pkg.price}
                        onChange={(e) =>
                          setPackagesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, price: Number(e.target.value) } : item))
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-black text-[#D71920]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#6E5C52] mb-0.5">Selo (opcional)</label>
                    <input
                      type="text"
                      value={pkg.badge || ''}
                      onChange={(e) =>
                        setPackagesDraft((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, badge: e.target.value } : item))
                        )
                      }
                      placeholder="Ex: Mais popular"
                      className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] bg-white text-xs font-semibold"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingConfig}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8161C] disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            {savingConfig ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Salvar preços e cota gratuita
          </button>
        </form>
      )}

      {/* Modal Criar / Editar Modelo */}
      {showTemplateModal && (
        <div
          onClick={() => setShowTemplateModal(false)}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveTemplate}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white rounded-3xl p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#1F1713]">
                {editingTemplateId ? 'Editar modelo de flyer' : 'Novo modelo de flyer'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="w-8 h-8 rounded-full bg-[#FFF7EC] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">Nome *</label>
                <input
                  type="text"
                  required
                  value={templateDraft.name}
                  onChange={(e) => setTemplateDraft((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">Estilo / Categoria</label>
                <select
                  value={templateDraft.layoutStyle}
                  onChange={(e) => {
                    const val = e.target.value as DivulgacaoTemplateLayoutStyle;
                    setTemplateDraft((p) => ({ ...p, layoutStyle: val, category: val }));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] text-xs font-bold bg-white"
                >
                  {(Object.keys(LAYOUT_STYLE_LABELS) as DivulgacaoTemplateLayoutStyle[]).map((k) => (
                    <option key={k} value={k}>{LAYOUT_STYLE_LABELS[k]}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">Descrição</label>
              <input
                type="text"
                value={templateDraft.description}
                onChange={(e) => setTemplateDraft((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] text-xs font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">Selo superior</label>
                <input
                  type="text"
                  value={templateDraft.badgeLabel}
                  onChange={(e) => setTemplateDraft((p) => ({ ...p, badgeLabel: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">Chamada (CTA)</label>
                <input
                  type="text"
                  value={templateDraft.ctaLabel}
                  onChange={(e) => setTemplateDraft((p) => ({ ...p, ctaLabel: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">Ordem</label>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={templateDraft.sortOrder}
                  onChange={(e) => setTemplateDraft((p) => ({ ...p, sortOrder: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] text-xs font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">Frase padrão</label>
              <input
                type="text"
                value={templateDraft.headlineDefault}
                onChange={(e) => setTemplateDraft((p) => ({ ...p, headlineDefault: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#EADFCF] text-xs font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  ['primaryColor', 'Primária'],
                  ['secondaryColor', 'Secundária'],
                  ['accentColor', 'Destaque'],
                  ['textColor', 'Texto'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[10px] font-bold text-[#6E5C52] mb-1">{label}</label>
                  <input
                    type="color"
                    value={templateDraft[field]}
                    onChange={(e) =>
                      setTemplateDraft((p) => ({ ...p, [field]: e.target.value.toUpperCase() }))
                    }
                    className="w-full h-10 rounded-xl border border-[#EADFCF] cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1F1713] cursor-pointer">
              <input
                type="checkbox"
                checked={templateDraft.active}
                onChange={(e) => setTemplateDraft((p) => ({ ...p, active: e.target.checked }))}
                className="accent-[#D71920]"
              />
              Modelo ativo para as lojas
            </label>

            <button
              type="submit"
              disabled={savingTemplate}
              className="w-full min-h-[44px] rounded-2xl bg-[#D71920] hover:bg-[#B8161C] disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {savingTemplate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {editingTemplateId ? 'Salvar alterações' : 'Criar modelo'}
            </button>
          </form>
        </div>
      )}

      {/* Modal Liberação Manual de Créditos */}
      {creditTarget && (
        <div
          onClick={() => setCreditTarget(null)}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleGrantCredits}
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl space-y-3.5"
          >
            <h3 className="text-base font-black text-[#1F1713]">Liberar créditos manualmente</h3>
            <p className="text-xs text-[#6E5C52]">
              Empresa: <strong className="text-[#1F1713]">{creditTarget.storeName}</strong>
            </p>
            <div>
              <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                Quantidade de créditos
              </label>
              <input
                type="number"
                required
                min={1}
                max={500}
                value={creditsToGrant}
                onChange={(e) => setCreditsToGrant(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADFCF] text-sm font-black"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#6E5C52] mb-1">
                Observação (opcional)
              </label>
              <input
                type="text"
                value={creditNote}
                onChange={(e) => setCreditNote(e.target.value)}
                placeholder="Ex: Bônus parceria ou ajuste"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADFCF] text-xs font-semibold"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCreditTarget(null)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#FFF7EC] border border-[#EADFCF] text-xs font-extrabold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={grantingCredits}
                className="flex-1 min-h-[42px] rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {grantingCredits && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Liberar
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
