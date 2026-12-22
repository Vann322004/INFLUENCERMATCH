import { useCreatorAccountAvatar } from '../../services/creatorAccountAvatar';
import React, { useState, useEffect } from 'react';
import { Layout, Dropdown, Tooltip } from 'antd';
import type { MenuProps } from 'antd';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AppstoreOutlined,
  TeamOutlined,
  BarChartOutlined,
  UserOutlined,
  CrownOutlined,
  LogoutOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { authService } from '../../services/api/authService';
import { brandService } from '../../services/api/brandService';
import { activeCampaignId } from '../../services/campaignContext';
import BrandLogo from './BrandLogo';

const { Sider } = Layout;

// ============================================================================
// Exact SVG Icons matching the Reference Design
// ============================================================================

/** Sidebar toggle icon [ | ] (rounded rectangle with left panel dividing line) */
const SidebarToggleIcon = ({ size = 18 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
  >
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <line x1="9" y1="3" x2="9" y2="21" />
  </svg>
);

/** Standing books icon [ |||\ ] for "Chiến dịch" (Campaigns) */
const LibraryBooksIcon = ({ size = 18 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
  >
    <path d="m16 6 4 14" />
    <path d="M12 6v14" />
    <path d="M8 8v12" />
    <path d="M4 4v16" />
  </svg>
);

/** Collaboration / Operations icon (clipboard with checkmark) for "Hợp tác & Vận hành" */
const CollaborationIcon = ({ size = 18 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', flexShrink: 0 }}
  >
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
    <path d="m9 14 2 2 4-4" />
  </svg>
);

// ============================================================================
// Sleek Capsule Pill Tooltip matching the user's reference design
// ============================================================================

interface ChatGptTooltipProps {
  title: string;
  shortcut?: string;
  placement?: 'right' | 'top' | 'bottom' | 'left';
  children: React.ReactElement;
  disabled?: boolean;
}

function ChatGptTooltip({
  title,
  shortcut,
  placement = 'right',
  children,
  disabled = false,
}: ChatGptTooltipProps) {
  if (disabled) return children;

  return (
    <Tooltip
      placement={placement}
      arrow={false}
      mouseEnterDelay={0.12}
      mouseLeaveDelay={0.04}
      rootClassName="chatgpt-capsule-tooltip"
      title={
        <div className="chatgpt-tooltip-content">
          <span className="chatgpt-tooltip-text">{title}</span>
          {shortcut && <span className="chatgpt-tooltip-shortcut">{shortcut}</span>}
        </div>
      }
    >
      {children}
    </Tooltip>
  );
}

// ============================================================================
// Main AppSider Component - Phương án 2: Tối ưu Toàn diện
// ============================================================================

interface AppSiderProps {
  collapsed?: boolean;
  inDrawer?: boolean;
}

function BrandAvatar({ name, initials }: { name: string; initials: string }) {
  const [logo, setLogo] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    brandService.getMyBrandForEdit()
      .then(profile => {
        if (active) setLogo(profile?.brand.logoUrl?.trim() || null);
      })
      .catch(() => {
        // Keep the initials when the brand profile is unavailable.
      });
    return () => { active = false; };
  }, []);

  return logo ? (
    <img
      src={logo}
      alt={name}
      onError={() => setLogo(null)}
      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
    />
  ) : initials;
}

export default function AppSider({ collapsed: initialCollapsed = false, inDrawer = false }: AppSiderProps) {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = authService.getCurrentUser();

  // Persist collapsed preference in localStorage
  const [desktopCollapsed, setCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('influencer_sidebar_collapsed');
    return saved !== null ? saved === 'true' : initialCollapsed;
  });

  const collapsed = !inDrawer && desktopCollapsed;
  useEffect(() => {
    if (!inDrawer) localStorage.setItem('influencer_sidebar_collapsed', String(desktopCollapsed));
  }, [desktopCollapsed, inDrawer]);

  // Global Keyboard Shortcut: Ctrl+Shift+S (or Cmd+Shift+S) to toggle sidebar
  useEffect(() => {
    if (inDrawer) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inDrawer]);

  // Compute initials (e.g. "AM" or "VN") for avatar circle matching reference image
  const getInitials = () => {
    if (currentUser?.fullName) {
      const parts = currentUser.fullName.trim().split(/\s+/);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }
      return parts[0].slice(0, 2).toUpperCase();
    }
    return 'AM';
  };

  const creatorPhoto = useCreatorAccountAvatar(currentUser?.role === 'CREATOR' ? currentUser.id : undefined);
  const initials = getInitials();
  const userName = currentUser?.fullName || t('actions.brandWorkspace');
  const userSubline = currentUser?.email || t('actions.brandWorkspace');

  // Determine active key from current URL path
  const getActiveKey = (): 'subscription' | 'collaboration' | 'crm' | 'performance' | 'campaigns' | 'dashboard' | 'profile' => {
    const path = location.pathname;
    if (path.includes('profile')) return 'profile';
    if (path.includes('subscription') || path.includes('billing') || path.includes('plans')) return 'subscription';
    if (path.includes('collaboration') || path.includes('collab') || path.includes('operations')) return 'collaboration';
    if (path.includes('crm') || path.includes('outreach') || path.includes('relationship')) return 'crm';
    if (path.startsWith('/campaign-history') || path === '/history'
      || path.includes('performance') || path.includes('reports') || path.includes('analytics')) return 'performance';
    if (
      path.includes('campaign') ||
      path.includes('creator') ||
      path.includes('discovery') ||
      path.includes('shortlist') ||
      path.includes('recommendation') ||
      path.includes('pipeline')
    ) {
      return 'campaigns';
    }
    return 'dashboard';
  };

  const activeKey = getActiveKey();

  const handleLogout = () => {
    authService.logout();
    navigate('/login');
  };

  const userDropdownItems: MenuProps['items'] = [
    { key: 'user-profile', icon: <UserOutlined />, label: t('actions.personalProfile'), onClick: () => navigate('/profile') },
    { key: 'brand-profile', icon: <SettingOutlined />, label: t('nav.brandProfile'), onClick: () => navigate('/brand-profile') },
    { type: 'divider' },
    { key: 'logout', icon: <LogoutOutlined />, danger: true, label: t('actions.logout'), onClick: handleLogout },
  ];

  // Flat 5 Core Business Domains
  const navItems = [
    {
      key: 'dashboard',
      label: t('nav.overview'),
      icon: <AppstoreOutlined style={{ fontSize: 18 }} />,
      path: '/dashboard',
    },
    {
      key: 'campaigns',
      label: t('nav.campaigns'),
      icon: <LibraryBooksIcon size={18} />,
      path: '/campaigns',
    },
    {
      key: 'crm',
      label: t('nav.outreach'),
      icon: <TeamOutlined style={{ fontSize: 18 }} />,
      path: '/crm',
    },
    {
      key: 'collaboration',
      label: t('nav.collaboration'),
      icon: <CollaborationIcon size={18} />,
      path: '/collaboration',
    },
    {
      key: 'performance',
      label: t('nav.performance'),
      icon: <BarChartOutlined style={{ fontSize: 18 }} />,
      path: '/performance',
    },
  ];

  const handleNavClick = (item: { key: string; path: string }) => {
    const selectedCampaignId = activeCampaignId();
    if (selectedCampaignId) {
      if (item.key === 'crm') {
        navigate(`/crm?campaignId=${encodeURIComponent(selectedCampaignId)}`, {
          state: { campaignId: selectedCampaignId },
        });
        return;
      }
      if (item.key === 'collaboration') {
        navigate(`/collaboration?campaign=${encodeURIComponent(selectedCampaignId)}`);
        return;
      }
      if (item.key === 'performance') {
        navigate('/performance', { state: { campaignId: selectedCampaignId } });
        return;
      }
    }
    navigate(item.path);
  };

  return (
    <Sider
      width={inDrawer ? '100%' : 248}
      collapsedWidth={62}
      collapsed={collapsed}
      className={'app-sider' + (inDrawer ? ' app-sider-in-drawer' : '')}
    >
      {/* ──────────────────────────────────────────────────────────────────
          COLLAPSED MODE: Clean 5-Domain Rail with Tooltip
          ────────────────────────────────────────────────────────────────── */}
      {collapsed ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {/* Top Section: Logo that morphs into Sidebar Toggle Icon on hover */}
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ marginBottom: 12 }}>
              <ChatGptTooltip title={t('actions.expandSidebar')} shortcut="Ctrl+Shift+S">
                <button
                  type="button"
                  className="sidebar-rail-logo-btn"
                  onClick={() => setCollapsed(false)}
                  aria-label={t('actions.expandSidebar')}
                >
                  <div className="sidebar-logo-icon-box">
                    <img src="/logo.png" alt="InfluencerMatch Logo" className="sidebar-logo-img" />
                    <span className="sidebar-toggle-glyph">
                      <SidebarToggleIcon size={20} />
                    </span>
                  </div>
                </button>
              </ChatGptTooltip>
            </div>

            {/* Subtle Divider */}
            <div
              style={{
                width: 32,
                height: 1,
                backgroundColor: 'rgba(124, 58, 237, 0.12)',
                marginBottom: 10,
              }}
            />

            {/* Core Domain Navigation Rail (5 flat items) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {navItems.map((item) => (
                <ChatGptTooltip key={item.key} title={item.label}>
                  <button
                    type="button"
                    className={`sidebar-rail-btn ${activeKey === item.key ? 'active' : ''}`}
                    onClick={() => handleNavClick(item)}
                    aria-label={item.label}
                  >
                    {item.icon}
                  </button>
                </ChatGptTooltip>
              ))}
            </div>
          </div>

          {/* Account avatar */}
          <div style={{ marginTop: 'auto', paddingTop: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <Dropdown menu={{ items: userDropdownItems }} placement="topRight" trigger={['click']}>
              <div>
                <ChatGptTooltip title={t('actions.accountProfile')}>
                  <button type="button" className="sidebar-rail-avatar-btn" aria-label={t('actions.accountProfile')}>
                    <span style={{ color: '#FFFFFF', fontWeight: 800, fontSize: 12.5 }}>
                      {creatorPhoto ? <img src={creatorPhoto} alt={userName} style={{width:28,height:28,borderRadius:'50%',objectFit:'cover'}}/> : initials}
                    </span>
                  </button>
                </ChatGptTooltip>
              </div>
            </Dropdown>
          </div>
        </div>
      ) : (
        /* ──────────────────────────────────────────────────────────────────
           EXPANDED MODE: Clean 5-Item Flat Domain Architecture
           ────────────────────────────────────────────────────────────────── */
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            justifyContent: 'space-between',
          }}
        >
          {/* Top Section: Brand Logo & Text that morphs into Sidebar Toggle on hover */}
          <div>
            <div className="sidebar-expanded-header">
              {inDrawer ? (
                <BrandLogo href="/dashboard" variant="cinematic" />
              ) : (
                <ChatGptTooltip title={t('actions.collapseSidebar')} shortcut="Ctrl+Shift+S" placement="bottom">
                  <button
                    type="button"
                    className="sidebar-brand-btn"
                    onClick={() => setCollapsed(true)}
                    aria-label={t('actions.collapseSidebar')}
                    aria-expanded={!collapsed}
                  >
                    <div className="sidebar-logo-icon-box">
                      <img src="/logo.png" alt="InfluencerMatch Logo" className="sidebar-logo-img" />
                      <span className="sidebar-toggle-glyph">
                        <SidebarToggleIcon size={20} />
                      </span>
                    </div>
                    <span className="sidebar-brand-name">Influencer<span className="sidebar-brand-match">Match</span></span>
                  </button>
                </ChatGptTooltip>
              )}
            </div>

            {/* Navigation Menu List (Flat 5-Item Domain Architecture) */}
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }} aria-label={t('nav.overview')}>
              {navItems.map((item) => {
                const isActive = activeKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavClick(item)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                  >
                    <span className="sidebar-nav-icon">{item.icon}</span>
                    <span className="sidebar-nav-label">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Section: User Card + Plan Action Pill */}
          <div className="sidebar-bottom-user-section">
            <Dropdown menu={{ items: userDropdownItems }} placement="topRight" trigger={['click']}>
              <button type="button" className="sidebar-user-info-row" style={{ cursor: 'pointer', width: '100%', textAlign: 'left', border: 0 }}>
                <div className="sidebar-user-avatar" style={{ overflow: 'hidden' }}>
                  {currentUser?.role === 'BRAND' ? (
                    <BrandAvatar key={currentUser.id} name={userName} initials={initials} />
                  ) : (
                    creatorPhoto ? <img src={creatorPhoto} alt={userName} style={{width:'100%', height:'100%', objectFit:'cover'}}/> : initials
                  )}
                </div>

                <div className="sidebar-user-details" style={{ flex: 1, minWidth: 0 }}>
                  <div className="sidebar-user-name">
                    {userName}
                  </div>
                  <div className="sidebar-user-role">
                    {userSubline}
                  </div>
                </div>

                <SettingOutlined style={{ fontSize: 14, color: 'rgba(243, 240, 248, 0.56)', marginLeft: 'auto', flexShrink: 0 }} />
              </button>
            </Dropdown>

            <button
              type="button"
              onClick={() => navigate('/subscription')}
              className="sidebar-claim-pill-btn"
            >
              <CrownOutlined style={{ fontSize: 13, color: '#B6A0E5' }} />
              <span>{t('nav.billing')}</span>
            </button>
          </div>
        </div>
      )}
    </Sider>
  );
}

