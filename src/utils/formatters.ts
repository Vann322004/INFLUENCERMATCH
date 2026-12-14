import i18n from '../i18n';

const activeIntlLocale = (lang?: string): string =>
  (lang || i18n.language) === 'en' ? 'en-US' : 'vi-VN';

/**
 * Compact number formatter localized for Vietnamese ('N', 'Tr', 'Tỷ') or English ('K', 'M', 'B').
 */
export function formatViNumber(num?: number | null, lang?: string): string {
  if (num === undefined || num === null || isNaN(num)) return '0';
  const isEn = (lang || i18n.language) === 'en';
  const locale = isEn ? 'en-US' : 'vi-VN';
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    const val = (num / 1_000_000_000).toLocaleString(locale, { maximumFractionDigits: 1 });
    return `${val} ${isEn ? 'B' : 'Tỷ'}`;
  }
  if (abs >= 1_000_000) {
    const val = (num / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 });
    return `${val} ${isEn ? 'M' : 'Tr'}`;
  }
  if (abs >= 1_000) {
    const val = (num / 1_000).toLocaleString(locale, { maximumFractionDigits: 1 });
    return `${val} ${isEn ? 'K' : 'N'}`;
  }
  return num.toLocaleString(locale);
}

/**
 * Full number formatter with locale-aware thousand separators.
 */
export function formatFullNumber(num?: number | null, lang?: string): string {
  if (num === undefined || num === null || isNaN(num)) return '0';
  return num.toLocaleString(activeIntlLocale(lang));
}

/**
 * Formats an amount in its original transaction currency without converting currencies.
 */
export function formatCurrency(
  amount?: number | null,
  currency = 'VND',
  lang?: string
): string {
  if (amount === undefined || amount === null || !Number.isFinite(amount)) return '—';
  const code = (currency || 'VND').toUpperCase();
  const formatted = amount.toLocaleString(activeIntlLocale(lang), {
    maximumFractionDigits: code === 'VND' ? 0 : 2,
  });
  return code === 'VND' ? `${formatted} ₫` : `${formatted} ${code}`;
}
