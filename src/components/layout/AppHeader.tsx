import React from 'react';
import { Button, Layout } from 'antd';
import { HomeOutlined, MenuOutlined, RightOutlined } from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import NotificationBell from './NotificationBell';
import { PreferenceControls } from '../common/PreferenceControls';

const { Header } = Layout;

export default function AppHeader({ onOpenNavigation }: { onOpenNavigation?: () => void }) {
  const { t } = useTranslation(['common', 'brand']);
  const navigate = useNavigate();
  const location = useLocation();

  const getPageInfo = () => {
    const p = location.pathname;
    if (p === '/creators' || p === '/creators/discover' || p === '/discovery') {
      const context = location.state?.discoveryBreadcrumb;
      return { root: context ? t('common:nav.campaigns') : t('common:nav.home'), sub: context?.name, subLink: '/campaigns/detail', current: t('common:nav.discovery') };
    }
    if (p.includes('/campaign-management')) {
      const isRec = location.search.includes('recommendation');
      return {
        root: t('common:nav.home'),
        sub: t('common:nav.campaigns'),
        subLink: '/campaigns',
        current: isRec ? t('common:nav.aiRecommendation') : t('common:nav.outreach'),
      };
    }
    if (
      p.includes('/campaigns/detail') ||
      p.includes('/campaign-detail') ||
      (p.startsWith('/campaigns/') && p !== '/campaigns' && p !== '/campaigns/create')
    ) {
      return { root: t('common:nav.home'), sub: t('common:nav.campaigns'), subLink: '/campaigns', current: t('brand:campaignDetail') };
    }

    if (p === '/campaigns/create') {
      return { root: t('common:nav.home'), sub: t('common:nav.campaigns'), subLink: '/campaigns', current: t('brand:campaignCreate') };
    }
    if (p === '/campaigns' || p === '/campaigns/management') {
      return { root: t('common:nav.home'), current: t('common:nav.campaigns') };
    }
    if (p.includes('/creators/shortlist')) {
      return { root: t('common:nav.home'), sub: t('common:nav.discovery'), subLink: '/creators', current: t('common:nav.shortlist') };
    }
    if (p.includes('/creators/recommendations')) {
      return { root: t('common:nav.home'), sub: t('common:nav.discovery'), subLink: '/creators', current: t('brand:aiSuggestions') };
    }
    if (
      p.includes('/creator-detail') ||
      p.includes('/creators/detail') ||
      (p.startsWith('/creators/') && p !== '/creators/shortlist' && p !== '/creators/recommendations' && p !== '/creators/discover')
    ) {
      return { root: t('common:nav.home'), sub: t('common:nav.discovery'), subLink: '/creators', current: t('brand:creatorDetail') };
    }
    if (p.includes('/creators')) return { root: t('common:nav.home'), current: t('common:nav.discovery') };
    if (p.includes('/crm') || p.includes('/outreach') || p.includes('/relationships')) return { root: t('common:nav.home'), current: t('common:nav.outreach') };
    if (p.startsWith('/collaboration/')) {
      const returnTo = location.state?.returnTo;
      return {
        root: t('common:nav.home'), sub: t('common:nav.collaboration'),
        subLink: typeof returnTo === 'string' && returnTo.startsWith('/collaboration?') ? returnTo : '/collaboration',
        current: t('common:nav.detail'),
      };
    }
    if (p.includes('/collaboration')) return { root: t('common:nav.home'), current: t('common:nav.collaboration') };
    if (p.startsWith('/campaign-history/')) {
      return {
        root: t('common:nav.home'), sub: t('common:nav.history'), subLink: '/campaign-history' + location.search,
        current: t('brand:campaignDetail'),
      };
    }
    if (p === '/campaign-history' || p === '/history') {
      return { root: t('common:nav.home'), sub: t('common:nav.performance'), subLink: '/performance', current: t('common:nav.history') };
    }
    if (p.includes('/performance')) return { root: t('common:nav.home'), current: t('common:nav.performance') };
    if (p.includes('/subscription') || p.includes('/billing') || p.includes('/plans')) return { root: t('common:nav.home'), current: t('common:nav.billing') };
    if (p.includes('/brand-profile')) return { root: t('common:nav.home'), current: t('common:nav.brandProfile') };
    return { root: t('common:nav.home'), current: t('common:nav.overview') };
  };

  const pageInfo = getPageInfo();

  return (
    <Header className="app-header">
      <div className="app-header-inner" style={{ width: '100%', maxWidth: '100%' }}>
        {/* Left: Breadcrumbs */}
        <div className="header-breadcrumbs">
          {onOpenNavigation && <Button type="text" icon={<MenuOutlined />}
            aria-label="Mở menu điều hướng" onClick={onOpenNavigation} />}
          <span className="header-bc-root" onClick={() => navigate(pageInfo.root === t('common:nav.campaigns') ? '/campaigns' : '/dashboard')}>
            <HomeOutlined style={{ marginRight: 4, fontSize: 12 }} />
            {pageInfo.root}
          </span>
          <RightOutlined style={{ fontSize: 9, color: '#94A3B8' }} />
          {pageInfo.sub ? (
            <>
              <span
                className="header-bc-root"
                title={pageInfo.sub}
                style={{ minWidth: 0, maxWidth: 'min(38vw, 440px)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                onClick={() => {
                  if (!pageInfo.subLink) return;
                  const options = pageInfo.subLink.startsWith('/collaboration?') && location.state?.returnToState
                    ? { state: location.state.returnToState }
                    : pageInfo.subLink === '/campaigns/detail' && location.state?.discoveryBreadcrumb
                      ? { state: { campaignId: location.state.discoveryBreadcrumb.id } }
                      : undefined;
                  navigate(pageInfo.subLink, options);
                }}
              >
                {pageInfo.sub}
              </span>
              <RightOutlined style={{ fontSize: 9, color: '#94A3B8' }} />
              <span className="header-bc-current">{pageInfo.current}</span>
            </>
          ) : (
            <span className="header-bc-current">{pageInfo.current}</span>
          )}
        </div>

        {/* Right: Preferences & Notification Bell */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <PreferenceControls compact />
          <NotificationBell />
        </div>
      </div>
    </Header>
  );
}
