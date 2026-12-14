import React, { useMemo } from 'react';
import { ConfigProvider, App as AntdApp } from 'antd';
import viVN from 'antd/locale/vi_VN';
import enUS from 'antd/locale/en_US';
import { createEditorialTheme } from '../../theme/themeConfig';
import { useLanguage } from '../../contexts/languageHooks';
import { useThemePreference } from '../../contexts/themeHooks';

export default function AntdShell({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const { resolvedMode } = useThemePreference();
  const antdLocale = language === 'en' ? enUS : viVN;
  const antdTheme = useMemo(() => createEditorialTheme(resolvedMode), [resolvedMode]);

  return (
    <ConfigProvider locale={antdLocale} theme={antdTheme}>
      <AntdApp>{children}</AntdApp>
    </ConfigProvider>
  );
}
