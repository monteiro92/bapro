import { isCancelledOrderStatus, parseOrderDate } from '../utils/orderIntegrity';

export type ReviewCategoryTag = 'Comida' | 'Entrega' | 'Atendimento' | 'Embalagem';

export const REVIEW_CATEGORY_TAGS: ReviewCategoryTag[] = [
  'Comida',
  'Entrega',
  'Atendimento',
  'Embalagem',
];

export interface StoreReview {
  id: string;
  storeId: string;
  orderId: string;
  orderCode?: string;
  customerUid: string;
  customerName: string;
  rating: number;
  tags: ReviewCategoryTag[];
  comment: string;
  createdAt: string;
  storeReply?: string;
  storeRepliedAt?: string;
  flaggedForModeration?: boolean;
  flaggedReason?: string;
  flaggedAt?: string;
}

export interface RatingDistribution {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

export interface QualitySealCriteria {
  minRating: number;
  minRecentReviews: number;
  maxCancelRatePct: number;
  currentRating: number;
  recentReviews30d: number;
  cancelRatePct: number;
}

export interface StoreReputationSummary {
  storeId: string;
  averageRating: number;
  totalReviews: number;
  last30DaysCount: number;
  qualitySeal: boolean;
  qualitySealLabel: string;
  qualitySealCriteria: QualitySealCriteria;
  ratingDistribution: RatingDistribution;
  topTags: Array<{ tag: ReviewCategoryTag; count: number }>;
  updatedAt: string;
}

export const QUALITY_SEAL_THRESHOLDS = {
  minRating: 4.6,
  minRecentReviews: 15,
  maxCancelRatePct: 12,
};

export function computeStoreReputationSummary({
  storeId,
  reviews,
  orders = [],
  nowMs = Date.now(),
}: {
  storeId: string;
  reviews: StoreReview[];
  orders?: Array<{ id: string; status?: string; createdAt?: unknown; updatedAt?: unknown }>;
  nowMs?: number;
}): StoreReputationSummary {
  const storeReviews = reviews.filter((r) => r.storeId === storeId);
  const distribution: RatingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const tagCounts: Record<ReviewCategoryTag, number> = {
    Comida: 0,
    Entrega: 0,
    Atendimento: 0,
    Embalagem: 0,
  };

  let ratingSum = 0;
  let recentReviews30d = 0;
  const cutoff30d = nowMs - 30 * 24 * 60 * 60 * 1000;

  for (const review of storeReviews) {
    const clamped = Math.min(5, Math.max(1, Math.round(Number(review.rating) || 0))) as 1 | 2 | 3 | 4 | 5;
    distribution[clamped] += 1;
    ratingSum += clamped;

    const dt = parseOrderDate(review.createdAt);
    if (dt && dt.getTime() >= cutoff30d) {
      recentReviews30d += 1;
    }

    if (Array.isArray(review.tags)) {
      for (const t of review.tags) {
        if (t in tagCounts) {
          tagCounts[t] += 1;
        }
      }
    }
  }

  const totalReviews = storeReviews.length;
  const averageRating = totalReviews > 0 ? Math.round((ratingSum / totalReviews) * 10) / 10 : 0;

  const recentOrders = orders.filter((o) => {
    const dt = parseOrderDate(o.updatedAt || o.createdAt);
    return !dt || dt.getTime() >= cutoff30d;
  });
  const cancelledRecent = recentOrders.filter((o) => isCancelledOrderStatus(o.status)).length;
  const cancelRatePct =
    recentOrders.length > 0
      ? Math.round((cancelledRecent / recentOrders.length) * 1000) / 10
      : 0;

  const qualitySeal =
    totalReviews >= QUALITY_SEAL_THRESHOLDS.minRecentReviews &&
    recentReviews30d >= QUALITY_SEAL_THRESHOLDS.minRecentReviews &&
    averageRating >= QUALITY_SEAL_THRESHOLDS.minRating &&
    cancelRatePct <= QUALITY_SEAL_THRESHOLDS.maxCancelRatePct;

  const topTags = REVIEW_CATEGORY_TAGS.map((tag) => ({ tag, count: tagCounts[tag] }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  return {
    storeId,
    averageRating,
    totalReviews,
    last30DaysCount: recentReviews30d,
    qualitySeal,
    qualitySealLabel: qualitySeal ? 'Selo Qualidade Saborô' : '',
    qualitySealCriteria: {
      minRating: QUALITY_SEAL_THRESHOLDS.minRating,
      minRecentReviews: QUALITY_SEAL_THRESHOLDS.minRecentReviews,
      maxCancelRatePct: QUALITY_SEAL_THRESHOLDS.maxCancelRatePct,
      currentRating: averageRating,
      recentReviews30d,
      cancelRatePct,
    },
    ratingDistribution: distribution,
    topTags,
    updatedAt: new Date(nowMs).toISOString(),
  };
}
