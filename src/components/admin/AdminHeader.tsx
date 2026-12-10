import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Layout, Button } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  MenuOutlined,
  HomeOutlined,
  RightOutlined,
} from '@ant-design/icons';
import NotificationBell from '../layout/NotificationBell';
import { PreferenceControls } from '../common/PreferenceControls';
import { ADMIN_ROUTES, DATA_MANAGER_ROUTES } from '../../constants/adminRoutes';
import { authService } from '../../services/api/authService';

const { Header } = Layout;

interface AdminHeaderProps {
  title?: string;
  mobile?: boolean;
  menuOpen?: boolean;
  onOpenMenu?: () => void;
}

export default function AdminHeader({ title, mobile, menuOpen, onOpenMenu }: AdminHeaderProps) {
  const { t } = useTranslation(['common', 'admin']);
  const location = useLocation();
  const isManager = authService.isManager();

  const getPageInfo = () => {
    const p = location.pathname;
    if (title) {
      return { current: title };
    }
    if (p.includes('/data-sources') || p.includes('/taxonomy')) {
      return { current: t('admin:dataSources') };
    }
    if (p.includes('/jobs')) {
      return { current: t('admin:jobs') };
    }
    if (p.includes('/data-quality')) {
      return { current: t('admin:dataQuality') };
    }
    if (p.includes('/scoring')) {
      return { current: t('admin:scoring') };
    }
    if (p.includes('/creator-claims')) {
      return { current: t('admin:creatorClaims') };
    }
    if (p.includes('/creators')) {
      return { current: t('admin:creatorsCatalog') };
    }
    if (p.includes('/accounts')) {
      if (location.search.includes('permissions')) {
        return { current: t('admin:permissions') };
      }
      return { current: t('admin:accounts') };
    }
    if (p.includes('/subscriptions')) {
      return { current: t('admin:subscriptions') };
    }
    if (p.includes('/payments')) {
      return { current: t('admin:payments') };
    }
    if (p.includes('/audit')) {
      return { current: t('admin:audit') };
    }
    return { current: isManager ? t('admin:dashboardData') : t('admin:dashboardSystem') };
  };

  const pageInfo = getPageInfo();

  return (
    <Header className="app-header admin-glass-header">
      <div className="app-header-inner" style={{ maxWidth: '100%' }}>
        {mobile && (
          <Button
            className="admin-menu-trigger"
            aria-label="Mở menu điều hướng"
            aria-expanded={menuOpen}
            aria-controls="admin-navigation"
            icon={<MenuOutlined />}
            onClick={onOpenMenu}
          />
        )}

        {/* Left: Breadcrumbs */}
        <nav className="header-breadcrumbs" aria-label="Đường dẫn">
          <Link
            className="header-bc-root"
            to={isManager ? DATA_MANAGER_ROUTES.DASHBOARD : ADMIN_ROUTES.DASHBOARD}
          >
            <HomeOutlined style={{ marginRight: 5, fontSize: 13 }} />
            {t('common:nav.home')}
          </Link>
          <RightOutlined style={{ fontSize: 9, color: '#94A3B8' }} />
          <span className="header-bc-current" aria-current="page">
            {pageInfo.current}
          </span>
        </nav>

        {/* Right: Preferences & Notification Bell */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <PreferenceControls compact />
          <NotificationBell />
        </div>
      </div>
    </Header>
  );
}
