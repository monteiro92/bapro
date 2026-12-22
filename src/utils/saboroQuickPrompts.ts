import type { SaboroIaMenuItemPayload, SaboroIaStorePayload } from './saboroIaClient';

export const SURPRISE_PROMPT_LABEL = 'Me surpreenda';
export const FALLBACK_PROMPT_LABEL = 'Promoções de hoje';

export type FortalezaPeriod = 'almoco' | 'tarde' | 'noite' | 'madrugada_manha';

const PERIOD_CANDIDATES: Record<FortalezaPeriod, string[]> = {
  almoco: ['Marmita caprichada', 'Prato feito até R$ 25', 'Almoço para a família'],
  tarde: ['Açaí bem gelado', 'Salgado com bebida', 'Um docinho agora'],
  noite: ['Hambúrguer caprichado', 'Pizza para dividir', 'Combo para o casal'],
  madrugada_manha: ['O que está aberto agora?', 'Lanche rápido', 'Entrega grátis'],
};

function normalizeText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getEffectiveItemPrice(item: SaboroIaMenuItemPayload): number {
  if (item.isOfferActive && typeof item.offerPrice === 'number' && item.offerPrice > 0) {
    return item.offerPrice;
  }
  return Number.isFinite(item.price) ? item.price : Infinity;
}

function itemSearchText(store: SaboroIaStorePayload, item: SaboroIaMenuItemPayload): string {
  return normalizeText(
    [item.name, item.category, item.tag, item.description, store.category, store.name]
      .filter(Boolean)
      .join(' ')
  );
}

function itemOwnText(item: SaboroIaMenuItemPayload): string {
  return normalizeText([item.name, item.category, item.tag, item.description].filter(Boolean).join(' '));
}

export function getFortalezaHour(now: Date = new Date()): number {
  try {
    const raw = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Fortaleza',
      hour: 'numeric',
      hour12: false,
    }).format(now);
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      return parsed % 24;
    }
  } catch {
    // Fallback para UTC-3 (Fortaleza não adota horário de verão)
  }
  return (now.getUTCHours() + 21) % 24;
}

export function getFortalezaPeriod(hour: number): FortalezaPeriod {
  if (hour >= 10 && hour < 14) return 'almoco';
  if (hour >= 14 && hour < 18) return 'tarde';
  if (hour >= 18 && hour < 23) return 'noite';
  return 'madrugada_manha';
}

function isFreeDeliveryStore(store: SaboroIaStorePayload): boolean {
  const fee = normalizeText(store.deliveryFeeText || '');
  return (
    fee.includes('gratis') ||
    fee.includes('free') ||
    /\br\$\s*0(?:[.,]00)?\b/.test(fee)
  );
}

function suggestionMatchesOpenStores(
  label: string,
  openStores: SaboroIaStorePayload[]
): boolean {
  if (openStores.length === 0) return false;

  const entries: Array<{ store: SaboroIaStorePayload; item: SaboroIaMenuItemPayload }> = [];
  for (const store of openStores) {
    for (const item of store.menu || []) {
      if (item && String(item.name || '').trim()) {
        entries.push({ store, item });
      }
    }
  }

  switch (label) {
    case 'O que está aberto agora?':
      return openStores.length > 0;

    case 'Entrega grátis':
      return openStores.some(isFreeDeliveryStore);

    case 'Marmita caprichada':
      return entries.some(({ store, item }) =>
        /\b(marmita|marmitex|quentinha|executivo|prato feito|pf|refeicao|almoco)\b/.test(
          itemSearchText(store, item)
        )
      );

    case 'Prato feito até R$ 25':
      return entries.some(({ store, item }) => {
        const price = getEffectiveItemPrice(item);
        if (price > 25) return false;
        const own = itemOwnText(item);
        const isDrinkOrDessertOnly =
          /\b(suco|agua|coca|guarana|refrigerante|lata|garrafa|cafe|cha|vitamina|brigadeiro|pudim|bolo)\b/.test(
            own
          ) && !/\b(prato|pf|marmita|marmitex|executivo|almoco|refeicao|feijoada|bife|frango|carne|picanha|arroz|feijao)\b/.test(own);
        if (isDrinkOrDessertOnly) return false;
        return (
          /\b(prato|pf|marmita|marmitex|executivo|almoco|refeicao|feijoada|strogonoff|bife|frango|carne|picanha|arroz|feijao)\b/.test(
            itemOwnText(item)
          ) || normalizeText(store.category).includes('restaurante')
        );
      });

    case 'Almoço para a família':
      return entries.some(({ store, item }) => {
        const text = itemSearchText(store, item);
        return /\b(familia|family|2 pessoas|3 pessoas|4 pessoas|porcao|travessa|balde|kit|combo|grande|churrasco|picanha|parmegiana|carne de sol|feijoada|frango assado|almoco)\b/.test(
          text
        );
      });

    case 'Açaí bem gelado':
      return entries.some(({ store, item }) =>
        /\b(acai|tigela de acai|copo acai)\b/.test(itemSearchText(store, item))
      );

    case 'Salgado com bebida': {
      const hasSalgado = entries.some(({ item }) =>
        /\b(salgado|coxinha|pastel|empada|esfiha|enrolad|kibe|quibe|pao de queijo|torta salgada|bolinha|risole|croissant|sanduiche|misto|bauru|batata)\b/.test(
          itemOwnText(item)
        )
      );
      const hasBebida = entries.some(({ item }) =>
        /\b(bebida|refrigerante|coca|guarana|suco|agua|lata|garrafa|vitamina|cafe|cha|milk|energetico|smoothie)\b/.test(
          itemOwnText(item)
        )
      );
      return hasSalgado && hasBebida;
    }

    case 'Um docinho agora':
      return entries.some(({ item }) =>
        /\b(doce|sobremesa|bolo|torta|brownie|brigadeiro|pudim|sorvete|milk|shake|cookie|churros|waffle|crepe|mousse|acai|ninho|nutella|chocolate|beijinho|trufa|petit|palha|banoffee|cheesecake|donut|cupcake)\b/.test(
          itemOwnText(item)
        )
      );

    case 'Hambúrguer caprichado':
      return entries.some(({ store, item }) =>
        /\b(hamburguer|burger|smash|x-bacon|x-salada|x-tudo|x-burguer|artesanal|cheddar|blend|cheeseburger)\b/.test(
          itemSearchText(store, item)
        )
      );

    case 'Pizza para dividir':
      return entries.some(({ store, item }) =>
        /\b(pizza|calabresa|portuguesa|marguerita|mussarela|quatro queijos|catupiry)\b/.test(
          itemSearchText(store, item)
        )
      );

    case 'Combo para o casal':
      return entries.some(({ item }) =>
        /\b(combo|casal|duplo|dupla|box|kit|2\s+smash|2\s+burger|dois|par)\b/.test(
          itemOwnText(item)
        )
      );

    case 'Lanche rápido':
      return entries.some(({ store, item }) =>
        /\b(lanche|burger|hamburguer|smash|sanduiche|hot dog|cachorro|pastel|coxinha|salgado|esfiha|wrap|tapioca|misto|bauru|pizza|batata|porcao)\b/.test(
          itemSearchText(store, item)
        )
      );

    default:
      return false;
  }
}

export function buildSaboroQuickPrompts(
  openStores: SaboroIaStorePayload[],
  now: Date = new Date()
): string[] {
  const period = getFortalezaPeriod(getFortalezaHour(now));
  const candidates = PERIOD_CANDIDATES[period];

  const matched = candidates.filter((label) =>
    suggestionMatchesOpenStores(label, openStores)
  );

  const result = matched.slice(0, 3);
  if (result.length < 3) {
    result.push(FALLBACK_PROMPT_LABEL);
  }
  result.push(SURPRISE_PROMPT_LABEL);
  return result;
}

export interface RandomMenuSuggestion {
  storeName: string;
  itemName: string;
  effectivePrice: number;
}

export function pickRandomMenuItem(
  openStores: SaboroIaStorePayload[]
): RandomMenuSuggestion | null {
  const pool: RandomMenuSuggestion[] = [];
  for (const store of openStores) {
    for (const item of store.menu || []) {
      const name = String(item?.name || '').trim();
      if (!name) continue;
      const effectivePrice = getEffectiveItemPrice(item);
      pool.push({
        storeName: store.name,
        itemName: name,
        effectivePrice: Number.isFinite(effectivePrice) ? effectivePrice : 0,
      });
    }
  }
  if (pool.length === 0) return null;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] || null;
}
