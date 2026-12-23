import SigningReturn from './pages/collaboration/SigningReturn';
import React, { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useSearchParams, useParams, useLocation } from 'react-router-dom';
import LandingPage from './pages/landing/hero/HeroLanding';
import './i18n';
import { LanguageProvider } from './contexts/LanguageContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { RouteErrorBoundary, RouteSkeleton } from './components/common/RouteFallback';

const AntdShell = lazy(() => import('./components/common/AntdShell'));
const CopilotWorkspace = lazy(() =>
  import('./features/copilot').then(m => ({ default: m.CopilotWorkspace })),
);
const MainLayout = lazy(() => import('./components/layout/MainLayout'));
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const CampaignPage = lazy(() => import('./pages/campaign/CampaignPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const AuthLayout = lazy(() => import('./components/layout/AuthLayout'));
const CreateCampaignPage = lazy(() => import('./pages/campaign/CreateCampaignPage'));
const CreatorDiscoveryPage = lazy(() => import('./pages/creator/CreatorDiscoveryPage'));
const CreatorDetailPage = lazy(() => import('./pages/creator/CreatorDetailPage'));
const CreatorShortlistPage = lazy(() => import('./pages/creator/CreatorShortlistPage'));
const ShortlistComparePage = lazy(() => import('./pages/creator/ShortlistComparePage'));
const CampaignManagementPage = lazy(() => import('./pages/campaign/CampaignManagementPage'));
const CampaignListPage = lazy(() => import('./pages/campaign/CampaignListPage'));
const CampaignDetailPage = lazy(() => import('./pages/campaign/CampaignDetailPage'));
const SubscriptionPage = lazy(() => import('./pages/subscription/SubscriptionPage'));
const BrandProfilePage = lazy(() => import('./pages/brand/BrandProfilePage'));
const BrandOnboardingPage = lazy(() => import('./pages/brand/BrandProfilePage').then(m => ({ default: m.BrandOnboardingPage })));
const OutreachCrmPage = lazy(() => import('./pages/crm/CampaignOutreachPage'));
const CooperationInvitationPage = lazy(() => import('./pages/crm/CooperationInvitationPage'));
const CreatorRegisterPage = lazy(() => import('./pages/auth/CreatorRegisterPage'));
const UserProfilePage = lazy(() => import('./pages/auth/UserProfilePage'));
const CollaborationPage = lazy(() => import('./pages/collaboration/CollaborationPage'));
const CollaborationDetailPage = lazy(() => import('./pages/collaboration/CollaborationDetailPage'));
const PerformancePage = lazy(() => import('./pages/performance/PerformancePage'));
const CampaignHistoryPage = lazy(() => import('./pages/history/CampaignHistoryPage'));
import './styles/custom.css';

// ── Admin Imports ────────────────────────────────────
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'));
const AdminProtectedRoute = lazy(() => import('./components/admin/AdminProtectedRoute'));
const AdminDashboardPage = lazy(() => import('./pages/admin/dashboard/AdminDashboardPage'));
const AdminAiUsagePage = lazy(() => import('./pages/admin/ai-usage/AdminAiUsagePage'));
const AccountManagementPage = lazy(() => import('./pages/admin/accounts/AccountManagementPage'));
const AccountDetailPage = lazy(() => import('./pages/admin/accounts/AccountDetailPage'));
const SubscriptionPlansPage = lazy(() => import('./pages/admin/subscriptions/SubscriptionPlansPage'));
const PaymentsPage = lazy(() => import('./pages/admin/payments/PaymentsPage'));
const AuditLogPage = lazy(() => import('./pages/admin/audit/AuditLogPage'));
const AdminSupportRequestsPage = lazy(() => import('./pages/admin/support/AdminSupportRequestsPage'));

// ── Data Manager Imports ─────────────────────────────
const DataManagerDashboardPage = lazy(() => import('./pages/data-manager/dashboard/DataManagerDashboardPage'));
const CreatorCatalogPage = lazy(() => import('./pages/data-manager/creators/CreatorCatalogPage'));
const SavedCreatorsPage = lazy(() => import('./pages/data-manager/creators/SavedCreatorsPage'));
const CreatorClaimReviewPage = lazy(() => import('./pages/data-manager/claims/CreatorClaimReviewPage'));
const CollectionJobsPage = lazy(() => import('./pages/data-manager/jobs/CollectionJobsPage'));
const DataQualityPage = lazy(() => import('./pages/data-manager/quality/DataQualityPage'));
const DataSourcesPage = lazy(() => import('./pages/data-manager/datasources/DataSourcesPage'));
const ScoringConfigPage = lazy(() => import('./pages/data-manager/scoring/ScoringConfigPage'));

// ── Creator Actor Imports ──────────────────────────────
const CreatorLayout = lazy(() => import('./components/creator/CreatorLayout'));
const CreatorProtectedRoute = lazy(() => import('./components/creator/CreatorProtectedRoute'));
const CreatorPortalPage = lazy(() => import('./pages/creator/portal/CreatorPortalPage'));
import { useAccountLogoutSync } from './hooks/useAccountLogoutSync';
import { getAccessToken, getStoredUser, getAuthSessionId } from './services/authSession';

const DevDesignSystemShowcase = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/DesignSystemShowcasePage'))
  : null;

// Chuyển hướng trang pháp lý tĩnh để tránh rơi vào fallback route
function LegalDocumentRedirect({ href }: { href: string }) {
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return null;
}

// Guard cho /brand-onboarding (chỉ cho phép tài khoản BRAND đã đăng nhập)
function BrandOnboardingRoute({ children }: { children: React.ReactNode }) {
  if (!getAccessToken()) return <Navigate to="/login" replace />;
  const role = getStoredUser()?.role?.toUpperCase();
  if (['ADMIN', 'SUPER_ADMIN'].includes(role)) return <Navigate to="/admin/dashboard" replace />;
  if (['MANAGER', 'DATA_MANAGER'].includes(role)) return <Navigate to="/data-manager/dashboard" replace />;
  if (['CREATOR', 'INFLUENCER'].includes(role)) return <Navigate to="/creator/dashboard" replace />;
  if (role !== 'BRAND') return <Navigate to="/login" replace />;
  return <>{children}</>;
}

// Đồng bộ đăng xuất cùng tài khoản và làm sạch UUID trên thanh URL.
function SessionSyncHandler() {
  useAccountLogoutSync();

  return null;
}

// Dispatcher cho route /campaign-management: nếu có query param tab (ví dụ: tab=recommendation) thì mở CampaignManagementPage
function CampaignManagementRouteDispatcher() {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab');
  if (tab === 'crm' || tab === 'pipeline' || tab === 'kanban') {
    const cid = searchParams.get('campaignId');
    return <Navigate to="/crm" replace state={cid ? { campaignId: cid } : undefined} />;
  }
  if (tab === 'recommendation' || tab === 'tasks' || tab === 'analytics') {
    return <CampaignManagementPage />;
  }
  return <CampaignListPage />;
}

// Chuyển hướng route /campaign-management/:id để ẩn hoàn toàn UUID khỏi URL bar của trình duyệt
function CampaignManagementIdRedirect() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const next = new URLSearchParams(searchParams);
  if (id) next.set('campaignId', id);
  if (!next.has('tab')) next.set('tab', 'recommendation');
  if (next.get('tab') === 'crm') {
    const campaignId = id || next.get('campaignId') || '';
    return <Navigate to="/crm" replace state={campaignId ? { campaignId } : undefined} />;
  }
  if (next.get('tab') === 'recommendation') {
    const creatorIds = next.get('creatorIds')?.split(',') ?? [];
    const campaignId = id || next.get('campaignId') || '';
    next.delete('campaignId'); next.delete('creatorIds'); next.delete('candidateSource');
    return <Navigate to={'/campaign-management?' + next} replace state={{ recommendationContext: { sessionId: getAuthSessionId(), campaignId, creatorIds } }} />;
  }
  return <Navigate to={'/campaign-management?' + next} replace />;
}

function CollaborationDetailIdRedirect() {
  const { collaborationId } = useParams<{ collaborationId: string }>();
  const location = useLocation();
  const returnTo = typeof location.state?.returnTo === 'string' ? location.state.returnTo : undefined;
  return <Navigate
    to={{ pathname: '/collaboration/detail', search: location.search }}
    replace
    state={{ collaborationId, ...(returnTo ? { returnTo } : {}) }}
  />;
}

function CollaborationListRouteDispatcher() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const campaignId = params.get('campaign') || params.get('campaignId');
  if (params.has('campaign') || params.has('campaignId')) {
    params.delete('campaign');
    params.delete('campaignId');
    const priorState = location.state && typeof location.state === 'object'
      ? location.state as Record<string, unknown> : {};
    return <Navigate
      to={{ pathname: location.pathname, search: params.size ? '?' + params : '' }}
      replace
      state={{ ...priorState, ...(campaignId ? { campaignId } : {}) }}
    />;
  }
  return <MainLayout collaborationNavigation><CollaborationPage /></MainLayout>;
}

function RouteShell() {
  const { pathname } = useLocation();
  const isLightweightPublic = pathname === '/' || pathname === '/landing' || pathname === '/terms-of-service' || pathname === '/privacy-policy';

  const routes = (
    <Routes>
          {/* Public Landing Page / Homepage */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/terms-of-service" element={<LegalDocumentRedirect href="/terms-of-service.html" />} />
          <Route path="/privacy-policy" element={<LegalDocumentRedirect href="/privacy-policy.html" />} />
          <Route path="/contracts/return/:attempt" element={<SigningReturn />} />
          <Route path="/contracts/sign" element={<p>Liên kết ký bằng OTP đã đóng. Hãy đăng nhập cổng thông tin nhà sáng tạo để kiểm tra hợp đồng ký tay.</p>} />
          <Route path="/cooperation-invitations" element={<CooperationInvitationPage />} />
          <Route path="/auth/creator/register" element={<AuthLayout><CreatorRegisterPage /></AuthLayout>} />

          {/* Auth Routes */}
          <Route path="/login" element={<AuthLayout><LoginPage /></AuthLayout>} />
          <Route path="/register" element={<AuthLayout><RegisterPage /></AuthLayout>} />
          <Route path="/forgot-password" element={<AuthLayout><ForgotPasswordPage /></AuthLayout>} />
          <Route path="/reset-password" element={<AuthLayout><ResetPasswordPage /></AuthLayout>} />

          {/* Dashboard Page Route */}
          <Route
            path="/dashboard"
            element={
              <MainLayout>
                <DashboardPage />
              </MainLayout>
            }
          />

          {/* Campaigns Page Route */}
          <Route
            path="/campaigns"
            element={
              <MainLayout>
                <CampaignPage />
              </MainLayout>
            }
          />

          {/* Campaign Detail Route (Hỗ trợ URL sạch không lộ ID) */}
          <Route
            path="/campaigns/detail"
            element={
              <MainLayout>
                <CampaignDetailPage />
              </MainLayout>
            }
          />
          <Route
            path="/campaign-detail"
            element={
              <MainLayout>
                <CampaignDetailPage />
              </MainLayout>
            }
          />
          <Route
            path="/campaign-management/detail"
            element={
              <MainLayout>
                <CampaignDetailPage />
              </MainLayout>
            }
          />
          <Route
            path="/campaigns/:id"
            element={
              <MainLayout>
                <CampaignDetailPage />
              </MainLayout>
            }
          />
          <Route
            path="/campaign-detail/:id"
            element={
              <MainLayout>
                <CampaignDetailPage />
              </MainLayout>
            }
          />

          {/* Create Campaign Route */}
          <Route
            path="/campaigns/create"
            element={
              <MainLayout>
                <CreateCampaignPage />
              </MainLayout>
            }
          />
          <Route
            path="/create-campaign"
            element={
              <MainLayout>
                <CreateCampaignPage />
              </MainLayout>
            }
          />

          {/* Edit Campaign Routes */}
          <Route
            path="/campaigns/edit"
            element={<MainLayout><CreateCampaignPage /></MainLayout>}
          />
          <Route
            path="/campaigns/:id/edit"
            element={
              <MainLayout>
                <CreateCampaignPage />
              </MainLayout>
            }
          />
          <Route
            path="/campaigns/edit/:id"
            element={
              <MainLayout>
                <CreateCampaignPage />
              </MainLayout>
            }
          />

          {/* Discover Creators Route */}
          <Route
            path="/discovery"
            element={
              <MainLayout>
                <CreatorDiscoveryPage />
              </MainLayout>
            }
          />
          <Route
            path="/creators"
            element={
              <MainLayout>
                <CreatorDiscoveryPage />
              </MainLayout>
            }
          />
          <Route
            path="/creators/discover"
            element={
              <MainLayout>
                <CreatorDiscoveryPage />
              </MainLayout>
            }
          />
          <Route
            path="/creators-match"
            element={
              <MainLayout>
                <CreatorDiscoveryPage />
              </MainLayout>
            }
          />
          <Route
            path="/discovery"
            element={
              <MainLayout>
                <CreatorDiscoveryPage />
              </MainLayout>
            }
          />

          {/* Creator Detail Routes */}
          <Route
            path="/creators/:id"
            element={
              <MainLayout>
                <CreatorDetailPage />
              </MainLayout>
            }
          />
          <Route
            path="/creators/detail"
            element={
              <MainLayout>
                <CreatorDetailPage />
              </MainLayout>
            }
          />
          <Route
            path="/creator-detail"
            element={
              <MainLayout>
                <CreatorDetailPage />
              </MainLayout>
            }
          />

          {/* Shortlists & Comparison Routes */}
          <Route
            path="/shortlists"
            element={
              <MainLayout>
                <CreatorShortlistPage />
              </MainLayout>
            }
          />
          <Route
            path="/creators/shortlist"
            element={
              <MainLayout>
                <CreatorShortlistPage />
              </MainLayout>
            }
          />
          <Route
            path="/creators/shortlist/compare"
            element={
              <MainLayout>
                <ShortlistComparePage />
              </MainLayout>
            }
          />
          <Route
            path="/shortlist"
            element={
              <MainLayout>
                <CreatorShortlistPage />
              </MainLayout>
            }
          />

          {/* Campaign Management — List or Tab Detail */}
          <Route
            path="/campaign-management"
            element={
              <MainLayout>
                <CampaignManagementRouteDispatcher />
              </MainLayout>
            }
          />
          <Route
            path="/pipeline"
            element={
              <MainLayout>
                <CampaignListPage />
              </MainLayout>
            }
          />
          <Route
            path="/campaigns/management"
            element={
              <MainLayout>
                <CampaignListPage />
              </MainLayout>
            }
          />
          {/* Outreach & Relationship CRM Routes */}
          <Route
            path="/crm"
            element={
              <MainLayout>
                <OutreachCrmPage />
              </MainLayout>
            }
          />
          <Route
            path="/outreach"
            element={
              <MainLayout>
                <OutreachCrmPage />
              </MainLayout>
            }
          />
          <Route
            path="/outreach-crm"
            element={
              <MainLayout>
                <OutreachCrmPage />
              </MainLayout>
            }
          />
          <Route
            path="/relationships"
            element={
              <MainLayout>
                <OutreachCrmPage />
              </MainLayout>
            }
          />

          {/* Collaboration & Operations Routes */}
          <Route
            path="/collaboration"
            element={<CollaborationListRouteDispatcher />}
          />
          <Route
            path="/collaboration/detail"
            element={
              <MainLayout collaborationNavigation>
                <CollaborationDetailPage brand />
              </MainLayout>
            }
          />
          <Route
            path="/collaboration/:collaborationId"
            element={<CollaborationDetailIdRedirect />}
          />
          <Route
            path="/collab"
            element={<CollaborationListRouteDispatcher />}
          />
          <Route
            path="/operations"
            element={
              <MainLayout collaborationNavigation>
                <CollaborationPage />
              </MainLayout>
            }
          />

          {/* Campaign Pipeline Detail — Chuyển hướng và ẩn UUID khỏi URL */}
          <Route
            path="/campaign-management/:id"
            element={<CampaignManagementIdRedirect />}
          />

          {/* AI Recommendation Routes */}
          <Route
            path="/recommendations"
            element={
              <MainLayout>
                <CampaignManagementPage />
              </MainLayout>
            }
          />
          <Route
            path="/creators/recommendations"
            element={
              <MainLayout>
                <CampaignManagementPage />
              </MainLayout>
            }
          />
          <Route
            path="/ai-recommendations"
            element={
              <MainLayout>
                <CampaignManagementPage />
              </MainLayout>
            }
          />

          {/* Performance & Analytics Routes */}
          <Route
            path="/performance"
            element={
              <MainLayout>
                <PerformancePage />
              </MainLayout>
            }
          />
          <Route
            path="/reports"
            element={
              <MainLayout>
                <PerformancePage />
              </MainLayout>
            }
          />
          <Route
            path="/analytics"
            element={
              <MainLayout>
                <PerformancePage />
              </MainLayout>
            }
          />

          {/* Campaign History Routes */}
          <Route
            path="/campaign-history"
            element={
              <MainLayout collaborationNavigation>
                <CampaignHistoryPage />
              </MainLayout>
            }
          />
          <Route
            path="/campaign-history/detail"
            element={
              <MainLayout collaborationNavigation>
                <CampaignHistoryPage />
              </MainLayout>
            }
          />
          <Route
            path="/campaign-history/:campaignId"
            element={
              <MainLayout collaborationNavigation>
                <CampaignHistoryPage />
              </MainLayout>
            }
          />
          <Route
            path="/history"
            element={
              <MainLayout collaborationNavigation>
                <CampaignHistoryPage />
              </MainLayout>
            }
          />

          {/* Subscription & Billing Routes */}
          <Route
            path="/subscription"
            element={
              <MainLayout>
                <SubscriptionPage />
              </MainLayout>
            }
          />
          <Route
            path="/billing"
            element={
              <MainLayout>
                <SubscriptionPage />
              </MainLayout>
            }
          />
          <Route
            path="/plans"
            element={
              <MainLayout>
                <SubscriptionPage />
              </MainLayout>
            }
          />

          {/* Brand Profile Routes */}
          <Route path="/brand-onboarding" element={<BrandOnboardingRoute><BrandOnboardingPage /></BrandOnboardingRoute>} />
          <Route
            path="/brand-profile"
            element={
              <MainLayout collaborationNavigation>
                <BrandProfilePage />
              </MainLayout>
            }
          />
          <Route
            path="/profile"
            element={
              <MainLayout collaborationNavigation>
                <UserProfilePage />
              </MainLayout>
            }
          />

          {/* ── Admin Routes (/admin/*) ─────────────────────── */}
          {/* Admin login dùng chung trang /login của Brand */}
          <Route path="/admin/login" element={<Navigate to="/login" replace />} />

          {/* Admin Protected Pages — wrapped in AdminLayout */}
          <Route
            path="/admin"
            element={
              <AdminProtectedRoute requireAdmin>
                <AdminLayout />
              </AdminProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminProtectedRoute requireAdmin><AdminDashboardPage /></AdminProtectedRoute>} />
            <Route path="ai-usage" element={<AdminProtectedRoute requireAdmin><AdminAiUsagePage /></AdminProtectedRoute>} />
            {/* Phase 3 — Account Management (Admin only) */}
            <Route path="accounts" element={<AdminProtectedRoute requireAdmin><AccountManagementPage /></AdminProtectedRoute>} />
            <Route path="accounts/detail" element={<AdminProtectedRoute requireAdmin><AccountDetailPage /></AdminProtectedRoute>} />
            <Route path="accounts/:id" element={<AdminProtectedRoute requireAdmin><AccountDetailPage /></AdminProtectedRoute>} />
            {/* Phase 7 — Subscriptions & Payments (Admin only) */}
            <Route path="subscriptions" element={<AdminProtectedRoute requireAdmin><SubscriptionPlansPage /></AdminProtectedRoute>} />
            <Route path="payments" element={<AdminProtectedRoute requireAdmin><PaymentsPage /></AdminProtectedRoute>} />
            {/* Phase 8 — Audit Log (Admin only) */}
            <Route path="audit" element={<AdminProtectedRoute requireAdmin><AuditLogPage /></AdminProtectedRoute>} />
            <Route path="support" element={<AdminProtectedRoute requireAdmin><AdminSupportRequestsPage /></AdminProtectedRoute>} />
            <Route path="profile" element={<UserProfilePage />} />
          </Route>

          {/* ── Data Manager Dedicated Routes (/data-manager/*) ─── */}
          <Route
            path="/data-manager"
            element={
              <AdminProtectedRoute requireManager>
                <AdminLayout />
              </AdminProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/data-manager/dashboard" replace />} />
            <Route path="dashboard" element={<DataManagerDashboardPage />} />
            <Route path="creators" element={<CreatorCatalogPage />} />
            <Route path="creator-list" element={<SavedCreatorsPage />} />
            <Route path="creator-claims" element={<CreatorClaimReviewPage />} />
            <Route path="jobs" element={<CollectionJobsPage />} />
            <Route path="data-quality" element={<DataQualityPage />} />
            <Route path="data-sources" element={<DataSourcesPage />} />
            <Route path="taxonomy" element={<DataSourcesPage />} />
            <Route path="scoring" element={<ScoringConfigPage />} />
            <Route path="profile" element={<UserProfilePage />} />
          </Route>

          {/* ── Creator Actor Routes (/creator/*) ──────────── */}
          <Route
            path="/creator"
            element={
              <CreatorProtectedRoute>
                <CreatorLayout />
              </CreatorProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/creator/dashboard" replace />} />
            <Route path="portal" element={<CreatorPortalPage />} />
            <Route path="dashboard" element={<CreatorPortalPage />} />
            <Route path="reach" element={<CreatorPortalPage />} />
            <Route path="verification" element={<CreatorPortalPage />} />
            <Route path="social-accounts" element={<CreatorPortalPage />} />
            <Route path="rate-card" element={<CreatorPortalPage />} />
            <Route path="bookings" element={<CreatorPortalPage />} />
            <Route path="bookings/detail" element={<CollaborationDetailPage brand={false} />} />
            <Route path="bookings/:collaborationId" element={<CollaborationDetailPage brand={false} />} />
            <Route path="profile" element={<UserProfilePage />} />
          </Route>

          {/* Development-only Design System Showcase (excluded from production routes) */}
          {DevDesignSystemShowcase && (
            <Route
              path="/__dev/design-system"
              element={
                <Suspense fallback={null}>
                  <DevDesignSystemShowcase />
                </Suspense>
              }
            />
          )}

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
  );

  return isLightweightPublic ? (
    routes
  ) : (
    <AntdShell>
      <CopilotWorkspace>{routes}</CopilotWorkspace>
    </AntdShell>
  );
}

function RoutedBoundaryShell() {
  const location = useLocation();
  return (
    <RouteErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<RouteSkeleton />}>
        <RouteShell />
      </Suspense>
    </RouteErrorBoundary>
  );
}

function AppShell() {
  return (
    <BrowserRouter>
      <SessionSyncHandler />
      <RoutedBoundaryShell />
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AppShell />
      </LanguageProvider>
    </ThemeProvider>
  );
}
