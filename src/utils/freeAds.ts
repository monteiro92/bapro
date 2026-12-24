import type {
  FreeAdDurationDays,
  FreeAdGrantDoc,
  FreeAdSpaceKey,
} from '../types/saboro';

export const FREE_AD_DURATION_OPTIONS: ReadonlyArray<{
  days: FreeAdDurationDays;
  label: string;
  shortLabel: string;
}> = [
  { days: 3, label: '3 dias', shortLabel: '3d' },
  { days: 7, label: '7 dias (semanal)', shortLabel: '7d' },
  { days: 30, label: '30 dias', shortLabel: '30d' },
  { days: 60, label: '60 dias', shortLabel: '60d' },
];

export const FREE_AD_SPACE_OPTIONS: ReadonlyArray<{
  key: FreeAdSpaceKey;
  label: string;
  description: string;
}> = [
  {
    key: 'stories',
    label: 'Histórias',
    description: 'Carrossel de histórias no topo do app',
  },
  {
    key: 'cards_topo',
    label: 'Cards do topo',
    description: 'Cards promocionais horizontais no topo',
  },
  {
    key: 'banner_topo',
    label: 'Banner do topo',
    description: 'Banner principal de destaque no topo',
  },
  {
    key: 'patrocinado',
    label: 'Patrocinado',
    description: 'Espaço "Em destaque · Patrocinado"',
  },
  {
    key: 'entrega_gratis',
    label: 'Entrega grátis',
    description: 'Vitrine "Entrega grátis" da tela inicial',
  },
  {
    key: 'fome_20m',
    label: 'FOME 20 min',
    description: 'Botão e lista de entrega rápida (20 min)',
  },
];

export const FREE_AD_SPACE_KEYS: ReadonlyArray<FreeAdSpaceKey> =
  FREE_AD_SPACE_OPTIONS.map((item) => item.key);

export const FREE_AD_SPACE_LABEL_MAP: Record<FreeAdSpaceKey, string> =
  FREE_AD_SPACE_OPTIONS.reduce(
    (acc, item) => {
      acc[item.key] = item.label;
      return acc;
    },
    {} as Record<FreeAdSpaceKey, string>
  );

export function getFreeAdDurationLabel(days: FreeAdDurationDays): string {
  return (
    FREE_AD_DURATION_OPTIONS.find((item) => item.days === days)?.label ||
    `${days} dias`
  );
}

export function formatFreeAdDate(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(ms));
}

export interface FreeAdTimingSummary {
  effectiveStatus: 'active' | 'expired' | 'ended';
  isActive: boolean;
  isExpired: boolean;
  isEnded: boolean;
  remainingMs: number;
  remainingDays: number;
  statusLine: string;
  remainingLabel: string;
}

export function computeFreeAdTiming(
  grant: Pick<FreeAdGrantDoc, 'status' | 'endsAt'>,
  nowMs: number = Date.now()
): FreeAdTimingSummary {
  const endsMs = Date.parse(grant.endsAt || '');
  const rawRemainingMs = Number.isFinite(endsMs) ? Math.max(0, endsMs - nowMs) : 0;

  if (grant.status === 'ended') {
    return {
      effectiveStatus: 'ended',
      isActive: false,
      isExpired: false,
      isEnded: true,
      remainingMs: 0,
      remainingDays: 0,
      statusLine: 'Encerrado · saiu do ar sem cobrança',
      remainingLabel: '0 dias',
    };
  }

  if (grant.status === 'expired' || rawRemainingMs <= 0) {
    return {
      effectiveStatus: 'expired',
      isActive: false,
      isExpired: true,
      isEnded: false,
      remainingMs: 0,
      remainingDays: 0,
      statusLine: 'Vencido · saiu do ar automaticamente',
      remainingLabel: '0 dias',
    };
  }

  const remainingDays = Math.max(1, Math.ceil(rawRemainingMs / 86400000));
  const remainingLabel =
    remainingDays === 1 ? '1 dia restante' : `${remainingDays} dias restantes`;
  const statusLine =
    remainingDays === 1
      ? 'Anúncios grátis · falta 1 dia'
      : `Anúncios grátis · faltam ${remainingDays} dias`;

  return {
    effectiveStatus: 'active',
    isActive: true,
    isExpired: false,
    isEnded: false,
    remainingMs: rawRemainingMs,
    remainingDays,
    statusLine,
    remainingLabel,
  };
}

export function isFreeAdSpaceActive(
  grant: FreeAdGrantDoc | null | undefined,
  space: FreeAdSpaceKey,
  nowMs: number = Date.now()
): boolean {
  if (!grant) return false;
  if (!Array.isArray(grant.spaces) || !grant.spaces.includes(space)) return false;
  return computeFreeAdTiming(grant, nowMs).isActive;
}
