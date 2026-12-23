export type FlyerPaletteId =
  | 'acai'
  | 'pizza'
  | 'hamburguer'
  | 'sucos'
  | 'japonesa'
  | 'frango'
  | 'sobremesas'
  | 'marmitas';

export type FlyerPaletteSelection = 'auto' | 'template' | FlyerPaletteId;

export interface FlyerPalette {
  id: FlyerPaletteId;
  label: string;
  shortDesc: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  textColor: string;
  priceBg: string;
  priceText: string;
  glowColor: string;
}

export const FLYER_CATEGORY_PALETTES: readonly FlyerPalette[] = [
  {
    id: 'acai',
    label: 'Açaí',
    shortDesc: 'Roxo e amarelo',
    primaryColor: '#5B21B6',
    secondaryColor: '#2E1065',
    accentColor: '#FACC15',
    textColor: '#FFFFFF',
    priceBg: '#FFFFFF',
    priceText: '#4C1D95',
    glowColor: 'rgba(250, 204, 21, 0.28)',
  },
  {
    id: 'pizza',
    label: 'Pizza',
    shortDesc: 'Vermelho e dourado',
    primaryColor: '#C81E1E',
    secondaryColor: '#7F1D1D',
    accentColor: '#FBBF24',
    textColor: '#FFFFFF',
    priceBg: '#FFFFFF',
    priceText: '#991B1B',
    glowColor: 'rgba(251, 191, 36, 0.26)',
  },
  {
    id: 'hamburguer',
    label: 'Hambúrguer',
    shortDesc: 'Preto e amarelo',
    primaryColor: '#18181B',
    secondaryColor: '#09090B',
    accentColor: '#FACC15',
    textColor: '#FFFFFF',
    priceBg: '#FACC15',
    priceText: '#111827',
    glowColor: 'rgba(250, 204, 21, 0.24)',
  },
  {
    id: 'sucos',
    label: 'Sucos',
    shortDesc: 'Verde e laranja',
    primaryColor: '#15803D',
    secondaryColor: '#064E3B',
    accentColor: '#FB923C',
    textColor: '#FFFFFF',
    priceBg: '#FFFFFF',
    priceText: '#166534',
    glowColor: 'rgba(251, 146, 60, 0.28)',
  },
  {
    id: 'japonesa',
    label: 'Comida japonesa',
    shortDesc: 'Preto e vermelho',
    primaryColor: '#171717',
    secondaryColor: '#0A0A0A',
    accentColor: '#E11D48',
    textColor: '#FFFFFF',
    priceBg: '#E11D48',
    priceText: '#FFFFFF',
    glowColor: 'rgba(225, 29, 72, 0.26)',
  },
  {
    id: 'frango',
    label: 'Frango',
    shortDesc: 'Laranja e amarelo',
    primaryColor: '#EA580C',
    secondaryColor: '#9A3412',
    accentColor: '#FDE047',
    textColor: '#FFFFFF',
    priceBg: '#FFFFFF',
    priceText: '#C2410C',
    glowColor: 'rgba(253, 224, 71, 0.28)',
  },
  {
    id: 'sobremesas',
    label: 'Sobremesas',
    shortDesc: 'Rosa e creme',
    primaryColor: '#FCE7F3',
    secondaryColor: '#FFF7ED',
    accentColor: '#DB2777',
    textColor: '#4A0E2A',
    priceBg: '#DB2777',
    priceText: '#FFFFFF',
    glowColor: 'rgba(219, 39, 119, 0.14)',
  },
  {
    id: 'marmitas',
    label: 'Marmitas e refeições',
    shortDesc: 'Terracota e bege',
    primaryColor: '#B45309',
    secondaryColor: '#7C2D12',
    accentColor: '#F5E6CC',
    textColor: '#FFFBF5',
    priceBg: '#F5E6CC',
    priceText: '#7C2D12',
    glowColor: 'rgba(245, 230, 204, 0.24)',
  },
];

const PALETTE_MAP: Record<FlyerPaletteId, FlyerPalette> = FLYER_CATEGORY_PALETTES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<FlyerPaletteId, FlyerPalette>
);

function normalizeSearchText(raw?: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const DETECTION_RULES: Array<{ id: FlyerPaletteId; keywords: string[] }> = [
  {
    id: 'acai',
    keywords: ['acai', 'barca tropical', 'tigela de acai', 'copo acai', 'creme de cupuacu', 'cupuacu'],
  },
  {
    id: 'japonesa',
    keywords: [
      'japones',
      'japonesa',
      'sushi',
      'sashimi',
      'temaki',
      'uramaki',
      'hossomaki',
      'hot roll',
      'yakisoba',
      'guioza',
      'poke',
      'niguiri',
      'combinado',
    ],
  },
  {
    id: 'pizza',
    keywords: [
      'pizza',
      'calabresa',
      'marguerita',
      'mussarela',
      'portuguesa',
      'catupiry',
      'frango com catupiry',
      'quatro queijos',
      'pepperoni',
      'borda recheada',
      'calzone',
      'esfiha',
    ],
  },
  {
    id: 'hamburguer',
    keywords: [
      'hamburguer',
      'hamburger',
      'burger',
      'x-burger',
      'x-bacon',
      'x-salada',
      'x-tudo',
      'x-frango',
      'smash',
      'cheeseburger',
      'sanduiche',
      'artisan burger',
      'pao brioche',
    ],
  },
  {
    id: 'sucos',
    keywords: [
      'suco',
      'vitamina',
      'detox',
      'smoothie',
      'limonada',
      'polpa',
      'laranja natural',
      'agua de coco',
      'refresco',
    ],
  },
  {
    id: 'frango',
    keywords: [
      'frango',
      'galeto',
      'tulipa',
      'coxinha da asa',
      'asa de frango',
      'frango frito',
      'empanado',
      'crispy chicken',
      'nuggets',
      'sobrecoxa',
      'balde de frango',
    ],
  },
  {
    id: 'sobremesas',
    keywords: [
      'sobremesa',
      'doce',
      'bolo',
      'torta',
      'brownie',
      'pudim',
      'brigadeiro',
      'mousse',
      'sorvete',
      'gelato',
      'milk-shake',
      'milkshake',
      'casquinha',
      'petit gateau',
      'churros',
      'waffle',
      'cookie',
      'nutella',
      'palha italiana',
      'pavê',
      'pave',
      'docinho',
    ],
  },
  {
    id: 'marmitas',
    keywords: [
      'marmita',
      'marmitex',
      'refeicao',
      'prato feito',
      'pf',
      'almoco',
      'jantar',
      'feijoada',
      'strogonoff',
      'estrogonofe',
      'parmegiana',
      'lasanha',
      'executivo',
      'espetinho',
      'churrasco',
      'picanha',
      'baiao',
      'tropeiro',
      'panela',
      'comida caseira',
    ],
  },
];

function containsKeyword(haystack: string, keyword: string): boolean {
  if (!haystack || !keyword) return false;
  if (keyword.length <= 2) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(haystack);
  }
  return haystack.includes(keyword);
}

export function getFlyerPaletteById(id?: string | null): FlyerPalette | null {
  if (!id) return null;
  return PALETTE_MAP[id as FlyerPaletteId] || null;
}

export function detectProductFlyerPalette(input?: {
  category?: string;
  name?: string;
  description?: string;
} | null): FlyerPalette | null {
  if (!input) return null;

  // 1. Prioriza correspondência direta na categoria cadastrada do produto
  const catText = normalizeSearchText(input.category);
  if (catText) {
    for (const rule of DETECTION_RULES) {
      if (rule.keywords.some((kw) => containsKeyword(catText, kw))) {
        return PALETTE_MAP[rule.id];
      }
    }
  }

  // 2. Depois analisa o nome do produto
  const nameText = normalizeSearchText(input.name);
  if (nameText) {
    for (const rule of DETECTION_RULES) {
      if (rule.keywords.some((kw) => containsKeyword(nameText, kw))) {
        return PALETTE_MAP[rule.id];
      }
    }
  }

  // 3. Por fim analisa a descrição
  const descText = normalizeSearchText(input.description);
  if (descText) {
    for (const rule of DETECTION_RULES) {
      if (rule.keywords.some((kw) => containsKeyword(descText, kw))) {
        return PALETTE_MAP[rule.id];
      }
    }
  }

  return null;
}

export function resolveActiveFlyerPalette(
  selection: FlyerPaletteSelection | undefined,
  product?: { category?: string; name?: string; description?: string } | null
): { palette: FlyerPalette | null; detected: FlyerPalette | null; isAuto: boolean } {
  const detected = detectProductFlyerPalette(product);
  if (selection === 'template') {
    return { palette: null, detected, isAuto: false };
  }
  if (selection && selection !== 'auto') {
    const chosen = getFlyerPaletteById(selection);
    return { palette: chosen, detected, isAuto: false };
  }
  return { palette: detected, detected, isAuto: true };
}
