import React, { useEffect } from 'react';
import { Alert, Button, Input, Modal, Spin } from 'antd';
import { motion, MotionConfig } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useRegisterCopilotContext } from '../../features/copilot';
import { rememberCampaign } from '../../services/campaignContext';
import './CampaignDetailPage.css';
import { useCampaignDetail } from './hooks/useCampaignDetail';
import { useCampaignWorkspace } from '../../hooks/useCampaignWorkspace';
import CampaignWorkspaceBar from '../../components/layout/CampaignWorkspaceBar';
import { CampaignHeroBanner } from './components/detail/CampaignHeroBanner';
import { CampaignMetricCards } from './components/detail/CampaignMetricCards';
import { CampaignDetailNavTabs } from './components/detail/CampaignDetailNavTabs';
import { CampaignOverviewTab } from './components/detail/CampaignOverviewTab';
import { CampaignCreatorsTab } from './components/detail/CampaignCreatorsTab';
import { CampaignBudgetTab } from './components/detail/CampaignBudgetTab';
import { CampaignTimelineTab } from './components/detail/CampaignTimelineTab';
import { CampaignGuidelinesTab } from './components/detail/CampaignGuidelinesTab';
import { CampaignCancelModal } from './components/detail/CampaignCancelModal';
import { translateObjective, translateNiche } from './components/detail/campaignDetailUtils';

export default function CampaignDetailPage() {
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const location = useLocation();
  const workspace = useCampaignWorkspace();
  const {
    isCloseModalOpen, setIsCloseModalOpen, closureReason, setClosureReason, closing, closeCampaign,
    resolvedId,
    completionBlocked, openPendingCollaborations, openPendingDeals,
    rawCampaign,
    participatingCreators,
    currentStatus,
    activeTab,
    setActiveTab,
    isCancelModalOpen,
    activationNeedsDeliverables, editDeliverables,
    setIsCancelModalOpen,
    cancelReason,
    setCancelReason,
    campaignTitle,
    campaignBudgetFormatted,
    totalBudget,
    allocatedBudget,
    remainingBudget,
    progressPercent,
    confirmedCreatorCount,
    targetCreatorCount,
    shortlistCount,
    isOverTarget,
    isLoadingDetail,
    loadError, relatedErrors, reload, collaborationsError,
    handleActivate,
    handleComplete,
    handleConfirmCancel,
    handleNavigateToEdit,
    moreMenuItems,
    creatorColumns,
  } = useCampaignDetail();

  useEffect(() => {
    if (resolvedId) rememberCampaign(resolvedId);
  }, [resolvedId]);

  useRegisterCopilotContext(
    {
      domain: 'MARKETING_RECOMMENDATION',
      workflow: 'WF-01',
      pageKey: '/campaigns/detail',
      campaignId: resolvedId || undefined,
      label: isEn ? 'Campaign Detail & AI Readiness (WF-01)' : 'Chi tiết Chiến dịch & Sẵn sàng AI (WF-01)',
    },
    location.pathname + location.search,
  );

  return (
    <MotionConfig reducedMotion="user">
    <div className="campaign-detail-container" style={{ maxWidth: 1400, width: '100%', minWidth: 0, margin: '0 auto', padding: '0 0 24px' }}>
      <Modal open={isCloseModalOpen} title={isEn ? 'Close campaign?' : 'Đóng chiến dịch?'} okText={isEn ? 'Close campaign' : 'Đóng chiến dịch'} cancelText={isEn ? 'Back' : 'Quay lại'}
        onCancel={() => !closing && setIsCloseModalOpen(false)} onOk={() => void closeCampaign()}
        confirmLoading={closing} okButtonProps={{ danger: true, disabled: !closureReason.trim() }}>
        <p>{isEn ? 'Close only when no collaboration is completed and open invitations or collaborations are handled. Historical data is preserved.' : 'Chỉ đóng khi không có hợp tác hoàn tất và đã xử lý các lời mời, hợp tác còn mở. Dữ liệu cũ được giữ lại.'}</p>
        <Input.TextArea aria-label={isEn ? 'Reason for closing campaign' : 'Lý do đóng chiến dịch'} value={closureReason} onChange={event => setClosureReason(event.target.value)} maxLength={2000} placeholder={isEn ? 'Reason for closing campaign' : 'Lý do đóng chiến dịch'} />
        <Button type="link" onClick={openPendingCollaborations}>{isEn ? 'View collaborations' : 'Xem các hợp tác'}</Button><Button type="link" onClick={openPendingDeals}>{isEn ? 'Handle invitations' : 'Xử lý lời mời'}</Button>
      </Modal>
      {/* Workspace Workflow Bar for End-to-End navigation */}
      {!workspace.id && (
        <div style={{ marginBottom: 16 }}>
          <CampaignWorkspaceBar workspace={workspace} />
        </div>
      )}

      {relatedErrors.length > 0 && (
        <Alert
          type="warning"
          title={isEn ? 'Some budget, shortlist, or collaboration data could not be loaded.' : 'Không tải được một số dữ liệu ngân sách, danh sách đã chọn hoặc hợp tác.'}
          action={<Button onClick={reload}>{isEn ? 'Retry' : 'Thử lại'}</Button>}
        />
      )}
      {completionBlocked && <Alert showIcon type="warning" title={isEn ? 'Campaign is not ready to complete' : 'Chiến dịch chưa đủ điều kiện hoàn thành'} description={completionBlocked} action={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Button onClick={openPendingCollaborations}>{isEn ? 'View collaborations' : 'Xem các hợp tác'}</Button><Button onClick={openPendingDeals}>{isEn ? 'Handle open invitations' : 'Xử lý lời mời còn mở'}</Button></div>} />}
      {loadError ? <Alert type="error" title={isEn ? 'Unable to load campaign' : 'Không tải được chiến dịch'} description={loadError} action={<Button onClick={reload}>{isEn ? 'Retry' : 'Thử lại'}</Button>} /> : !resolvedId ? null : isLoadingDetail && !rawCampaign ? (
        <div style={{ padding: '60px 0', textAlign: 'center' }}>
          <Spin size="large" description={isEn ? 'Loading campaign data...' : 'Đang tải dữ liệu chiến dịch...'} />
        </div>
      ) : (
        <>
          {/* 1. Header Banner */}
          {activationNeedsDeliverables && <Alert
            type="warning"
            showIcon
            title={isEn ? 'Add deliverables before activating' : 'Cần bổ sung ấn phẩm bàn giao trước khi kích hoạt'}
            description={isEn ? 'Add platform, content type, and quantity, then save the campaign.' : 'Thêm nền tảng, loại nội dung và số lượng, sau đó lưu chiến dịch.'}
            action={rawCampaign?.status === 'DRAFT' ? <Button type="primary" onClick={editDeliverables}>{isEn ? 'Add deliverables' : 'Bổ sung ấn phẩm'}</Button> : undefined}
            style={{ marginBottom: 16 }}
          />}
          <CampaignHeroBanner
            campaignTitle={campaignTitle}
            rawCampaign={rawCampaign}
            currentStatus={currentStatus}
            resolvedId={resolvedId}
            handleActivate={handleActivate}
            handleComplete={handleComplete}
            moreMenuItems={moreMenuItems}
            setActiveTab={setActiveTab}
            translateObjective={translateObjective}
            translateNiche={translateNiche}
          />

          {/* 2. Metric KPI Cards */}
          <CampaignMetricCards
            campaignBudgetFormatted={campaignBudgetFormatted}
            allocatedBudget={allocatedBudget}
            progressPercent={progressPercent}
            rawCampaign={rawCampaign}
            participatingCreators={participatingCreators}
            confirmedCreatorCount={confirmedCreatorCount}
            targetCreatorCount={targetCreatorCount}
            shortlistCount={shortlistCount}
            isOverTarget={isOverTarget}
            setActiveTab={setActiveTab}
          />

          {/* 3. Navigation Tabs + Tab Content Area (Unified Card) */}
          <div className="cdetail-tabs-card">
            <CampaignDetailNavTabs
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              creatorsCount={participatingCreators.length}
            />

            <div className="cdetail-tab-content-wrap">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
            {activeTab === 'overview' && (
              <CampaignOverviewTab
                rawCampaign={rawCampaign}
                currentStatus={currentStatus}
                participatingCreators={participatingCreators}
                handleNavigateToEdit={handleNavigateToEdit}
                moreMenuItems={moreMenuItems}
                onViewRequirements={() => setActiveTab('guidelines')}
              />
            )}

            {activeTab === 'creators' && (collaborationsError ? <Alert type="error" title="Không tải được danh sách hợp tác" action={<Button onClick={reload}>Thử lại</Button>} /> : (
              <CampaignCreatorsTab
                participatingCreators={participatingCreators}
                creatorColumns={creatorColumns}
                resolvedId={resolvedId}
              />
            ))}

            {activeTab === 'budget' && (
              <CampaignBudgetTab
                campaignBudgetFormatted={campaignBudgetFormatted}
                plannedBudget={totalBudget}
                allocatedBudget={allocatedBudget}
                remainingBudget={remainingBudget}
                confirmedCreatorCount={confirmedCreatorCount}
                participatingCreators={participatingCreators}
                campaignTitle={campaignTitle}
                collaborationsError={collaborationsError}
                isCompleted={currentStatus === 'completed'}
              />
            )}

            {activeTab === 'timeline' && (
              <CampaignTimelineTab rawCampaign={rawCampaign} />
            )}

            {activeTab === 'guidelines' && (
              <CampaignGuidelinesTab rawCampaign={rawCampaign} />
            )}
            </motion.div>
            </div>
          </div>

          {/* 5. Cancel Campaign Confirmation Modal */}
          <CampaignCancelModal
            isOpen={isCancelModalOpen}
            campaignTitle={campaignTitle}
            cancelReason={cancelReason}
            setCancelReason={setCancelReason}
            onConfirmCancel={handleConfirmCancel}
            onClose={() => setIsCancelModalOpen(false)}
          />
        </>
      )}
    </div>
    </MotionConfig>
  );
}
