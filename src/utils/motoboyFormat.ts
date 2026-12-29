const LOWERCASE_WORDS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

/**
 * Padroniza nome de pessoa com iniciais maiúsculas (ex.: "joão da silva" -> "João da Silva").
 */
export function formatMotoboyName(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && LOWERCASE_WORDS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Padroniza telefone brasileiro para "(94) 99999-9999" (ou "(94) 9999-9999" se 10 dígitos).
 */
export function formatMotoboyPhone(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 12 && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Padroniza placa da moto em letras maiúsculas.
 */
export function formatMotoboyPlate(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 10);
}

/**
 * Normaliza texto para busca sem acentos e sem diferenciar maiúsculas/minúsculas.
 */
export function normalizeMotoboySearch(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Remove espaços e caracteres invisíveis (ex.: ao copiar UID do Instagram/WhatsApp).
 */
export function cleanMotoboyUid(raw: string): string {
  return String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF\u00A0\s]+/g, '')
    .slice(0, 140);
}

/**
 * Gera o link oficial do WhatsApp no formato https://wa.me/55 + DDD + número (só dígitos).
 * Retorna null quando não há telefone válido (10 ou 11 dígitos após remover DDI 55).
 */
export function buildMotoboyWhatsAppUrl(rawPhone: string): string | null {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return null;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10 && digits.length !== 11) {
    return null;
  }
  return `https://wa.me/55${digits}`;
}

/**
 * Formata uma linha da lista de números: "Nome - (94) 99999-9999" ou "Nome - Sem telefone".
 */
export function formatMotoboyPhoneListLine(rawName: string, rawPhone: string): string {
  const name = formatMotoboyName(rawName) || 'Motoboy';
  const formattedPhone = formatMotoboyPhone(rawPhone);
  return `${name} - ${formattedPhone || 'Sem telefone'}`;
}
