export const ALLOWED_SCAN_CATEGORIES = [
  'Lanches',
  'Combos',
  'Pizzas',
  'Porções',
  'Bebidas',
  'Açaí',
  'Sobremesas',
] as const;

export type ScanMenuCategory = (typeof ALLOWED_SCAN_CATEGORIES)[number];

export interface ScannedDraftItem {
  id: string;
  nome: string;
  categoria: ScanMenuCategory;
  preco: number | null;
  descricao: string;
  confianca: number;
  selected: boolean;
  source: 'ocr' | 'manual' | 'ai';
}

export interface AiMenuScanItem {
  nome: string;
  categoria: string;
  preco: number | null;
  descricao?: string;
  confianca: number;
}

export interface PreparedMenuPhoto {
  id: string;
  dataUrl: string;
  base64: string;
}

export interface AiComparisonRow {
  item: ScannedDraftItem;
  diffType: 'new' | 'price_updated' | 'matched';
  previousPrice?: number | null;
}

const CATEGORY_NORMALIZER = new Map<string, ScanMenuCategory>([
  ['lanches', 'Lanches'],
  ['lanche', 'Lanches'],
  ['hamburguer', 'Lanches'],
  ['hamburgueres', 'Lanches'],
  ['burger', 'Lanches'],
  ['burgers', 'Lanches'],
  ['sanduiche', 'Lanches'],
  ['sanduiches', 'Lanches'],
  ['salgados', 'Lanches'],
  ['combos', 'Combos'],
  ['combo', 'Combos'],
  ['promocoes', 'Combos'],
  ['pizzas', 'Pizzas'],
  ['pizza', 'Pizzas'],
  ['esfihas', 'Pizzas'],
  ['porcoes', 'Porções'],
  ['porcao', 'Porções'],
  ['petiscos', 'Porções'],
  ['acompanhamentos', 'Porções'],
  ['bebidas', 'Bebidas'],
  ['bebida', 'Bebidas'],
  ['refrigerantes', 'Bebidas'],
  ['sucos', 'Bebidas'],
  ['cervejas', 'Bebidas'],
  ['drinks', 'Bebidas'],
  ['acai', 'Açaí'],
  ['sobremesas', 'Sobremesas'],
  ['sobremesa', 'Sobremesas'],
  ['doces', 'Sobremesas'],
  ['sorvetes', 'Sobremesas'],
]);

export function stripAccentsLower(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizeScanCategory(raw?: string): ScanMenuCategory {
  const clean = stripAccentsLower(raw || '');
  if (CATEGORY_NORMALIZER.has(clean)) {
    return CATEGORY_NORMALIZER.get(clean)!;
  }
  for (const [key, cat] of CATEGORY_NORMALIZER.entries()) {
    if (clean.includes(key)) return cat;
  }
  return 'Lanches';
}

export function parseScanPriceBRL(raw: string): number | null {
  const cleaned = raw
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .replace(/[^0-9.,]/g, '');
  if (!cleaned) return null;

  let normalized = cleaned;
  if (cleaned.includes(',')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if ((cleaned.match(/\./g) || []).length > 1) {
    normalized = cleaned.replace(/\./g, '');
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10000) return null;
  return Math.round(parsed * 100) / 100;
}

export function formatScanPriceInput(price: number | null): string {
  if (price === null || !Number.isFinite(price) || price <= 0) return '';
  return price.toFixed(2).replace('.', ',');
}

export async function resizeImageToJpeg1400(file: File): Promise<PreparedMenuPhoto> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Não foi possível abrir esta foto.'));
      image.src = objectUrl;
    });

    const maxSide = 1400;
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Navegador sem suporte para preparação de imagem.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

    return {
      id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl,
      base64,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function detectHeadingCategory(line: string): ScanMenuCategory | null {
  const clean = stripAccentsLower(line).replace(/[^a-z\s]/g, '').trim();
  if (!clean || clean.length > 30) return null;
  if (CATEGORY_NORMALIZER.has(clean)) {
    return CATEGORY_NORMALIZER.get(clean)!;
  }
  const words = clean.split(/\s+/);
  if (words.length <= 3) {
    for (const word of words) {
      if (CATEGORY_NORMALIZER.has(word)) {
        return CATEGORY_NORMALIZER.get(word)!;
      }
    }
  }
  return null;
}

function inferCategoryFromText(nome: string, currentSection: ScanMenuCategory): ScanMenuCategory {
  const low = stripAccentsLower(nome);
  if (/(pizza|calabresa|portuguesa|marguerita|quatro queijos|mussarela)/.test(low)) return 'Pizzas';
  if (/(acai|tigela|cupuacu)/.test(low)) return 'Açaí';
  if (/(refrigerante|coca|guarana|fanta|suco|agua|cerveja|heineken|skol|lata|2l|600ml|long neck)/.test(low)) {
    return 'Bebidas';
  }
  if (/(combo|trio)/.test(low)) return 'Combos';
  if (/(porcao|batata frita|aneis de cebola|calabresa acebolada|isca|fritas)/.test(low)) return 'Porções';
  if (/(pudim|bolo|torta|brownie|sorvete|petit gateau|mousse|sobremesa)/.test(low)) return 'Sobremesas';
  return currentSection;
}

export function parseOcrTextToMenuItems(rawText: string): ScannedDraftItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/[|•·_]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 2);

  let currentCategory: ScanMenuCategory = 'Lanches';
  const items: ScannedDraftItem[] = [];
  const seenNames = new Set<string>();

  const priceRegex = /(?:R\$\s*)?(\d{1,4}(?:[.,]\d{2}))(?:\s*$|\s+.*$)/i;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    const hasDigits = /\d/.test(line);
    if (!hasDigits) {
      const detectedCat = detectHeadingCategory(line);
      if (detectedCat) {
        currentCategory = detectedCat;
        continue;
      }
    }

    const priceMatch = line.match(priceRegex);
    if (!priceMatch) {
      continue;
    }

    const priceVal = parseScanPriceBRL(priceMatch[1]);
    if (priceVal === null) continue;

    const matchIndex = priceMatch.index ?? line.length;
    const rawNamePart = line
      .slice(0, matchIndex)
      .replace(/R\$/gi, '')
      .replace(/[-.:]+$/g, '')
      .trim();

    if (rawNamePart.length < 2) {
      // Price on its own line: check previous line for item name
      const prevLine = i > 0 ? lines[i - 1] : '';
      if (prevLine && !priceRegex.test(prevLine) && !detectHeadingCategory(prevLine)) {
        const cleanPrev = prevLine.replace(/[-.:]+$/g, '').trim();
        const dedupKey = `${stripAccentsLower(cleanPrev)}:${priceVal}`;
        if (cleanPrev.length >= 2 && !seenNames.has(dedupKey)) {
          seenNames.add(dedupKey);
          items.push({
            id: `ocr-${items.length + 1}-${Date.now()}`,
            nome: cleanPrev.slice(0, 120),
            categoria: inferCategoryFromText(cleanPrev, currentCategory),
            preco: priceVal,
            descricao: '',
            confianca: 0.65,
            selected: true,
            source: 'ocr',
          });
        }
      }
      continue;
    }

    let nome = rawNamePart;
    let descricao = '';
    const parenMatch = rawNamePart.match(/^(.{3,}?)\s*\(([^)]{3,})\)$/);
    if (parenMatch) {
      nome = parenMatch[1].trim();
      descricao = parenMatch[2].trim();
    } else if (rawNamePart.includes(' - ')) {
      const splitIdx = rawNamePart.indexOf(' - ');
      const left = rawNamePart.slice(0, splitIdx).trim();
      const right = rawNamePart.slice(splitIdx + 3).trim();
      if (left.length >= 3 && right.length >= 3) {
        nome = left;
        descricao = right;
      }
    }

    if (nome.length < 2) continue;

    // Look ahead one line for description if not a price or heading
    if (!descricao && i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      if (
        nextLine.length >= 6 &&
        nextLine.length <= 140 &&
        !priceRegex.test(nextLine) &&
        !detectHeadingCategory(nextLine) &&
        /[a-zA-ZÀ-ÿ]/.test(nextLine)
      ) {
        descricao = nextLine;
        i += 1;
      }
    }

    const dedupKey = `${stripAccentsLower(nome)}:${priceVal}`;
    if (seenNames.has(dedupKey)) continue;
    seenNames.add(dedupKey);

    items.push({
      id: `ocr-${items.length + 1}-${Date.now()}`,
      nome: nome.slice(0, 120),
      categoria: inferCategoryFromText(nome, currentCategory),
      preco: priceVal,
      descricao: descricao.slice(0, 200),
      confianca: 0.72,
      selected: true,
      source: 'ocr',
    });

    if (items.length >= 150) break;
  }

  return items;
}

export async function runFreeOcrOnImages(
  dataUrls: string[],
  onProgress?: (percent: number, currentPhotoIndex: number) => void,
  signal?: AbortSignal
): Promise<ScannedDraftItem[]> {
  if (dataUrls.length === 0) return [];

  const { createWorker } = await import('tesseract.js');
  let activePhotoIdx = 0;
  const worker = await createWorker('por', 1, {
    logger: (info: { status?: string; progress?: number }) => {
      if (info?.status === 'recognizing text' && typeof info.progress === 'number') {
        const overall = Math.round(
          ((activePhotoIdx + info.progress) / dataUrls.length) * 100
        );
        onProgress?.(Math.min(99, Math.max(1, overall)), activePhotoIdx);
      }
    },
  });

  const combinedLines: string[] = [];
  try {
    for (let i = 0; i < dataUrls.length; i += 1) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      activePhotoIdx = i;
      onProgress?.(Math.round((i / dataUrls.length) * 100), i);
      const result = await worker.recognize(dataUrls[i]);
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (result?.data?.text) {
        combinedLines.push(result.data.text);
      }
    }
    onProgress?.(100, dataUrls.length - 1);
  } finally {
    await worker.terminate().catch(() => undefined);
  }

  return parseOcrTextToMenuItems(combinedLines.join('\n'));
}

export function buildAiComparisonRows(
  currentItems: ScannedDraftItem[],
  aiRawItems: AiMenuScanItem[]
): {
  rows: AiComparisonRow[];
  newCount: number;
  updatedPriceCount: number;
} {
  const existingByName = new Map<string, ScannedDraftItem>();
  currentItems.forEach((item) => {
    const key = stripAccentsLower(item.nome);
    if (key && !existingByName.has(key)) {
      existingByName.set(key, item);
    }
  });

  let newCount = 0;
  let updatedPriceCount = 0;

  const rows: AiComparisonRow[] = aiRawItems.map((raw, idx) => {
    const cleanName = String(raw.nome || '').trim().slice(0, 120);
    const key = stripAccentsLower(cleanName);
    const existing = existingByName.get(key);
    const aiPrice =
      typeof raw.preco === 'number' && Number.isFinite(raw.preco) && raw.preco > 0
        ? Math.round(raw.preco * 100) / 100
        : null;

    const draft: ScannedDraftItem = {
      id: `ai-${idx + 1}-${Date.now()}`,
      nome: cleanName,
      categoria: normalizeScanCategory(raw.categoria),
      preco: aiPrice,
      descricao: String(raw.descricao || '').trim().slice(0, 240),
      confianca:
        typeof raw.confianca === 'number' && Number.isFinite(raw.confianca)
          ? Math.max(0, Math.min(1, raw.confianca))
          : 0.9,
      selected: true,
      source: 'ai',
    };

    if (!existing) {
      newCount += 1;
      return { item: draft, diffType: 'new' };
    }

    const oldPrice = existing.preco;
    const priceChanged =
      aiPrice !== null && (oldPrice === null || Math.abs(oldPrice - aiPrice) >= 0.01);
    if (priceChanged) {
      updatedPriceCount += 1;
      return {
        item: draft,
        diffType: 'price_updated',
        previousPrice: oldPrice,
      };
    }

    return {
      item: draft,
      diffType: 'matched',
      previousPrice: oldPrice,
    };
  });

  return { rows, newCount, updatedPriceCount };
}
