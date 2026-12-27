import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
  type UploadTask,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, storage } from '../firebase';
import { isDemoStoreId } from './demoMode';

export const DEFAULT_MAX_SIDE_PX = 1080;
export const DEFAULT_TARGET_MAX_BYTES = 300 * 1024;
export const MAX_RAW_FILE_BYTES = 25 * 1024 * 1024;

export type ImageProcessingStage = 'converting' | 'processing';

export interface ProcessedImageResult {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  convertedFromHeic: boolean;
}

export interface StorageUploadResult {
  url: string;
  objectPath: string;
  sizeBytes: number;
}

export interface UploadImageToStorageOptions {
  blob: Blob;
  prefix: 'prod' | 'logo' | 'avatar' | 'story' | 'cover' | 'banner';
  storeId?: string;
  onProgress?: (percent: number) => void;
  onTaskCreated?: (task: UploadTask) => void;
}

const HEIC_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

const ALLOWED_NON_HEIC_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
]);

const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const HEIC_EXT_RE = /\.(heic|heif)$/i;

export function isDataImageUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  return /^\s*data:/i.test(url);
}

export function isValidRemoteImageUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || isDataImageUrl(trimmed)) return false;
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/');
}

export function formatFileSizeKB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function hasHeicFileSignature(headerBytes: Uint8Array): boolean {
  if (headerBytes.byteLength < 12) return false;
  const ftyp =
    headerBytes[4] === 0x66 &&
    headerBytes[5] === 0x74 &&
    headerBytes[6] === 0x79 &&
    headerBytes[7] === 0x70;
  if (!ftyp) return false;
  const brand = String.fromCharCode(
    headerBytes[8],
    headerBytes[9],
    headerBytes[10],
    headerBytes[11]
  ).toLowerCase();
  return HEIC_BRANDS.has(brand);
}

export async function isHeicFile(file: Blob & { name?: string }): Promise<boolean> {
  const mime = (file.type || '').toLowerCase().trim();
  if (HEIC_MIME_TYPES.has(mime)) return true;
  if (typeof file.name === 'string' && HEIC_EXT_RE.test(file.name.trim())) return true;
  try {
    const slice = await file.slice(0, 16).arrayBuffer();
    return hasHeicFileSignature(new Uint8Array(slice));
  } catch {
    return false;
  }
}

export async function validateImageFile(file: File): Promise<{ isHeic: boolean }> {
  if (!file || file.size <= 0) {
    throw new Error('O arquivo selecionado está vazio.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('A foto é muito grande (máximo de 25 MB antes da compressão).');
  }

  const heic = await isHeicFile(file);
  if (heic) return { isHeic: true };

  const mime = (file.type || '').toLowerCase().trim();
  const hasAllowedMime = ALLOWED_NON_HEIC_MIME_TYPES.has(mime) || mime.startsWith('image/');
  const hasAllowedExt = ALLOWED_IMAGE_EXT_RE.test(file.name || '');

  if (!hasAllowedMime && !hasAllowedExt) {
    throw new Error('Formato não suportado. Escolha uma foto JPG, PNG, WebP, GIF ou HEIC.');
  }
  return { isHeic: false };
}

/**
 * Lê a orientação EXIF (tag 0x0112) de um arquivo JPEG para evitar rotação incorreta
 * em navegadores antigos que ignoram `image-orientation: from-image`.
 */
export function readJpegExifOrientation(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
    return 1;
  }
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset, false);
    offset += 2;
    if (marker === 0xffe1) {
      if (offset + 2 > view.byteLength) return 1;
      const segmentLength = view.getUint16(offset, false);
      if (offset + segmentLength > view.byteLength) return 1;
      if (
        offset + 8 > view.byteLength ||
        view.getUint32(offset + 2, false) !== 0x45786966 || // "Exif"
        view.getUint16(offset + 6, false) !== 0x0000
      ) {
        return 1;
      }
      const tiffStart = offset + 8;
      if (tiffStart + 8 > view.byteLength) return 1;
      const byteOrder = view.getUint16(tiffStart, false);
      const littleEndian = byteOrder === 0x4949;
      if (!littleEndian && byteOrder !== 0x4d4d) return 1;
      const ifdOffset = view.getUint32(tiffStart + 4, littleEndian);
      const dirStart = tiffStart + ifdOffset;
      if (dirStart + 2 > view.byteLength) return 1;
      const entries = view.getUint16(dirStart, littleEndian);
      for (let i = 0; i < entries; i++) {
        const entryOffset = dirStart + 2 + i * 12;
        if (entryOffset + 12 > view.byteLength) break;
        const tag = view.getUint16(entryOffset, littleEndian);
        if (tag === 0x0112) {
          const val = view.getUint16(entryOffset + 8, littleEndian);
          return val >= 1 && val <= 8 ? val : 1;
        }
      }
      return 1;
    }
    if ((marker & 0xff00) !== 0xff00) break;
    if (marker === 0xffda || marker === 0xffd9) break;
    if (offset + 2 > view.byteLength) break;
    const len = view.getUint16(offset, false);
    if (len < 2) break;
    offset += len;
  }
  return 1;
}

function browserRespectsExifImageOrientation(): boolean {
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') return true;
  try {
    const val = getComputedStyle(document.documentElement).getPropertyValue('image-orientation');
    return val.trim().toLowerCase() !== 'none';
  } catch {
    return true;
  }
}

async function convertHeicToJpegBlob(file: Blob): Promise<Blob> {
  const mod = await import('heic2any');
  const heic2anyFn = (mod.default || mod) as (opts: {
    blob: Blob;
    toType: string;
    quality?: number;
  }) => Promise<Blob | Blob[]>;
  const result = await heic2anyFn({
    blob: file,
    toType: 'image/jpeg',
    quality: 0.92,
  });
  const converted = Array.isArray(result) ? result[0] : result;
  if (!converted || converted.size <= 0) {
    throw new Error('Não foi possível converter a foto HEIC para JPEG.');
  }
  return converted;
}

type DecodedSource = {
  drawable: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  orientationApplied: boolean;
  cleanup: () => void;
};

async function decodeWithCreateImageBitmap(blob: Blob): Promise<DecodedSource | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    return {
      drawable: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      orientationApplied: true,
      cleanup: () => bitmap.close(),
    };
  } catch {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        drawable: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        orientationApplied: false,
        cleanup: () => bitmap.close(),
      };
    } catch {
      return null;
    }
  }
}

async function decodeWithHtmlImage(blob: Blob): Promise<DecodedSource> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível abrir esta imagem.'));
      el.src = url;
    });
    return {
      drawable: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      orientationApplied: browserRespectsExifImageOrientation(),
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function drawNormalizedToSquareCanvas(
  source: DecodedSource,
  exifOrientation: number,
  maxSide: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const needsManualExif = !source.orientationApplied && exifOrientation >= 2 && exifOrientation <= 8;

  // Passo 1: desenhar com rotação corrigida caso o navegador não tenha aplicado EXIF
  let srcCanvasOrDrawable: CanvasImageSource = source.drawable;
  let orientedW = source.width;
  let orientedH = source.height;

  if (needsManualExif) {
    const swap = exifOrientation >= 5 && exifOrientation <= 8;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = swap ? source.height : source.width;
    tempCanvas.height = swap ? source.width : source.height;
    const tctx = tempCanvas.getContext('2d');
    if (tctx) {
      switch (exifOrientation) {
        case 2:
          tctx.transform(-1, 0, 0, 1, source.width, 0);
          break;
        case 3:
          tctx.transform(-1, 0, 0, -1, source.width, source.height);
          break;
        case 4:
          tctx.transform(1, 0, 0, -1, 0, source.height);
          break;
        case 5:
          tctx.transform(0, 1, 1, 0, 0, 0);
          break;
        case 6:
          tctx.transform(0, 1, -1, 0, source.height, 0);
          break;
        case 7:
          tctx.transform(0, -1, -1, 0, source.height, source.width);
          break;
        case 8:
          tctx.transform(0, -1, 1, 0, 0, source.width);
          break;
        default:
          break;
      }
      tctx.drawImage(source.drawable, 0, 0);
      srcCanvasOrDrawable = tempCanvas;
      orientedW = tempCanvas.width;
      orientedH = tempCanvas.height;
    }
  }

  // Passo 2: recorte quadrado centralizado + redimensionamento até maxSide
  const cropSide = Math.max(1, Math.min(orientedW, orientedH));
  const sx = Math.max(0, Math.round((orientedW - cropSide) / 2));
  const sy = Math.max(0, Math.round((orientedH - cropSide) / 2));
  const targetSide = Math.max(1, Math.min(maxSide, cropSide));

  const canvas = document.createElement('canvas');
  canvas.width = targetSide;
  canvas.height = targetSide;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível preparar o editor de imagem neste dispositivo.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetSide, targetSide);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    srcCanvasOrDrawable,
    sx,
    sy,
    cropSide,
    cropSide,
    0,
    0,
    targetSide,
    targetSide
  );

  return { canvas, width: targetSide, height: targetSide };
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size <= 0) {
          reject(new Error('Não foi possível comprimir a imagem.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

async function compressSquareCanvasToTargetBytes(
  sourceCanvas: HTMLCanvasElement,
  targetMaxBytes: number
): Promise<{ blob: Blob; width: number; height: number }> {
  const qualities = [0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38];
  let bestBlob: Blob | null = null;
  let bestSize = sourceCanvas.width;

  for (const q of qualities) {
    const blob = await canvasToJpegBlob(sourceCanvas, q);
    bestBlob = blob;
    if (blob.size <= targetMaxBytes) {
      return { blob, width: sourceCanvas.width, height: sourceCanvas.height };
    }
  }

  // Se ainda passar de 300 KB, reduz gradualmente a resolução quadrada mantendo boa nitidez
  const fallbackSides = [900, 720, 600, 480].filter((s) => s < sourceCanvas.width);
  for (const side of fallbackSides) {
    const scaled = document.createElement('canvas');
    scaled.width = side;
    scaled.height = side;
    const ctx = scaled.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, side, side);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, side, side);
    bestSize = side;

    for (const q of [0.74, 0.6, 0.48, 0.38]) {
      const blob = await canvasToJpegBlob(scaled, q);
      bestBlob = blob;
      if (blob.size <= targetMaxBytes) {
        return { blob, width: side, height: side };
      }
    }
  }

  if (!bestBlob) {
    throw new Error('Não foi possível comprimir a imagem.');
  }
  return { blob: bestBlob, width: bestSize, height: bestSize };
}

/**
 * Valida, converte HEIC/HEIF para JPEG se necessário, corrige rotação EXIF,
 * corta em quadrado centralizado, redimensiona até 1080px e comprime em JPEG (~300 KB).
 */
export async function processImageForUpload(
  file: File,
  options?: {
    maxSide?: number;
    maxBytes?: number;
    onStage?: (stage: ImageProcessingStage) => void;
  }
): Promise<ProcessedImageResult> {
  const maxSide = options?.maxSide ?? DEFAULT_MAX_SIDE_PX;
  const maxBytes = options?.maxBytes ?? DEFAULT_TARGET_MAX_BYTES;
  const { isHeic } = await validateImageFile(file);

  let workingBlob: Blob = file;
  let convertedFromHeic = false;
  let decoded: DecodedSource | null = null;

  if (isHeic) {
    // Tenta decodificação nativa primeiro (ex.: Safari no iPhone é instantâneo);
    // se falhar (Chrome/Android/Firefox), converte com heic2any para JPEG.
    decoded = await decodeWithCreateImageBitmap(file);
    if (!decoded) {
      try {
        decoded = await decodeWithHtmlImage(file);
      } catch {
        decoded = null;
      }
    }
    if (!decoded) {
      options?.onStage?.('converting');
      try {
        workingBlob = await convertHeicToJpegBlob(file);
        convertedFromHeic = true;
      } catch {
        throw new Error(
          'Não foi possível converter a foto do iPhone (HEIC). Tente tirar outra foto ou salvar como JPG.'
        );
      }
    }
  }

  options?.onStage?.('processing');

  let exifOrientation = 1;
  if (
    !decoded &&
    (workingBlob.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name || ''))
  ) {
    try {
      const headerSlice = await workingBlob.slice(0, 128 * 1024).arrayBuffer();
      exifOrientation = readJpegExifOrientation(headerSlice);
    } catch {
      exifOrientation = 1;
    }
  }

  if (!decoded) {
    decoded = await decodeWithCreateImageBitmap(workingBlob);
  }
  if (!decoded) {
    decoded = await decodeWithHtmlImage(workingBlob);
  }

  try {
    if (!decoded.width || !decoded.height) {
      throw new Error('A imagem selecionada não pôde ser lida.');
    }
    const { canvas } = drawNormalizedToSquareCanvas(decoded, exifOrientation, maxSide);
    const compressed = await compressSquareCanvasToTargetBytes(canvas, maxBytes);
    const previewUrl = URL.createObjectURL(compressed.blob);
    return {
      blob: compressed.blob,
      previewUrl,
      width: compressed.width,
      height: compressed.height,
      sizeBytes: compressed.blob.size,
      convertedFromHeic,
    };
  } finally {
    decoded.cleanup();
  }
}

export interface EditableImageFileResult {
  objectUrl: string;
  width: number;
  height: number;
  convertedFromHeic: boolean;
}

/**
 * Valida JPG/PNG/WebP/HEIC, converte HEIC/HEIF quando necessário, corrige rotação EXIF
 * e gera uma URL local pronta para recorte interativo (16:9 ou 1:1) em canvas.
 */
export async function decodeImageFileForCrop(
  file: File,
  onStage?: (stage: ImageProcessingStage) => void
): Promise<EditableImageFileResult> {
  const { isHeic } = await validateImageFile(file);
  let workingBlob: Blob = file;
  let convertedFromHeic = false;
  let decoded: DecodedSource | null = null;

  if (isHeic) {
    decoded = await decodeWithCreateImageBitmap(file);
    if (!decoded) {
      try {
        decoded = await decodeWithHtmlImage(file);
      } catch {
        decoded = null;
      }
    }
    if (!decoded) {
      onStage?.('converting');
      try {
        workingBlob = await convertHeicToJpegBlob(file);
        convertedFromHeic = true;
      } catch {
        throw new Error(
          'Não foi possível converter a foto HEIC. Tente escolher outra foto ou salvar como JPG.'
        );
      }
    }
  }

  onStage?.('processing');

  let exifOrientation = 1;
  if (
    !decoded &&
    (workingBlob.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name || ''))
  ) {
    try {
      const headerSlice = await workingBlob.slice(0, 128 * 1024).arrayBuffer();
      exifOrientation = readJpegExifOrientation(headerSlice);
    } catch {
      exifOrientation = 1;
    }
  }

  if (!decoded) {
    decoded = await decodeWithCreateImageBitmap(workingBlob);
  }
  if (!decoded) {
    decoded = await decodeWithHtmlImage(workingBlob);
  }

  try {
    if (!decoded.width || !decoded.height) {
      throw new Error('A imagem selecionada não pôde ser lida.');
    }
    const needsManualExif = !decoded.orientationApplied && exifOrientation >= 2 && exifOrientation <= 8;
    const swap = needsManualExif && exifOrientation >= 5 && exifOrientation <= 8;
    const maxDim = 2000;
    const baseW = swap ? decoded.height : decoded.width;
    const baseH = swap ? decoded.width : decoded.height;
    const scale = Math.min(1, maxDim / Math.max(baseW, baseH));
    const outW = Math.max(1, Math.round(baseW * scale));
    const outH = Math.max(1, Math.round(baseH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível abrir o editor de recorte neste dispositivo.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
    if (needsManualExif) {
      ctx.save();
      switch (exifOrientation) {
        case 2:
          ctx.transform(-scale, 0, 0, scale, outW, 0);
          break;
        case 3:
          ctx.transform(-scale, 0, 0, -scale, outW, outH);
          break;
        case 4:
          ctx.transform(scale, 0, 0, -scale, 0, outH);
          break;
        case 5:
          ctx.transform(0, scale, scale, 0, 0, 0);
          break;
        case 6:
          ctx.transform(0, scale, -scale, 0, outW, 0);
          break;
        case 7:
          ctx.transform(0, -scale, -scale, 0, outW, outH);
          break;
        case 8:
          ctx.transform(0, -scale, scale, 0, 0, outH);
          break;
        default:
          ctx.scale(scale, scale);
          break;
      }
      ctx.drawImage(decoded.drawable, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(decoded.drawable, 0, 0, outW, outH);
    }

    const normalizedBlob = await canvasToJpegBlob(canvas, 0.92);
    const objectUrl = URL.createObjectURL(normalizedBlob);
    return {
      objectUrl,
      width: outW,
      height: outH,
      convertedFromHeic,
    };
  } finally {
    decoded.cleanup();
  }
}

export function extractStorageObjectPathFromUrl(
  url: string | null | undefined,
  expectedBucket: string = firebaseConfig.storageBucket
): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || isDataImageUrl(trimmed)) return null;

  if (trimmed.startsWith('gs://')) {
    const rest = trimmed.slice(5);
    const slashIdx = rest.indexOf('/');
    if (slashIdx <= 0) return null;
    const bucket = rest.slice(0, slashIdx);
    if (expectedBucket && bucket !== expectedBucket) return null;
    const path = rest.slice(slashIdx + 1).trim();
    return path && !path.includes('..') ? path : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname === 'firebasestorage.googleapis.com') {
      const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
      if (!match) return null;
      const bucket = decodeURIComponent(match[1]);
      if (expectedBucket && bucket !== expectedBucket) return null;
      const objectPath = decodeURIComponent(match[2]);
      return objectPath && !objectPath.includes('..') ? objectPath : null;
    }
    if (parsed.hostname === 'storage.googleapis.com') {
      const parts = parsed.pathname.replace(/^\/+/, '').split('/');
      if (parts.length < 2) return null;
      const bucket = decodeURIComponent(parts.shift()!);
      if (expectedBucket && bucket !== expectedBucket) return null;
      const objectPath = decodeURIComponent(parts.join('/'));
      return objectPath && !objectPath.includes('..') ? objectPath : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function isStorageDownloadUrl(url: string | null | undefined): boolean {
  return extractStorageObjectPathFromUrl(url) !== null;
}

export function mapStorageUploadError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');

  switch (code) {
    case 'storage/unauthenticated':
      return 'Sessão expirada. Saia e entre na sua loja novamente para enviar fotos.';
    case 'storage/unauthorized':
      return 'Sem permissão para enviar esta foto. Verifique se está logado na sua loja.';
    case 'storage/quota-exceeded':
      return 'Limite de armazenamento atingido. Avise o suporte do Saborô.';
    case 'storage/retry-limit-exceeded':
      return 'A conexão caiu durante o envio. Verifique a internet e tente de novo.';
    case 'storage/canceled':
      return 'Envio cancelado.';
    case 'storage/invalid-checksum':
      return 'Arquivo corrompido durante o envio. Tente de novo.';
    case 'storage/object-not-found':
      return 'Arquivo não encontrado no armazenamento.';
    case 'storage/bucket-not-found':
    case 'storage/project-not-found':
      return 'Armazenamento de fotos indisponível no momento.';
    case 'storage/server-file-wrong-size':
      return 'O envio não foi concluído corretamente. Tente de novo.';
    default:
      break;
  }

  if (/offline|network|fetch|conex/i.test(msg)) {
    return 'Sem conexão com a internet. Verifique o sinal e tente de novo.';
  }
  if (/^storage\//.test(code)) {
    return 'Não foi possível enviar a foto para o servidor. Tente de novo.';
  }
  return msg || 'Não foi possível enviar a foto. Tente de novo.';
}

export async function uploadImageToFirebaseStorage(
  options: UploadImageToStorageOptions
): Promise<StorageUploadResult> {
  const currentUid = auth.currentUser?.uid;
  const targetStoreId = options.storeId || currentUid;

  if (isDemoStoreId(targetStoreId) || isDemoStoreId(currentUid)) {
    throw new Error(
      'No Modo Demo não é possível enviar fotos para o Firebase Storage. Entre com uma conta de loja real.'
    );
  }
  if (!currentUid) {
    throw new Error('Faça login com sua conta de loja para enviar fotos.');
  }
  if (!options.blob || options.blob.size <= 0) {
    throw new Error('A imagem preparada está vazia. Escolha outra foto.');
  }
  if (options.blob.size > 5 * 1024 * 1024) {
    throw new Error('A imagem comprimida passou do limite de 5 MB.');
  }

  const shortRand = Math.random().toString(36).slice(2, 8);
  const safeStoreFolder = String(targetStoreId || currentUid).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || currentUid;
  const objectPath = `destaques/${safeStoreFolder}/${options.prefix}_${Date.now()}_${shortRand}.jpg`;
  const storageRef = ref(storage, objectPath);

  const task = uploadBytesResumable(storageRef, options.blob, {
    contentType: 'image/jpeg',
    cacheControl: 'public, max-age=31536000, immutable',
  });
  options.onTaskCreated?.(task);

  await new Promise<void>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.min(
            99,
            Math.max(1, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100))
          );
          options.onProgress?.(pct);
        }
      },
      (err) => reject(err),
      () => resolve()
    );
  });

  const url = await getDownloadURL(task.snapshot.ref);
  options.onProgress?.(100);
  return {
    url,
    objectPath,
    sizeBytes: options.blob.size,
  };
}

/**
 * Exclui com segurança uma imagem antiga do Firebase Storage somente se ela pertencer
 * ao bucket do projeto e à pasta `destaques/{uid}/` da própria loja.
 */
export async function deleteStorageImageByUrl(
  url: string | null | undefined,
  ownerStoreUid?: string
): Promise<boolean> {
  const objectPath = extractStorageObjectPathFromUrl(url);
  if (!objectPath) return false;

  const allowedUid = ownerStoreUid || auth.currentUser?.uid;
  if (!allowedUid || isDemoStoreId(allowedUid)) return false;

  const expectedPrefix = `destaques/${allowedUid}/`;
  if (!objectPath.startsWith(expectedPrefix)) {
    return false;
  }

  try {
    await deleteObject(ref(storage, objectPath));
    return true;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code === 'storage/object-not-found') {
      return true;
    }
    console.warn('Não foi possível excluir foto antiga do Storage:', error);
    return false;
  }
}
