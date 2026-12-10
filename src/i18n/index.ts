import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import 'dayjs/locale/en';
import { viResources } from './resources/vi';
import { enResources } from './resources/en';
import { I18N_NAMESPACES, SUPPORTED_LANGUAGES, type AppLanguage } from './types';

export const LANGUAGE_STORAGE_KEY = 'im_language';

export function readStoredLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'vi';
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && (SUPPORTED_LANGUAGES as readonly string[]).includes(saved)) {
      return saved as AppLanguage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return 'vi';
}

export function persistLanguage(lang: AppLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota/security errors
  }
}

export function syncDocumentLocale(lang: AppLanguage): void {
  dayjs.locale(lang);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

const initialLanguage = readStoredLanguage();
syncDocumentLocale(initialLanguage);

void i18n
  .use(initReactI18next)
  .init({
    resources: {
      vi: viResources,
      en: enResources,
    },
    lng: initialLanguage,
    fallbackLng: 'vi',
    defaultNS: 'common',
    ns: [...I18N_NAMESPACES],
    interpolation: {
      escapeValue: false,
    },
    returnNull: false,
    returnEmptyString: false,
  });

export default i18n;
