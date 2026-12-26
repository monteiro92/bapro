import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Download, Loader2, RefreshCw, Search } from 'lucide-react';
import { MenuItem, Restaurant } from '../types/saboro';
import { formatBRL } from '../data/saboroData';

interface AdminMasterCatalogSectionProps {
  authUser: User | null;
  stores: Restaurant[];
  onToast: (msg: string) => void;
  onInspectStore?: (storeId: string) => void;
}

interface CatalogProductRow extends MenuItem {
  storeId: string;
  storeName: string;
}

export const AdminMasterCatalogSection: React.FC<AdminMasterCatalogSectionProps> = ({
  authUser,
  stores,
  onToast,
  onInspectStore,
}) => {
  const [products, setProducts] = useState<CatalogProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadCatalog = useCallback(async () => {
    if (!authUser) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await authUser.getIdToken();
      const qs = storeFilter !== 'all' ? `?storeId=${encodeURIComponent(storeFilter)}` : '';
      const resp = await fetch(`/api/admin/products/catalog${qs}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível carregar o catálogo na nuvem.');
      }
      setProducts(Array.isArray(data.products) ? (data.products as CatalogProductRow[]) : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao consultar catálogo.');
    } finally {
      setLoading(false);
    }
  }, [authUser, storeFilter]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter === 'out') {
        const isOut = p.available === false || (p.trackStock === true && (p.stock ?? 0) <= 0);
        if (!isOut) return false;
      } else if (stockFilter === 'low') {
        const isLow = p.trackStock === true && typeof p.stock === 'number' && p.stock > 0 && p.stock <= 5;
        if (!isLow) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.storeName.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, stockFilter]);

  const handleExportBackup = async () => {
    if (!authUser) return;
    setExporting(true);
    try {
      const token = await authUser.getIdToken();
      const url =
        storeFilter !== 'all'
          ? `/api/stores/${encodeURIComponent(storeFilter)}/products/backup`
          : `/api/admin/products/catalog?format=backup`;
      const resp = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
      });
      if (!resp.ok) {
        throw new Error('Falha ao gerar backup na nuvem.');
      }
      const payload = await resp.json();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `saboro-backup-catalogo-${storeFilter === 'all' ? 'geral' : storeFilter}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
      onToast('Backup do catálogo na nuvem baixado com sucesso.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao baixar backup.');
    } finally {
      setExporting(false);
    }
  };

  const outCount = useMemo(
    () =>
      products.filter(
        (p) => p.available === false || (p.trackStock === true && (p.stock ?? 0) <= 0)
      ).length,
    [products]
  );

  return (
    <section className="bg-white rounded-3xl p-5 border border-[#EADFCF] shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-[#1F1713]">
            Catálogo Centralizado na Nuvem
          </h2>
          <p className="text-xs text-[#6E5C52] mt-0.5">
            Todos os produtos vinculados aos estabelecimentos, com preços, imagens e estoque sincronizados no Firestore.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportBackup()}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Gerando...' : 'Baixar backup (.json)'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadCatalog()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-xs font-bold text-[#1F1713] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6E5C52] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar produto, loja ou categoria..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-[#EADFCF] bg-[#FFFDF9] text-xs font-semibold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
          />
        </div>
        <select
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value)}
          className="min-h-[40px] px-3 py-2 rounded-xl border border-[#EADFCF] bg-[#FFFDF9] text-xs font-bold text-[#1F1713]"
        >
          <option value="all">Todos os estabelecimentos ({stores.length})</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as 'all' | 'low' | 'out')}
          className="min-h-[40px] px-3 py-2 rounded-xl border border-[#EADFCF] bg-[#FFFDF9] text-xs font-bold text-[#1F1713]"
        >
          <option value="all">Todos os itens ({products.length})</option>
          <option value="low">Estoque baixo (1–5)</option>
          <option value="out">Esgotados / indisponíveis ({outCount})</option>
        </select>
      </div>

      {errorMsg && (
        <p className="text-xs font-bold text-[#D71920] bg-[#FFF0F0] border border-[#F3C8CA] rounded-xl px-3 py-2">
          {errorMsg}
        </p>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs font-bold text-[#6E5C52]">
          <Loader2 className="w-4 h-4 animate-spin text-[#D71920]" />
          <span>Consultando catálogo na nuvem...</span>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="py-8 text-center rounded-2xl bg-[#FFFDF9] border border-dashed border-[#EADFCF]">
          <p className="text-xs font-bold text-[#6E5C52]">
            Nenhum produto encontrado para este filtro.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#EADFCF] text-[#6E5C52] uppercase tracking-wide text-[10px]">
                <th className="py-2.5 pr-3 font-extrabold">Produto</th>
                <th className="py-2.5 pr-3 font-extrabold">Estabelecimento</th>
                <th className="py-2.5 pr-3 font-extrabold">Categoria</th>
                <th className="py-2.5 pr-3 font-extrabold">Preço</th>
                <th className="py-2.5 pr-3 font-extrabold">Estoque / Status</th>
                <th className="py-2.5 text-right font-extrabold">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6D8]">
              {filteredProducts.map((item) => {
                const out =
                  item.available === false ||
                  (item.trackStock === true && (item.stock ?? 0) <= 0);
                return (
                  <tr key={`${item.storeId}-${item.id}`} className="hover:bg-[#FFFDF9]">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5 min-w-[180px]">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-9 h-9 rounded-lg object-cover border border-[#EADFCF] shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-[#FDF6EC] border border-[#EADFCF] shrink-0 flex items-center justify-center font-black text-[#C62F2B]">
                            {(item.name[0] || 'P').toUpperCase()}
                          </div>
                        )}
                        <span className="font-bold text-[#1F1713] truncate max-w-[200px]">
                          {item.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-[#5C493F] whitespace-nowrap">
                      {item.storeName}
                    </td>
                    <td className="py-2.5 pr-3 text-[#6E5C52] whitespace-nowrap">
                      {item.category || '-'}
                    </td>
                    <td className="py-2.5 pr-3 font-extrabold text-[#1F1713] tabular-nums whitespace-nowrap">
                      {formatBRL(item.price)}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {out ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]">
                          Esgotado
                        </span>
                      ) : item.trackStock ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px] tabular-nums">
                          {item.stock ?? 0} un.
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                          Disponível
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      {onInspectStore && (
                        <button
                          type="button"
                          onClick={() => onInspectStore(item.storeId)}
                          className="text-[11px] font-extrabold text-[#D71920] hover:underline cursor-pointer"
                        >
                          Gerenciar
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
