import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../contexts/languageHooks';
import { useThemePreference, type ThemePreference } from '../../contexts/themeHooks';
import type { AppLanguage } from '../../i18n/types';
import './PreferenceControls.css';

interface ControlProps {
  compact?: boolean;
}

const GlobeIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12h20" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

const SunIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
  </svg>
);

const MoonIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
);

const MonitorIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <path d="M8 21h8M12 17v4" />
  </svg>
);

function useMenuDismiss(ref: React.RefObject<HTMLDivElement | null>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [ref, open, onClose]);
}

export function LanguageSwitcher({ compact = false }: ControlProps) {
  const { t } = useTranslation('common');
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useMenuDismiss(wrapRef, open, () => setOpen(false));

  const options: Array<{ key: AppLanguage; label: string }> = [
    { key: 'vi', label: t('preferences.vi') },
    { key: 'en', label: t('preferences.en') },
  ];

  return (
    <div ref={wrapRef} className="im-pref-item">
      <button
        type="button"
        className="im-pref-btn"
        aria-label={t('preferences.languageLabel')}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <GlobeIcon />
        <span>{compact ? language.toUpperCase() : language === 'vi' ? t('preferences.vi') : t('preferences.en')}</span>
      </button>
      {open && (
        <div className="im-pref-menu" role="menu" aria-label={t('preferences.languageLabel')}>
          {options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              role="menuitemradio"
              aria-checked={language === opt.key}
              className={`im-pref-option${language === opt.key ? ' is-active' : ''}`}
              onClick={() => {
                setLanguage(opt.key);
                setOpen(false);
              }}
            >
              <span>{opt.label}</span>
              {language === opt.key && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ThemeSwitcher({ compact = false }: ControlProps) {
  const { t } = useTranslation('common');
  const { preference, setPreference } = useThemePreference();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useMenuDismiss(wrapRef, open, () => setOpen(false));

  const iconFor = (pref: ThemePreference) => {
    if (pref === 'dark') return <MoonIcon />;
    if (pref === 'system') return <MonitorIcon />;
    return <SunIcon />;
  };

  const labelFor = (pref: ThemePreference) => {
    if (pref === 'dark') return t('preferences.themeDark');
    if (pref === 'system') return t('preferences.themeSystem');
    return t('preferences.themeLight');
  };

  const options: Array<{ key: ThemePreference; label: string }> = [
    { key: 'light', label: t('preferences.themeLight') },
    { key: 'dark', label: t('preferences.themeDark') },
  ];

  return (
    <div ref={wrapRef} className="im-pref-item">
      <button
        type="button"
        className="im-pref-btn"
        aria-label={t('preferences.themeLabel')}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        {iconFor(preference)}
        {!compact && <span>{labelFor(preference)}</span>}
      </button>
      {open && (
        <div className="im-pref-menu" role="menu" aria-label={t('preferences.themeLabel')}>
          {options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              role="menuitemradio"
              aria-checked={preference === opt.key}
              className={`im-pref-option${preference === opt.key ? ' is-active' : ''}`}
              onClick={() => {
                setPreference(opt.key);
                setOpen(false);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {iconFor(opt.key)}
                {opt.label}
              </span>
              {preference === opt.key && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PreferenceControls({
  compact = false,
  darkSurface = false,
}: {
  compact?: boolean;
  darkSurface?: boolean;
}) {
  return (
    <div className={`im-pref-controls${darkSurface ? ' im-pref-controls--dark-surface' : ''}`}>
      <LanguageSwitcher compact={compact} />
      <ThemeSwitcher compact={compact} />
    </div>
  );
}
