export type AppLanguage = 'vi' | 'en';

export const SUPPORTED_LANGUAGES: readonly AppLanguage[] = ['vi', 'en'] as const;

export const I18N_NAMESPACES = [
  'common',
  'landing',
  'auth',
  'brand',
  'discovery',
  'ai',
  'campaigns',
  'outreach',
  'collaboration',
  'admin',
  'billing',
  'validation',
] as const;

export type I18nNamespace = (typeof I18N_NAMESPACES)[number];
