import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { TurbinarAdDoc } from '../types/saboro';
import { formatBRL } from '../data/saboroData';

interface AdminMasterManualPixReviewSectionProps {
  authUser: User | null;
  onToast: (msg: string) => void;
  onPendingCountChange?: (count: number) => void;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  em_analise: {
    label: 'Em análise',
    className: 'bg-amber-100 text-amber-800 border border-amber-200',
  },
  no_ar: {
    label: 'Ativo',
    className: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
  },
  recusado: {
    label: 'Recusado',
    className: 'bg-rose-100 text-rose-800 border border-rose-200',
  },
  expirado: {
    label: 'Vencido',
    className: 'bg-gray-100 text-gray-700 border border-gray-200',
  },
  encerrado: {
    label: 'Vencido',
    className: 'bg-gray-100 text-gray-700 border border-gray-200',
  },
  pausado: {
    label: 'Pausado',
    className: 'bg-gray-100 text-gray-700 border border-gray-200',
  },
};

export const AdminMasterManualPixReviewSection: React.FC<AdminMasterManualPixReviewSectionProps> = ({
  authUser,
  onToast,
  onPendingCountChange,
}) => {
  const [ads, setAds] = useState<TurbinarAdDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'pending' | 'all'>('pending');

  // Receipt modal viewer (private Bearer fetch — never public URL or window.open)
  const [receiptModal, setReceiptModal] = useState<{
    ad: TurbinarAdDoc;
    objectUrl: string | null;
    mimeType: string;
    loading: boolean;
    error: string | null;
  } | null>(null);

  // Confirm / Reject states
  const [approveTarget, setApproveTarget] = useState<TurbinarAdDoc | null>(null);
  const [bankVerified, setBankVerified] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<TurbinarAdDoc | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const loadList = useCallback(async () => {
    if (!authUser) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await authUser.getIdToken();
      const resp = await fetch('/api/admin/ads/manual-pix', {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível carregar os comprovantes Pix manual.');
      }
      const list = Array.isArray(data.ads) ? (data.ads as TurbinarAdDoc[]) : [];
      setAds(list);
      onPendingCountChange?.(
        typeof data.pendingCount === 'number'
          ? data.pendingCount
          : list.filter((a) => a.status === 'em_analise').length
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar análises.');
    } finally {
      setLoading(false);
    }
  }, [authUser, onPendingCountChange]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    return () => {
      if (receiptModal?.objectUrl) {
        URL.revokeObjectURL(receiptModal.objectUrl);
      }
    };
  }, [receiptModal?.objectUrl]);

  const closeReceiptModal = () => {
    if (receiptModal?.objectUrl) {
      URL.revokeObjectURL(receiptModal.objectUrl);
    }
    setReceiptModal(null);
  };

  const handleOpenReceipt = async (ad: TurbinarAdDoc) => {
    if (!authUser) return;
    closeReceiptModal();
    setReceiptModal({
      ad,
      objectUrl: null,
      mimeType: ad.receiptMimeType || 'image/jpeg',
      loading: true,
      error: null,
    });
    try {
      const token = await authUser.getIdToken();
      const resp = await fetch(`/api/turbinar/receipts/${encodeURIComponent(ad.id)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
      });
      if (!resp.ok) {
        const errPayload = await resp.json().catch(() => ({}));
        throw new Error(errPayload?.error || 'Não foi possível abrir o comprovante.');
      }
      const contentType = resp.headers.get('Content-Type') || ad.receiptMimeType || 'image/jpeg';
      const blob = await resp.blob();
      const objectUrl = URL.createObjectURL(blob);
      setReceiptModal({
        ad,
        objectUrl,
        mimeType: contentType,
        loading: false,
        error: null,
      });
    } catch (err) {
      setReceiptModal({
        ad,
        objectUrl: null,
        mimeType: ad.receiptMimeType || 'image/jpeg',
        loading: false,
        error: err instanceof Error ? err.message : 'Erro ao abrir comprovante.',
      });
    }
  };

  const handleApprove = async () => {
    if (!authUser || !approveTarget) return;
    if (!bankVerified) return;
    setSubmittingAction(true);
    setErrorMsg(null);
    try {
      const token = await authUser.getIdToken();
      const resp = await fetch(
        `/api/admin/ads/manual-pix/${encodeURIComponent(approveTarget.id)}/approve`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Firebase-Auth': token,
          },
          body: JSON.stringify({ bankVerified: true }),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível confirmar e ativar.');
      }
      onToast(
        data.alreadyProcessed
          ? 'Este anúncio já havia sido ativado anteriormente.'
          : 'Anúncio confirmado e ativado com sucesso!'
      );
      setApproveTarget(null);
      setBankVerified(false);
      await loadList();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao aprovar anúncio.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleReject = async () => {
    if (!authUser || !rejectTarget) return;
    if (rejectReason.trim().length < 5) {
      setErrorMsg('Informe a justificativa da recusa (mínimo 5 caracteres).');
      return;
    }
    setSubmittingAction(true);
    setErrorMsg(null);
    try {
      const token = await authUser.getIdToken();
      const resp = await fetch(
        `/api/admin/ads/manual-pix/${encodeURIComponent(rejectTarget.id)}/reject`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Firebase-Auth': token,
          },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível recusar o anúncio.');
      }
      onToast('Solicitação recusada e justificativa registrada.');
      setRejectTarget(null);
      setRejectReason('');
      await loadList();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao recusar anúncio.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleExpireSweep = async () => {
    if (!authUser) return;
    setSweeping(true);
    try {
      const token = await authUser.getIdToken();
      const resp = await fetch('/api/admin/ads/expire-sweep', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data?.error || 'Erro ao verificar vencimentos.');
      onToast(
        data.expiredCount > 0
          ? `${data.expiredCount} anúncio(s) vencido(s) desativado(s) automaticamente.`
          : 'Nenhum anúncio vencido encontrado.'
      );
      await loadList();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao verificar vencimentos.');
    } finally {
      setSweeping(false);
    }
  };

  const pendingCount = ads.filter((a) => a.status === 'em_analise').length;
  const visibleAds = filterMode === 'pending' ? ads.filter((a) => a.status === 'em_analise') : ads;

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#EADFCF] shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-[#1F1713] flex items-center gap-2">
            <span>Análise de Pix manual</span>
            {pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#D71920] text-white text-[11px] font-extrabold tabular-nums">
                {pendingCount} pendente(s)
              </span>
            )}
          </h2>
          <p className="text-xs text-[#6E5C52] mt-0.5">
            Confira o valor efetivamente recebido no extrato bancário antes de confirmar e ativar qualquer anúncio.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={sweeping}
            onClick={() => void handleExpireSweep()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-xs font-bold text-[#1F1713] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{sweeping ? 'Verificando...' : 'Verificar vencimentos'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadList()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-xs font-bold text-[#1F1713] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setFilterMode('pending')}
          className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition ${
            filterMode === 'pending'
              ? 'bg-[#D71920] text-white'
              : 'bg-[#FFF7EC] text-[#5C493F] border border-[#EADFCF]'
          }`}
        >
          Em análise ({pendingCount})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode('all')}
          className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition ${
            filterMode === 'all'
              ? 'bg-[#D71920] text-white'
              : 'bg-[#FFF7EC] text-[#5C493F] border border-[#EADFCF]'
          }`}
        >
          Histórico completo ({ads.length})
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-[#FFF0F0] border border-[#F3C8CA] p-3 flex items-start gap-2 text-xs font-bold text-[#D71920]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-[#6E5C52]">
          <Loader2 className="w-4 h-4 animate-spin text-[#D71920]" />
          <span>Carregando solicitações...</span>
        </div>
      ) : visibleAds.length === 0 ? (
        <div className="py-8 text-center rounded-2xl bg-[#FFFDF9] border border-dashed border-[#EADFCF]">
          <p className="text-xs font-bold text-[#6E5C52]">
            {filterMode === 'pending'
              ? 'Nenhum comprovante Pix manual aguardando análise.'
              : 'Nenhuma contratação via Pix manual registrada.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleAds.map((ad) => {
            const badge = STATUS_BADGE[ad.status] || {
              label: ad.status,
              className: 'bg-gray-100 text-gray-700',
            };
            const periodDays =
              ad.periodDays || Math.max(1, Math.round((ad.durationHours || 168) / 24));
            return (
              <div
                key={ad.id}
                className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-black text-[#1F1713]">{ad.storeName}</p>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#5C493F]">
                      {ad.spaceTitle} · {periodDays === 1 ? '1 dia' : `${periodDays} dias`}
                    </p>
                    {ad.subtitle && (
                      <p className="text-[11px] text-[#6E5C52]">{ad.subtitle}</p>
                    )}
                    <p className="text-[11px] text-[#6E5C52] tabular-nums">
                      Solicitado em{' '}
                      {ad.createdAt ? new Date(ad.createdAt).toLocaleString('pt-BR') : '-'}
                      {ad.confirmedAt
                        ? ` · Ativado em ${new Date(ad.confirmedAt).toLocaleString('pt-BR')}`
                        : ''}
                      {ad.expiresAt
                        ? ` · Vence em ${new Date(ad.expiresAt).toLocaleString('pt-BR')}`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-black text-[#1F1713] tabular-nums">
                      {formatBRL(ad.amount)}
                    </p>
                    <p className="text-[10px] font-semibold text-[#6E5C52]">
                      {ad.receiptFileName || 'comprovante'}
                    </p>
                  </div>
                </div>

                {/* Prévia da arte enviada */}
                <div className="flex flex-wrap items-center gap-3">
                  {ad.storyDraft?.imageUrl && (
                    <img
                      src={ad.storyDraft.imageUrl}
                      alt={`Arte ${ad.storeName}`}
                      className="w-14 h-20 object-cover rounded-xl border border-[#EADFCF] shrink-0"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => void handleOpenReceipt(ad)}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#FFF7EC] border border-[#EADFCF] text-xs font-extrabold text-[#1F1713] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-4 h-4 text-[#D71920]" />
                    <span>Ver comprovante</span>
                  </button>
                  {ad.bannerHeadline && (
                    <span className="text-[11px] text-[#5C493F]">
                      Banner: <strong>{ad.bannerHeadline}</strong>
                    </span>
                  )}
                </div>

                {ad.status === 'recusado' && ad.rejectionReason && (
                  <p className="text-xs font-bold text-[#D71920] bg-[#FFF0F0] border border-[#F3C8CA] rounded-xl px-3 py-2">
                    Motivo da recusa: {ad.rejectionReason}
                  </p>
                )}

                {ad.status === 'em_analise' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setApproveTarget(ad);
                        setBankVerified(false);
                        setRejectTarget(null);
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirmar e ativar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectTarget(ad);
                        setRejectReason('');
                        setApproveTarget(null);
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FFF0F0] hover:bg-[#FFE2E2] border border-[#F3C8CA] text-[#D71920] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Recusar</span>
                    </button>
                  </div>
                )}

                {/* Confirmação inline de aprovação */}
                {approveTarget?.id === ad.id && (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2.5">
                    <p className="text-xs font-black text-emerald-900">
                      Atenção: confira o extrato bancário antes de ativar
                    </p>
                    <label className="flex items-start gap-2 text-xs text-emerald-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bankVerified}
                        onChange={(e) => setBankVerified(e.target.checked)}
                        className="mt-0.5 rounded"
                      />
                      <span>
                        Confirmo que conferi o valor exato de{' '}
                        <strong>{formatBRL(ad.amount)}</strong> efetivamente recebido no extrato bancário.
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!bankVerified || submittingAction}
                        onClick={() => void handleApprove()}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {submittingAction ? 'Ativando...' : 'Confirmar e ativar agora'}
                      </button>
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={() => {
                          setApproveTarget(null);
                          setBankVerified(false);
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-xs font-bold text-[#1F1713] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Justificativa inline de recusa */}
                {rejectTarget?.id === ad.id && (
                  <div className="rounded-2xl bg-[#FFF0F0] border border-[#F3C8CA] p-3.5 space-y-2.5">
                    <label className="block text-xs font-black text-[#D71920]">
                      Justificativa da recusa (obrigatória)
                    </label>
                    <textarea
                      rows={2}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Ex: Comprovante não localizado no extrato ou valor divergente."
                      className="w-full px-3 py-2 rounded-xl border border-[#F3C8CA] bg-white text-xs text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submittingAction || rejectReason.trim().length < 5}
                        onClick={() => void handleReject()}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {submittingAction ? 'Recusando...' : 'Confirmar recusa'}
                      </button>
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={() => {
                          setRejectTarget(null);
                          setRejectReason('');
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#F3C8CA] text-xs font-bold text-[#1F1713] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal privado de visualização do comprovante */}
      {receiptModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={closeReceiptModal}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] bg-white rounded-3xl border border-[#EADFCF] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#EADFCF] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#6E5C52] truncate">
                  {receiptModal.ad.storeName} · {formatBRL(receiptModal.ad.amount)}
                </p>
                <h3 className="text-sm font-black text-[#1F1713] truncate">
                  Comprovante: {receiptModal.ad.receiptFileName || 'anexo'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeReceiptModal}
                aria-label="Fechar comprovante"
                className="min-h-[40px] min-w-[40px] rounded-full bg-[#FFF7EC] border border-[#EADFCF] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-[#FAF6F0] flex items-center justify-center min-h-[260px]">
              {receiptModal.loading ? (
                <div className="flex items-center gap-2 text-xs font-bold text-[#6E5C52]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#D71920]" />
                  <span>Abrindo comprovante privado...</span>
                </div>
              ) : receiptModal.error ? (
                <p className="text-xs font-bold text-[#D71920]">{receiptModal.error}</p>
              ) : receiptModal.mimeType === 'application/pdf' && receiptModal.objectUrl ? (
                <div className="w-full h-[65vh] flex flex-col gap-2">
                  <iframe
                    src={receiptModal.objectUrl}
                    title="Comprovante PDF"
                    className="w-full flex-1 rounded-2xl border border-[#EADFCF] bg-white"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#6E5C52]">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" /> Documento PDF privado
                    </span>
                    <a
                      href={receiptModal.objectUrl}
                      download={receiptModal.ad.receiptFileName || 'comprovante.pdf'}
                      className="font-bold text-[#D71920] underline"
                    >
                      Baixar cópia
                    </a>
                  </div>
                </div>
              ) : receiptModal.objectUrl ? (
                <img
                  src={receiptModal.objectUrl}
                  alt="Comprovante de pagamento"
                  className="max-w-full max-h-[65vh] object-contain rounded-2xl border border-[#EADFCF] bg-white"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
