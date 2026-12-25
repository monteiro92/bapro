import QRCode from 'qrcode';
import { formatBRL, getMenuItemFallbackImage } from '../data/saboroData';
import type { DivulgacaoFlyerFormat, DivulgacaoTemplate } from '../types/divulgacao';
import type { FlyerPalette } from './divulgacaoPalettes';

export type FlyerFormat = DivulgacaoFlyerFormat;

export interface FlyerProductInput {
  id: string;
  name: string;
  description?: string;
  price: number;
  offerPrice?: number;
  isOfferActive?: boolean;
  imageUrl?: string;
  category?: string;
}

export interface FlyerCouponInput {
  code: string;
  offText: string;
}

export interface FlyerRenderOptions {
  format: FlyerFormat;
  template?: Partial<DivulgacaoTemplate> | null;
  palette?: FlyerPalette | null;
  storeName: string;
  storeCity?: string;
  storeCategory?: string;
  storeLogoUrl?: string;
  storeUrl: string;
  product?: FlyerProductInput | null;
  coupon?: FlyerCouponInput | null;
  authToken?: string | null;
  customHeadline?: string;
}

export const FLYER_DIMENSIONS: Record<FlyerFormat, { width: number; height: number; label: string }> = {
  story: { width: 1080, height: 1920, label: 'Story (1080×1920)' },
  feed: { width: 1080, height: 1350, label: 'Feed (1080×1350)' },
};

const DEFAULT_TEMPLATE: DivulgacaoTemplate = {
  id: 'promocao',
  name: 'Promoção de produtos',
  category: 'promocao',
  description: 'Destaque vibrante para ofertas e descontos do dia.',
  headlineDefault: 'Oferta imperdível de hoje',
  badgeLabel: 'PROMOÇÃO',
  ctaLabel: 'Peça no Saborô',
  primaryColor: '#D73837',
  secondaryColor: '#8F1116',
  accentColor: '#FFC64A',
  textColor: '#FFFFFF',
  layoutStyle: 'promocao',
  active: true,
  sortOrder: 1,
};

function resolveTemplate(input?: Partial<DivulgacaoTemplate> | null): DivulgacaoTemplate {
  if (!input) return DEFAULT_TEMPLATE;
  return {
    ...DEFAULT_TEMPLATE,
    ...input,
    primaryColor: /^#[0-9a-fA-F]{6}$/.test(input.primaryColor || '')
      ? input.primaryColor!
      : DEFAULT_TEMPLATE.primaryColor,
    secondaryColor: /^#[0-9a-fA-F]{6}$/.test(input.secondaryColor || '')
      ? input.secondaryColor!
      : DEFAULT_TEMPLATE.secondaryColor,
    accentColor: /^#[0-9a-fA-F]{6}$/.test(input.accentColor || '')
      ? input.accentColor!
      : DEFAULT_TEMPLATE.accentColor,
    textColor: /^#[0-9a-fA-F]{6}$/.test(input.textColor || '')
      ? input.textColor!
      : DEFAULT_TEMPLATE.textColor,
  };
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}

function hasActiveOffer(product: FlyerProductInput): boolean {
  return Boolean(
    product.isOfferActive &&
      typeof product.offerPrice === 'number' &&
      Number.isFinite(product.offerPrice) &&
      product.offerPrice > 0 &&
      product.offerPrice < product.price
  );
}

export function getEffectiveProductPrices(product: FlyerProductInput): {
  currentPrice: number;
  originalPrice: number | null;
} {
  if (hasActiveOffer(product) && product.offerPrice !== undefined) {
    return {
      currentPrice: product.offerPrice,
      originalPrice: product.price,
    };
  }
  return {
    currentPrice: product.price,
    originalPrice: null,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  const consumedCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const remainingWords = words.slice(consumedCount);
  let lastLine = remainingWords.join(' ');
  if (remainingWords.length > 0 && ctx.measureText(lastLine).width > maxWidth) {
    while (lastLine.length > 1 && ctx.measureText(`${lastLine}…`).width > maxWidth) {
      lastLine = lastLine.slice(0, -1).trimEnd();
    }
    lastLine = `${lastLine}…`;
  }
  if (lastLine) {
    lines.push(lastLine);
  }
  return lines.slice(0, maxLines);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem'));
    img.src = src;
  });
}

async function loadImageForCanvas(
  rawUrl?: string,
  authToken?: string | null
): Promise<{ img: HTMLImageElement; cleanup: () => void } | null> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:image/') || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
    try {
      const img = await loadHtmlImage(trimmed);
      return { img, cleanup: () => {} };
    } catch {
      return null;
    }
  }

  if (!trimmed.startsWith('https://')) {
    return null;
  }

  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(trimmed);
      if (parsed.origin === window.location.origin) {
        const img = await loadHtmlImage(trimmed);
        return { img, cleanup: () => {} };
      }
    } catch {
      return null;
    }
  }

  if (authToken) {
    try {
      const proxyUrl = `/api/owner/divulgacao-image?url=${encodeURIComponent(trimmed)}`;
      const resp = await fetch(proxyUrl, {
        headers: {
          'X-Firebase-Auth': authToken,
        },
      });
      if (resp.ok) {
        const blob = await resp.blob();
        const objectUrl = URL.createObjectURL(blob);
        try {
          const img = await loadHtmlImage(objectUrl);
          return { img, cleanup: () => URL.revokeObjectURL(objectUrl) };
        } catch {
          URL.revokeObjectURL(objectUrl);
        }
      }
    } catch {
      // Fallback abaixo
    }
  }

  try {
    const img = await loadHtmlImage(trimmed);
    return { img, cleanup: () => {} };
  } catch {
    return null;
  }
}

function drawSaboroWordmark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  fontSize: number,
  textColor: string,
  smileColor: string
) {
  ctx.save();
  ctx.font = `900 ${fontSize}px 'Nunito', 'Inter', -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = textColor;
  ctx.fillText('Saborô.', centerX, topY);

  const smileW = fontSize * 2.15;
  const smileY = topY + fontSize * 0.94;
  ctx.strokeStyle = smileColor;
  ctx.lineWidth = Math.max(5, fontSize * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(centerX - smileW / 2, smileY);
  ctx.quadraticCurveTo(centerX, smileY + fontSize * 0.34, centerX + smileW / 2, smileY);
  ctx.stroke();
  ctx.restore();
}

function drawStoreBadge(
  ctx: CanvasRenderingContext2D,
  {
    width,
    headerY,
    logoSize,
    contentW,
    storeName,
    storeCity,
    logoImg,
    accentColor,
    isStory,
    pillBg = 'rgba(255,255,255,0.96)',
    nameColor = '#1F1A17',
    cityColor = '#6E5C52',
  }: {
    width: number;
    headerY: number;
    logoSize: number;
    contentW: number;
    storeName: string;
    storeCity: string;
    logoImg?: HTMLImageElement | null;
    accentColor: string;
    isStory: boolean;
    pillBg?: string;
    nameColor?: string;
    cityColor?: string;
  }
): number {
  ctx.save();
  ctx.font = `800 ${isStory ? 38 : 34}px 'Nunito', 'Inter', sans-serif`;
  const measuredNameW = Math.min(ctx.measureText(storeName).width, contentW - logoSize - 110);
  ctx.font = `600 ${isStory ? 24 : 21}px 'Nunito Sans', 'Inter', sans-serif`;
  const measuredCityW = storeCity ? Math.min(ctx.measureText(storeCity).width, contentW - logoSize - 110) : 0;
  const headerPillW = Math.min(
    contentW,
    Math.max(380, logoSize + Math.max(measuredNameW, measuredCityW) + 88)
  );
  const headerPillH = logoSize + 24;
  const headerPillX = (width - headerPillW) / 2;

  ctx.shadowColor = 'rgba(24, 6, 4, 0.22)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, headerPillX, headerY, headerPillW, headerPillH, headerPillH / 2);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.restore();

  const logoCenterX = headerPillX + 12 + logoSize / 2;
  const logoCenterY = headerY + headerPillH / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCenterX, logoCenterY, logoSize / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = '#FFF6E0';
  ctx.fill();
  ctx.clip();
  if (logoImg) {
    drawCoverImage(
      ctx,
      logoImg,
      logoCenterX - logoSize / 2,
      logoCenterY - logoSize / 2,
      logoSize,
      logoSize
    );
  } else {
    ctx.fillStyle = '#D73837';
    ctx.font = `900 ${Math.round(logoSize * 0.45)}px 'Nunito', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((storeName[0] || 'S').toUpperCase(), logoCenterX, logoCenterY + 2);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCenterX, logoCenterY, logoSize / 2, 0, Math.PI * 2);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  const textX = headerPillX + logoSize + 36;
  const maxTextW = headerPillW - logoSize - 64;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = nameColor;
  ctx.font = `900 ${isStory ? 36 : 32}px 'Nunito', 'Inter', sans-serif`;
  const clippedName = wrapTextLines(ctx, storeName, maxTextW, 1)[0] || storeName;
  ctx.fillText(clippedName, textX, storeCity ? logoCenterY - 12 : logoCenterY);
  if (storeCity) {
    ctx.fillStyle = cityColor;
    ctx.font = `700 ${isStory ? 23 : 20}px 'Nunito Sans', 'Inter', sans-serif`;
    const clippedCity = wrapTextLines(ctx, storeCity, maxTextW, 1)[0] || storeCity;
    ctx.fillText(clippedCity, textX, logoCenterY + 22);
  }
  ctx.restore();

  return headerY + headerPillH;
}

function drawCategoryTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  bgColor: string,
  textColor: string,
  fontSize = 26
) {
  if (!text.trim()) return 0;
  ctx.save();
  ctx.font = `900 ${fontSize}px 'Nunito', 'Inter', sans-serif`;
  const label = text.trim().toUpperCase();
  const tw = ctx.measureText(label).width;
  const pillW = Math.min(820, tw + 56);
  const pillH = fontSize + 28;
  const pillX = centerX - pillW / 2;

  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  drawRoundedRect(ctx, pillX, y, pillW, pillH, pillH / 2);
  ctx.fillStyle = bgColor;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, centerX, y + pillH / 2 + 1);
  ctx.restore();
  return pillH;
}

async function drawFooterWithQr(
  ctx: CanvasRenderingContext2D,
  {
    padX,
    contentW,
    height,
    isStory,
    storeUrl,
    ctaLabel,
    brandColor,
    smileColor,
  }: {
    padX: number;
    contentW: number;
    height: number;
    isStory: boolean;
    storeUrl: string;
    ctaLabel: string;
    brandColor: string;
    smileColor: string;
  }
) {
  const footerH = isStory ? 290 : 230;
  const footerY = height - footerH - (isStory ? 76 : 44);

  ctx.save();
  ctx.shadowColor = 'rgba(20, 4, 2, 0.28)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, padX, footerY, contentW, footerH, 42);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  const qrSize = isStory ? 222 : 178;
  const qrBoxX = padX + contentW - qrSize - 36;
  const qrBoxY = footerY + (footerH - qrSize) / 2;

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, storeUrl, {
    width: qrSize * 2,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1F1A17',
      light: '#FFFFFF',
    },
  });

  ctx.save();
  drawRoundedRect(ctx, qrBoxX - 10, qrBoxY - 10, qrSize + 20, qrSize + 20, 22);
  ctx.fillStyle = '#FAF7F2';
  ctx.fill();
  ctx.strokeStyle = '#E9E1DC';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.drawImage(qrCanvas, qrBoxX, qrBoxY, qrSize, qrSize);
  ctx.restore();

  const leftAreaW = qrBoxX - padX - 64;
  const leftCenterX = padX + 34 + leftAreaW / 2;

  drawSaboroWordmark(
    ctx,
    leftCenterX,
    footerY + (isStory ? 38 : 24),
    isStory ? 68 : 54,
    brandColor,
    smileColor
  );

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#1F1A17';
  ctx.font = `900 ${isStory ? 38 : 31}px 'Nunito', 'Inter', sans-serif`;
  const clippedCta = wrapTextLines(ctx, ctaLabel || 'Peça no Saborô', leftAreaW - 8, 1)[0] || 'Peça no Saborô';
  ctx.fillText(clippedCta, leftCenterX, footerY + (isStory ? 142 : 110));

  ctx.fillStyle = '#6E5C52';
  ctx.font = `700 ${isStory ? 23 : 19}px 'Nunito Sans', 'Inter', sans-serif`;
  ctx.fillText('Aponte a câmera para pedir', leftCenterX, footerY + (isStory ? 198 : 156));
  ctx.restore();
}

export async function renderDivulgacaoFlyerToCanvas(
  canvas: HTMLCanvasElement,
  options: FlyerRenderOptions
): Promise<void> {
  const { width, height } = FLYER_DIMENSIONS[options.format];
  const isStory = options.format === 'story';
  const baseTpl = resolveTemplate(options.template);
  const activePalette = options.palette || null;
  const tpl: DivulgacaoTemplate = activePalette
    ? {
        ...baseTpl,
        primaryColor: activePalette.primaryColor,
        secondaryColor: activePalette.secondaryColor,
        accentColor: activePalette.accentColor,
        textColor: activePalette.textColor,
      }
    : baseTpl;
  const style = tpl.layoutStyle;
  const lightBg = isLightHex(tpl.primaryColor);
  const glowColor = activePalette?.glowColor || 'rgba(255, 198, 74, 0.22)';
  const product = options.product || null;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível inicializar a tela do flyer.');
  }

  const loadProductImage = async () => {
    if (!product) return null;
    if (product.imageUrl) {
      const primary = await loadImageForCanvas(product.imageUrl, options.authToken);
      if (primary) return primary;
    }
    const fallbackUrl = getMenuItemFallbackImage(product, options.storeCategory || product.category);
    if (!fallbackUrl || fallbackUrl === product.imageUrl) return null;
    return loadImageForCanvas(fallbackUrl, options.authToken);
  };

  const [productImgRes, logoImgRes] = await Promise.all([
    loadProductImage(),
    loadImageForCanvas(options.storeLogoUrl, options.authToken),
  ]);

  try {
    // 1. Fundo personalizado conforme a paleta (automática da categoria ou manual)
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, tpl.primaryColor);
    bgGrad.addColorStop(1, tpl.secondaryColor);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Textura / geometria específica por template
    ctx.save();
    if (style === 'lancamento') {
      // Moldura editorial fina
      ctx.strokeStyle = `${tpl.accentColor}66`;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 42);
      ctx.stroke();
      const glow = ctx.createRadialGradient(width / 2, height * 0.42, 60, width / 2, height * 0.42, 600);
      glow.addColorStop(0, glowColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    } else if (style === 'combo') {
      // Faixas diagonais dinâmicas
      ctx.fillStyle = lightBg ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.moveTo(0, height * 0.25);
      ctx.lineTo(width, height * 0.08);
      ctx.lineTo(width, height * 0.22);
      ctx.lineTo(0, height * 0.39);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(width - 40, height * 0.14, 240, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'individual') {
      // Cartão suave minimalista
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(width - 20, -40, 320, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(40, height * 0.72, 240, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Promoção e Institucional: arcos suaves e luz de estúdio
      const glow = ctx.createRadialGradient(width / 2, height * 0.4, 90, width / 2, height * 0.4, 620);
      glow.addColorStop(0, glowColor);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = lightBg ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.arc(width + 40, -30, 300, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-80, height * 0.62, 250, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const padX = 72;
    const contentW = width - padX * 2;
    const storeNameText = (options.storeName || 'Loja Saborô').trim();
    const cityText = (options.storeCity || '').trim();
    const headline = (options.customHeadline || tpl.headlineDefault || '').trim();

    // 2. Layout institucional focado na marca da loja
    if (style === 'institucional') {
      const topY = isStory ? 128 : 74;
      const badgeH = drawCategoryTag(
        ctx,
        tpl.badgeLabel || 'PEÇA ONLINE',
        width / 2,
        topY,
        tpl.accentColor,
        isLightHex(tpl.accentColor) ? '#1F1A17' : '#FFFFFF',
        isStory ? 26 : 22
      );

      // Logo central em grande destaque
      const bigLogoSize = isStory ? 290 : 210;
      const bigLogoCenterY = topY + badgeH + (isStory ? 190 : 136);

      ctx.save();
      ctx.shadowColor = 'rgba(20, 4, 2, 0.35)';
      ctx.shadowBlur = 42;
      ctx.shadowOffsetY = 16;
      ctx.beginPath();
      ctx.arc(width / 2, bigLogoCenterY, bigLogoSize / 2 + 14, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, bigLogoCenterY, bigLogoSize / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = '#FFF6E0';
      ctx.fill();
      ctx.clip();
      if (logoImgRes?.img) {
        drawCoverImage(
          ctx,
          logoImgRes.img,
          width / 2 - bigLogoSize / 2,
          bigLogoCenterY - bigLogoSize / 2,
          bigLogoSize,
          bigLogoSize
        );
      } else {
        ctx.fillStyle = '#D73837';
        ctx.font = `900 ${Math.round(bigLogoSize * 0.44)}px 'Nunito', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((storeNameText[0] || 'S').toUpperCase(), width / 2, bigLogoCenterY + 6);
      }
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, bigLogoCenterY, bigLogoSize / 2, 0, Math.PI * 2);
      ctx.strokeStyle = tpl.accentColor;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.restore();

      const storeTitleY = bigLogoCenterY + bigLogoSize / 2 + (isStory ? 62 : 42);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = tpl.textColor;
      ctx.font = `900 ${isStory ? 74 : 58}px 'Nunito', 'Inter', sans-serif`;
      const sLines = wrapTextLines(ctx, storeNameText, contentW, 2);
      sLines.forEach((line, i) => ctx.fillText(line, width / 2, storeTitleY + i * (isStory ? 84 : 66)));

      let cursorY = storeTitleY + sLines.length * (isStory ? 84 : 66) + 18;
      if (cityText) {
        ctx.font = `700 ${isStory ? 34 : 28}px 'Nunito Sans', 'Inter', sans-serif`;
        ctx.fillStyle = tpl.accentColor;
        ctx.fillText(cityText, width / 2, cursorY);
        cursorY += isStory ? 64 : 46;
      }

      if (headline) {
        ctx.font = `800 ${isStory ? 44 : 34}px 'Nunito', 'Inter', sans-serif`;
        ctx.fillStyle = `${tpl.textColor}EA`;
        const hLines = wrapTextLines(ctx, headline, contentW - 40, 2);
        hLines.forEach((line, i) => ctx.fillText(line, width / 2, cursorY + i * (isStory ? 54 : 42)));
        cursorY += hLines.length * (isStory ? 54 : 42) + (isStory ? 34 : 24);
      }

      if (product && productImgRes?.img) {
        // Card compacto opcional de destaque real quando dono escolhe um item junto
        const cardH = isStory ? 280 : 190;
        const maxCardY = height - (isStory ? 390 : 300) - cardH;
        const cardY = Math.min(cursorY, maxCardY);
        if (cardY > cursorY - 24) {
          drawRoundedRect(ctx, padX, cardY, contentW, cardH, 34);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fill();
          const imgS = cardH - 36;
          ctx.save();
          drawRoundedRect(ctx, padX + 18, cardY + 18, imgS, imgS, 24);
          ctx.clip();
          drawCoverImage(ctx, productImgRes.img, padX + 18, cardY + 18, imgS, imgS);
          ctx.restore();

          const { currentPrice } = getEffectiveProductPrices(product);
          ctx.textAlign = 'left';
          ctx.fillStyle = tpl.textColor;
          ctx.font = `900 ${isStory ? 36 : 29}px 'Nunito', sans-serif`;
          const pLines = wrapTextLines(ctx, product.name, contentW - imgS - 64, 2);
          pLines.forEach((line, idx) =>
            ctx.fillText(line, padX + imgS + 42, cardY + 42 + idx * (isStory ? 44 : 36))
          );
          ctx.fillStyle = tpl.accentColor;
          ctx.font = `900 ${isStory ? 44 : 36}px 'Nunito', sans-serif`;
          ctx.fillText(formatBRL(currentPrice), padX + imgS + 42, cardY + cardH - (isStory ? 84 : 64));
        }
      }

      if (options.coupon?.code) {
        const couponStr = options.coupon.offText
          ? `CUPOM ${options.coupon.code.toUpperCase()} • ${options.coupon.offText}`
          : `CUPOM: ${options.coupon.code.toUpperCase()}`;
        const couponY = height - (isStory ? 446 : 336);
        drawCategoryTag(
          ctx,
          couponStr,
          width / 2,
          couponY,
          tpl.accentColor,
          isLightHex(tpl.accentColor) ? '#1F1A17' : '#FFFFFF',
          isStory ? 26 : 22
        );
      }
      ctx.restore();

      await drawFooterWithQr(ctx, {
        padX,
        contentW,
        height,
        isStory,
        storeUrl: options.storeUrl,
        ctaLabel: tpl.ctaLabel || 'Peça no Saborô',
        brandColor: '#D92027',
        smileColor: '#FFB52E',
      });
      return;
    }

    // 3. Layouts com produto em destaque (promocao, lancamento, combo, individual)
    const headerY = isStory ? 88 : 50;
    const headerBottom = drawStoreBadge(ctx, {
      width,
      headerY,
      logoSize: isStory ? 110 : 88,
      contentW,
      storeName: storeNameText,
      storeCity: cityText,
      logoImg: logoImgRes?.img,
      accentColor: tpl.accentColor,
      isStory,
      pillBg: lightBg ? '#FFFFFF' : 'rgba(255,255,255,0.96)',
      nameColor: '#1F1A17',
      cityColor: '#6E5C52',
    });

    // Tag do modelo (PROMOÇÃO / NOVIDADE / COMBO ESPECIAL / DESTAQUE)
    const tagY = headerBottom + (isStory ? 30 : 20);
    const tagH = drawCategoryTag(
      ctx,
      tpl.badgeLabel || 'DESTAQUE',
      width / 2,
      tagY,
      tpl.accentColor,
      isLightHex(tpl.accentColor) ? '#1F1A17' : '#FFFFFF',
      isStory ? 24 : 20
    );

    // Moldura da foto REAL do produto
    const photoY = tagY + tagH + (isStory ? 30 : 20);
    const photoH = isStory ? 700 : 500;
    const photoR = style === 'lancamento' ? 32 : 48;

    ctx.save();
    ctx.shadowColor = lightBg ? 'rgba(31, 26, 23, 0.16)' : 'rgba(18, 2, 2, 0.36)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    drawRoundedRect(ctx, padX, photoY, contentW, photoH, photoR);
    ctx.fillStyle = style === 'lancamento' ? tpl.accentColor : '#FFFFFF';
    ctx.fill();
    ctx.restore();

    const inset = style === 'lancamento' ? 8 : 12;
    ctx.save();
    drawRoundedRect(ctx, padX + inset, photoY + inset, contentW - inset * 2, photoH - inset * 2, photoR - 8);
    ctx.clip();

    if (productImgRes?.img) {
      drawCoverImage(ctx, productImgRes.img, padX + inset, photoY + inset, contentW - inset * 2, photoH - inset * 2);
      const shade = ctx.createLinearGradient(0, photoY + photoH - 170, 0, photoY + photoH);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(0,0,0,0.32)');
      ctx.fillStyle = shade;
      ctx.fillRect(padX, photoY + photoH - 170, contentW, 170);
    } else {
      const placeholderGrad = ctx.createLinearGradient(padX, photoY, padX + contentW, photoY + photoH);
      placeholderGrad.addColorStop(0, '#FFF6E0');
      placeholderGrad.addColorStop(1, '#F5E4CC');
      ctx.fillStyle = placeholderGrad;
      ctx.fillRect(padX, photoY, contentW, photoH);
      ctx.fillStyle = '#7F1D1D';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${isStory ? 42 : 34}px 'Nunito', sans-serif`;
      ctx.fillText('Cadastre a foto real do produto', width / 2, photoY + photoH / 2 - 14);
      ctx.font = `600 ${isStory ? 26 : 22}px 'Nunito Sans', sans-serif`;
      ctx.fillStyle = '#6E5C52';
      ctx.fillText('no cardápio para exibir aqui', width / 2, photoY + photoH / 2 + 34);
    }
    ctx.restore();

    // Selo de cupom sobre a borda inferior da foto
    if (options.coupon?.code) {
      const couponText = options.coupon.offText
        ? `CUPOM ${options.coupon.code.toUpperCase()}  •  ${options.coupon.offText}`
        : `CUPOM: ${options.coupon.code.toUpperCase()}`;

      ctx.save();
      ctx.font = `900 ${isStory ? 29 : 25}px 'Nunito', 'Inter', sans-serif`;
      const tw = ctx.measureText(couponText).width;
      const badgeW = Math.min(contentW - 60, tw + 64);
      const badgeH = isStory ? 64 : 56;
      const badgeX = (width - badgeW) / 2;
      const badgeY = photoY + photoH - badgeH / 2;

      ctx.shadowColor = 'rgba(20, 4, 4, 0.30)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
      ctx.fillStyle = tpl.accentColor;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.shadowColor = 'transparent';
      ctx.fillStyle = isLightHex(tpl.accentColor) ? '#1F1A17' : '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(wrapTextLines(ctx, couponText, badgeW - 34, 1)[0] || couponText, width / 2, badgeY + badgeH / 2 + 1);
      ctx.restore();
    }

    // Nome do produto, subtítulo real/headline e preço real
    const textBlockTop = photoY + photoH + (options.coupon?.code ? (isStory ? 62 : 42) : (isStory ? 44 : 28));
    const displayName = product?.name || storeNameText;
    const nameFontSize = isStory ? 62 : 48;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = tpl.textColor;
    ctx.font = `900 ${nameFontSize}px 'Nunito', 'Inter', sans-serif`;
    if (!lightBg) {
      ctx.shadowColor = 'rgba(24, 4, 4, 0.25)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
    }
    const nameLines = wrapTextLines(ctx, displayName, contentW - 20, 2);
    const nameLineH = nameFontSize * 1.1;
    nameLines.forEach((line, idx) => ctx.fillText(line, width / 2, textBlockTop + idx * nameLineH));
    ctx.restore();

    let cursorY = textBlockTop + nameLines.length * nameLineH + (isStory ? 12 : 8);

    const subText = (product?.description || headline || '').trim();
    if (subText) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = lightBg ? '#5A5048' : `${tpl.textColor}E6`;
      ctx.font = `700 ${isStory ? 28 : 22}px 'Nunito Sans', 'Inter', sans-serif`;
      const sLines = wrapTextLines(ctx, subText, contentW - 50, isStory ? 2 : 1);
      sLines.forEach((line, idx) => ctx.fillText(line, width / 2, cursorY + idx * (isStory ? 36 : 28)));
      cursorY += sLines.length * (isStory ? 36 : 28) + (isStory ? 24 : 14);
      ctx.restore();
    } else {
      cursorY += isStory ? 20 : 12;
    }

    if (product) {
      const { currentPrice, originalPrice } = getEffectiveProductPrices(product);
      const priceLabel = formatBRL(currentPrice);
      const origLabel = originalPrice ? `de ${formatBRL(originalPrice)}` : '';

      const pricePillH = isStory ? 122 : 98;
      const maxPriceY = height - (isStory ? 390 : 292) - pricePillH;
      const priceY = Math.min(cursorY, maxPriceY);

      ctx.save();
      ctx.font = `900 ${isStory ? 72 : 58}px 'Nunito', 'Inter', sans-serif`;
      const priceW = ctx.measureText(priceLabel).width;
      ctx.font = `700 ${isStory ? 30 : 25}px 'Nunito Sans', 'Inter', sans-serif`;
      const origW = origLabel ? ctx.measureText(origLabel).width + 24 : 0;

      const pillW = Math.min(contentW, Math.max(340, priceW + origW + 96));
      const pillX = (width - pillW) / 2;

      const priceBg = activePalette
        ? activePalette.priceBg
        : style === 'individual'
          ? '#D92027'
          : '#FFFFFF';
      const mainPriceColor = activePalette
        ? activePalette.priceText
        : style === 'individual'
          ? '#FFFFFF'
          : '#D92027';
      const priceIsLight = isLightHex(priceBg);
      const strikeColor = priceIsLight ? '#6E5C52' : 'rgba(255,255,255,0.8)';

      ctx.shadowColor = 'rgba(20, 4, 4, 0.24)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, pillX, priceY, pillW, pricePillH, 38);
      ctx.fillStyle = priceBg;
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.textBaseline = 'middle';
      const centerY = priceY + pricePillH / 2;

      if (origLabel) {
        const totalW = origW + priceW;
        const startX = width / 2 - totalW / 2;
        ctx.font = `700 ${isStory ? 29 : 24}px 'Nunito Sans', 'Inter', sans-serif`;
        ctx.fillStyle = strikeColor;
        ctx.textAlign = 'left';
        ctx.fillText(origLabel, startX, centerY + 3);
        const strikeW = ctx.measureText(origLabel).width;
        ctx.strokeStyle = strikeColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(startX, centerY + 3);
        ctx.lineTo(startX + strikeW, centerY + 3);
        ctx.stroke();

        ctx.font = `900 ${isStory ? 70 : 56}px 'Nunito', 'Inter', sans-serif`;
        ctx.fillStyle = mainPriceColor;
        ctx.fillText(priceLabel, startX + origW, centerY + 2);
      } else {
        ctx.font = `900 ${isStory ? 72 : 58}px 'Nunito', 'Inter', sans-serif`;
        ctx.fillStyle = mainPriceColor;
        ctx.textAlign = 'center';
        ctx.fillText(priceLabel, width / 2, centerY + 2);
      }
      ctx.restore();
    }

    // 4. Rodapé com QR Code da loja + "Peça no Saborô"
    await drawFooterWithQr(ctx, {
      padX,
      contentW,
      height,
      isStory,
      storeUrl: options.storeUrl,
      ctaLabel: tpl.ctaLabel || 'Peça no Saborô',
      brandColor: '#D92027',
      smileColor: '#FFB52E',
    });
  } finally {
    productImgRes?.cleanup();
    logoImgRes?.cleanup();
  }
}

export function slugifyFlyerFileName(raw: string): string {
  return String(raw || 'produto')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'produto';
}
