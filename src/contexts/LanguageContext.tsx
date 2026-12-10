import React, { useCallback, useMemo, useState } from 'react';
import i18n, { persistLanguage, readStoredLanguage, syncDocumentLocale } from '../i18n';
import type { AppLanguage } from '../i18n/types';
import { LanguageContext } from './languageHooks';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => readStoredLanguage());

  const setLanguage = useCallback((next: AppLanguage) => {
    setLanguageState(next);
    persistLanguage(next);
    syncDocumentLocale(next);
    void i18n.changeLanguage(next);
  }, []);

  const value = useMemo(
    () => ({ language, setLanguage }),
    [language, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
