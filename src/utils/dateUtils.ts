import i18n from '../i18n';

/**
 * Parses a backend ISO/LocalDateTime string as UTC when no explicit offset is present,
 * and formats timestamps in Vietnam time (Asia/Ho_Chi_Minh, UTC+7).
 */
export function parseBackendUtcDate(value?: string | null): Date | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const d = new Date(`${trimmed}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const normalized = trimmed.replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1');
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
  const date = new Date(zoned);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatVietnamDateTime(value?: string | null, lang?: string): string {
  const date = parseBackendUtcDate(value);
  const currentLang = lang || i18n.language || 'vi';
  if (!date) return currentLang === 'en' ? 'Unknown date' : 'Chưa rõ ngày';
  return new Intl.DateTimeFormat(currentLang === 'en' ? 'en-US' : 'vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatVietnamDate(value?: string | null, lang?: string): string | null {
  const date = parseBackendUtcDate(value);
  if (!date) return null;
  const currentLang = lang || i18n.language || 'vi';
  return new Intl.DateTimeFormat(currentLang === 'en' ? 'en-US' : 'vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}
