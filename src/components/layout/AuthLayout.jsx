import React from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import './AuthLayout.css';
import BrandLogo from './BrandLogo';
import { PreferenceControls } from '../common/PreferenceControls';

const AUTH_BG_VIDEO =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261029_084140_553c4785-d33c-496e-9702-45247fa2fcf3.mp4';

export default function AuthLayout({ children }) {
  const { t, i18n } = useTranslation(['auth', 'common']);
  const isEn = i18n.language === 'en';
  const { pathname } = useLocation();
  const isLogin = pathname === '/login';
  const isRegister = pathname === '/register' || pathname === '/auth/creator/register';
  const isRecovery = pathname === '/forgot-password' || pathname === '/reset-password';
  const isAuthEntry = isLogin || isRegister || isRecovery;

  return (
    <div className={`al-root${isAuthEntry ? ' al-auth-entry' : ''}${isLogin ? ' al-login' : ''}${isRegister ? ' al-register' : ''}${isRecovery ? ' al-forgot' : ''}`}>
      {/* Full-Viewport Looping Video Background */}
      <video
        className="al-bg-video"
        src={AUTH_BG_VIDEO}
        poster="/auth-video-poster.webp"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <div className="al-video-overlay" aria-hidden="true" />

      <div className="al-wrap">
        {/* Top Header: Logo on left, Language & Theme on right */}
        <header className="al-header">
          <BrandLogo href="/" variant="cinematic" className="al-brand" />

          <div className="al-header-actions">
            <PreferenceControls compact darkSurface />
          </div>
        </header>

        {/* Main Single-Screen Content */}
        <main className="al-main">
          {/* LEFT COLUMN: Refined Editorial Typography */}
          <section className="al-hero-col" aria-label={isEn ? 'Platform introduction' : 'Giới thiệu nền tảng'}>
            <div className="al-hero-text">
              {!isAuthEntry && (
                <p className="al-hero-eyebrow">
                  {isEn ? 'Start a fitting collaboration' : 'Khởi đầu một kết nối phù hợp'}
                </p>
              )}
              <h1 className="al-hero-title">
                {isAuthEntry ? (
                  isEn ? (
                    <>Intelligent matching, <span className="al-hero-highlight">elevate your brand</span></>
                  ) : (
                    <>Kết nối thông minh, <span className="al-hero-highlight">nâng tầm thương hiệu</span></>
                  )
                ) : isEn ? (
                  <>Connect with the right <span className="al-hero-highlight">creators</span></>
                ) : (
                  <>Kết nối đúng <span className="al-hero-highlight">nhà sáng tạo</span></>
                )}
              </h1>

              <p className="al-hero-desc">
                {isEn
                  ? 'AI platform helping brands discover and collaborate with matching content creators.'
                  : 'Nền tảng AI giúp thương hiệu tìm và hợp tác với nhà sáng tạo nội dung phù hợp.'}
              </p>
            </div>
          </section>

          {/* RIGHT COLUMN: Glass Form Card */}
          <section className="al-card-col" aria-label={t('auth:login.title')}>
            <div className="al-form-card">
              {children}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
