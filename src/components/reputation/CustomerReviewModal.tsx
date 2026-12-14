import React, { useState } from 'react';
import { Check, Star, X } from 'lucide-react';
import {
  REVIEW_CATEGORY_TAGS,
  ReviewCategoryTag,
  StoreReview,
} from '../../types/reputation';
import { createStoreReviewFirestore } from '../../firebase';
import { isDemoStoreId } from '../../utils/demoMode';

interface CustomerReviewModalProps {
  open: boolean;
  storeId: string;
  storeName: string;
  orderId: string;
  orderCode?: string;
  customerName: string;
  onClose: () => void;
  onSubmitted: (review: StoreReview) => void;
  onToast: (message: string) => void;
}

export const CustomerReviewModal: React.FC<CustomerReviewModalProps> = ({
  open,
  storeId,
  storeName,
  orderId,
  orderCode,
  customerName,
  onClose,
  onSubmitted,
  onToast,
}) => {
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<ReviewCategoryTag[]>(['Comida']);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const toggleTag = (tag: ReviewCategoryTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const saved = isDemoStoreId(storeId)
        ? null
        : await createStoreReviewFirestore({
            storeId,
            orderId,
            orderCode,
            customerName,
            rating,
            tags: selectedTags,
            comment,
          });

      const finalReview: StoreReview = saved || {
        id: `order-${orderId}`,
        storeId,
        orderId,
        orderCode,
        customerUid: 'local-customer',
        customerName: customerName || 'Cliente Saborô',
        rating,
        tags: selectedTags,
        comment: comment.trim(),
        createdAt: new Date().toISOString(),
      };

      onSubmitted(finalReview);
      onToast('Avaliação enviada! Obrigado por ajudar outros clientes.');
      onClose();
    } catch {
      onToast('Não foi possível enviar a avaliação. Verifique se este pedido já foi avaliado.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Avaliar pedido em ${storeName}`}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FDF6EC] border border-[#E9DCC8] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#C62F2B]">Pedido entregue</p>
            <h3 className="text-lg font-extrabold text-[#1F1A17]">Avaliar {storeName}</h3>
            <p className="text-xs text-[#6B5D52]">
              Pedido #{orderCode || orderId} · Sua nota é verificada e não pode ser alterada pela loja.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full bg-white border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] cursor-pointer"
            aria-label="Fechar avaliação"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Star Selector */}
        <div className="rounded-2xl bg-white border border-[#E9DCC8] p-4 text-center space-y-2">
          <p className="text-xs font-bold text-[#5C4E44]">Quantas estrelas você dá?</p>
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                aria-label={`${star} estrelas`}
              >
                <Star
                  className={`h-8 w-8 ${
                    star <= rating ? 'fill-amber-400 text-amber-500' : 'text-[#D8C9B4]'
                  }`}
                />
              </button>
            ))}
          </div>
          <p className="text-xs font-bold text-[#1F1A17] tabular-nums">{rating} de 5 estrelas</p>
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#1F1A17]">O que mais se destacou?</p>
          <div className="flex flex-wrap gap-2">
            {REVIEW_CATEGORY_TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#C62F2B] text-white border-[#C62F2B]'
                      : 'bg-white text-[#5C4E44] border-[#DECDB6]'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Comment */}
        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-[#1F1A17]">Comentário (opcional)</span>
          <textarea
            rows={3}
            maxLength={500}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Conte como foi a comida, embalagem ou entrega..."
            className="w-full rounded-xl border border-[#DECDB6] bg-white p-3 text-sm text-[#1F1A17] resize-none"
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[48px] rounded-2xl bg-[#C62F2B] hover:bg-[#A92420] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Check className="h-4 w-4" />
          {submitting ? 'Enviando avaliação...' : 'Publicar avaliação'}
        </button>
      </form>
    </div>
  );
};
