import React, { useMemo, useState } from 'react';
import { Award, Flag, MessageSquareReply, Send, ShieldCheck, Star } from 'lucide-react';
import type { BranchOrder } from '../../types/saboro';
import {
  computeStoreReputationSummary,
  QUALITY_SEAL_THRESHOLDS,
  StoreReview,
} from '../../types/reputation';
import { flagStoreReviewFirestore, replyToStoreReviewFirestore } from '../../firebase';

interface StoreReputationTabProps {
  storeId: string;
  storeName: string;
  reviews: StoreReview[];
  orders: BranchOrder[];
  isDemoMode?: boolean;
  onLocalReviewUpdated?: (review: StoreReview) => void;
  onToast: (message: string) => void;
}

export const StoreReputationTab: React.FC<StoreReputationTabProps> = ({
  storeId,
  storeName,
  reviews,
  orders,
  isDemoMode = false,
  onLocalReviewUpdated,
  onToast,
}) => {
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      computeStoreReputationSummary({
        storeId,
        reviews,
        orders: orders.map((o) => ({
          id: o.id,
          status: o.status,
          createdAt: o.createdAt || o.horario,
          updatedAt: o.updatedAt || o.completedAt || o.horario,
        })),
      }),
    [storeId, reviews, orders]
  );

  const storeReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.storeId === storeId)
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')),
    [reviews, storeId]
  );

  const handleReplySubmit = async (review: StoreReview) => {
    const text = (replyDrafts[review.id] || '').trim();
    if (!text) {
      onToast('Escreva uma resposta antes de enviar.');
      return;
    }
    setBusyId(review.id);
    try {
      if (!isDemoMode) {
        await replyToStoreReviewFirestore(review.id, text).catch(() => false);
      }
      onLocalReviewUpdated?.({
        ...review,
        storeReply: text,
        storeRepliedAt: new Date().toISOString(),
      });
      setActiveReplyId(null);
      onToast('Resposta publicada na avaliação do cliente.');
    } finally {
      setBusyId(null);
    }
  };

  const handleFlagReview = async (review: StoreReview) => {
    if (review.flaggedForModeration) return;
    setBusyId(review.id);
    try {
      if (!isDemoMode) {
        await flagStoreReviewFirestore(review.id, 'Solicitação de revisão pelo lojista').catch(() => false);
      }
      onLocalReviewUpdated?.({
        ...review,
        flaggedForModeration: true,
        flaggedReason: 'Solicitação de revisão pelo lojista',
        flaggedAt: new Date().toISOString(),
      });
      onToast('Avaliação sinalizada para moderação do Saborô.');
    } finally {
      setBusyId(null);
    }
  };

  const { qualitySealCriteria: crit } = summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#1F1A17] inline-flex items-center gap-2">
            <Award className="h-5 w-5 text-[#C62F2B]" />
            Avaliações da minha loja
          </h2>
          <p className="text-xs text-[#6B5D52] mt-0.5">
            {storeName} · Notas e comentários de clientes são verificados e imutáveis.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold ${
            summary.qualitySeal ? 'text-emerald-700' : 'text-[#6B5D52]'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          {summary.qualitySeal ? 'Selo Qualidade Saborô Ativo' : 'Selo Qualidade em construção'}
        </span>
      </div>

      {/* Overview & Seal Criteria */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[#E9DCC8] bg-white p-5 flex items-center gap-5">
          <div className="text-center pr-5 border-r border-[#EFE3D1] shrink-0">
            <p className="text-3xl font-extrabold text-[#1F1A17] tabular-nums">
              {summary.totalReviews > 0 ? summary.averageRating.toFixed(1) : '—'}
            </p>
            <div className="flex items-center justify-center gap-0.5 mt-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`h-3.5 w-3.5 ${
                    s <= Math.round(summary.averageRating)
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-[#DECDB6]'
                  }`}
                />
              ))}
            </div>
            <p className="text-[11px] text-[#6B5D52] mt-1 tabular-nums">
              {summary.totalReviews} avaliações
            </p>
          </div>

          <div className="flex-1 space-y-1.5">
            {([5, 4, 3, 2, 1] as const).map((star) => {
              const count = summary.ratingDistribution[star];
              const pct =
                summary.totalReviews > 0 ? Math.round((count / summary.totalReviews) * 100) : 0;
              return (
                <div key={star} className="grid grid-cols-[26px_1fr_34px] items-center gap-2 text-xs">
                  <span className="font-bold text-[#5C4E44] tabular-nums">{star}★</span>
                  <div className="h-2 rounded-full bg-[#F3ECE0] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-right text-[#6B5D52] tabular-nums">{count}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-[#E9DCC8] bg-[#FCF9F4] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1F1A17]">Critérios do Selo Qualidade Saborô</h3>
            <span className="text-xs font-bold text-[#C62F2B]">
              {summary.qualitySeal ? 'Conquistado' : 'Automático'}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#5C4E44]">Nota média mínima ({QUALITY_SEAL_THRESHOLDS.minRating}★)</span>
              <span className={`font-bold tabular-nums ${crit.currentRating >= crit.minRating ? 'text-emerald-700' : 'text-[#1F1A17]'}`}>
                {crit.currentRating.toFixed(1)}★
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5C4E44]">Avaliações nos últimos 30 dias (mín. {QUALITY_SEAL_THRESHOLDS.minRecentReviews})</span>
              <span className={`font-bold tabular-nums ${crit.recentReviews30d >= crit.minRecentReviews ? 'text-emerald-700' : 'text-[#1F1A17]'}`}>
                {crit.recentReviews30d} / {crit.minRecentReviews}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5C4E44]">Taxa de cancelamento máxima ({QUALITY_SEAL_THRESHOLDS.maxCancelRatePct}%)</span>
              <span className={`font-bold tabular-nums ${crit.cancelRatePct <= crit.maxCancelRatePct ? 'text-emerald-700' : 'text-rose-700'}`}>
                {crit.cancelRatePct.toFixed(1)}%
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Reviews List */}
      <section className="rounded-2xl border border-[#E9DCC8] bg-white p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#1F1A17] pb-2 border-b border-[#EFE3D1]">
          Avaliações de clientes ({storeReviews.length})
        </h3>

        {storeReviews.length === 0 ? (
          <div className="py-6 text-center space-y-1">
            <p className="text-sm font-semibold text-[#1F1A17]">Nenhuma avaliação recebida ainda</p>
            <p className="text-xs text-[#6B5D52]">
              Assim que pedidos forem concluídos, os clientes poderão avaliar pelo acompanhamento do pedido.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F3ECE0]">
            {storeReviews.map((review) => {
              const dateText = new Date(review.createdAt).toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              });
              const isEditingReply = activeReplyId === review.id;

              return (
                <div key={review.id} className="py-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#1F1A17]">{review.customerName}</p>
                      <p className="text-[11px] text-[#6B5D52] tabular-nums">
                        Pedido #{review.orderCode || review.orderId} · {dateText}
                        {review.tags.length > 0 ? ` · ${review.tags.join(', ')}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-4 w-4 ${
                            s <= review.rating ? 'fill-amber-400 text-amber-500' : 'text-[#DECDB6]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {review.comment && (
                    <p className="text-sm text-[#3D332C] leading-relaxed">{review.comment}</p>
                  )}

                  {review.storeReply && (
                    <div className="rounded-xl bg-[#FAF7F2] border border-[#E9DCC8] p-3 text-xs text-[#4A3E35] space-y-1">
                      <p className="font-bold text-[#1F1A17]">Resposta da loja</p>
                      <p>{review.storeReply}</p>
                    </div>
                  )}

                  {isEditingReply ? (
                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={2}
                        maxLength={400}
                        value={replyDrafts[review.id] ?? review.storeReply ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                        }
                        placeholder="Escreva uma resposta cordial ao cliente..."
                        className="w-full rounded-xl border border-[#DECDB6] bg-[#FCF9F4] p-2.5 text-xs text-[#1F1A17]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === review.id}
                          onClick={() => void handleReplySubmit(review)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-[#C62F2B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Enviar resposta
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveReplyId(null)}
                          className="min-h-[38px] px-3 rounded-xl border border-[#DECDB6] text-xs font-semibold text-[#5C4E44] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [review.id]: review.storeReply || '',
                          }));
                          setActiveReplyId(review.id);
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-[#FAF7F2] border border-[#DECDB6] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquareReply className="h-3.5 w-3.5 text-[#C62F2B]" />
                        {review.storeReply ? 'Atualizar resposta' : 'Responder cliente'}
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(review.flaggedForModeration) || busyId === review.id}
                        onClick={() => void handleFlagReview(review)}
                        className="min-h-[36px] px-3 rounded-lg bg-white border border-[#E9DCC8] text-xs font-semibold text-[#6B5D52] hover:text-rose-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Flag className="h-3.5 w-3.5" />
                        {review.flaggedForModeration ? 'Sinalizada para moderação' : 'Sinalizar'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
