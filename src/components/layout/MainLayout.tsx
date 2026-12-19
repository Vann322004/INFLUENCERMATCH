import React, { useEffect, useState, lazy } from 'react';
import { Drawer, Grid, Layout } from 'antd';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getAccessToken, getStoredUser } from '../../services/authSession';
import './BrandResponsive.css';

const AppSider = lazy(() => import('./AppSider'));
const AppHeader = lazy(() => import('./AppHeader'));

const { Content } = Layout;

export default function MainLayout({ children }: {
  children: React.ReactNode;
  collaborationNavigation?: boolean;
}) {
  const { t } = useTranslation('common');
  const mobile = Grid.useBreakpoint().md === false;
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setMenuOpen(false); }, [location.key, mobile]);

  if (!getAccessToken()) return <Navigate to="/login" replace />;
  const role = getStoredUser()?.role?.toUpperCase();
  if (['ADMIN', 'SUPER_ADMIN'].includes(role)) return <Navigate to="/admin/dashboard" replace />;
  if (['MANAGER', 'DATA_MANAGER'].includes(role)) return <Navigate to="/data-manager/dashboard" replace />;
  if (['CREATOR', 'INFLUENCER'].includes(role)) return <Navigate to="/creator/dashboard" replace />;
  if (role !== 'BRAND') return <Navigate to="/login" replace />;

  return (
    <Layout
      className="brand-workspace"
      hasSider={!mobile}
      style={{
        minHeight: '100vh',
        maxHeight: '100vh',
        overflow: 'hidden',
        width: '100%',
        background: 'var(--im-workspace-bg)',
      }}
    >
      {mobile ? (
        <Drawer
          title={<span style={{ color: '#FFFFFF', fontWeight: 700 }}>{t('actions.openMenu')}</span>}
          placement="left"
          size="min(280px, 88vw)"
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          closeIcon={<span style={{ color: '#E2E8F0', fontSize: 16 }}>✕</span>}
          styles={{
            header: { background: 'var(--im-rail-bg)', borderBottom: '1px solid var(--im-rail-border)' },
            body: { padding: 0, background: 'var(--im-rail-bg)' },
          }}
          destroyOnHidden
        >
          <AppSider inDrawer />
        </Drawer>
      ) : (
        <AppSider />
      )}

      <Layout
        className="brand-main"
        style={{
          background: 'transparent',
          height: '100vh',
          overflowY: 'auto',
          overflowX: 'hidden',
          minWidth: 0,
          flex: 1,
          scrollBehavior: 'smooth',
          boxSizing: 'border-box',
        }}
      >
        <AppHeader onOpenNavigation={mobile ? () => setMenuOpen(true) : undefined} />

        <Content
          className="brand-content"
          style={{
            background: 'transparent',
            padding: mobile ? '12px 12px 24px' : '12px 24px 32px',
            overflow: 'visible',
            boxSizing: 'border-box',
            minWidth: 0,
            width: '100%',
          }}
        >
          <div className="app-page-wrapper" style={{ width: '100%', maxWidth: '100%' }}>
            {children}
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}
