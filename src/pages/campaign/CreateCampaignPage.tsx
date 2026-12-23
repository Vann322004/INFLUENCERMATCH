import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { campaignEditor } from '../../services/campaignContext';
import { getAuthSessionId, subscribeAuthSession } from '../../services/authSession';
import { Row, Col, Alert, Tag, Input, InputNumber, Button, ConfigProvider, DatePicker, Select } from 'antd';
import { AlertCircle, CheckCircle2, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import dayjs from 'dayjs';
import {
  disableDateBeforeTodayOrStart,
  disablePastDate,
  FUTURE_DATE_PRESETS,
} from '../../components/common/FormDatePickers';
import CampaignDeliverablesEditor from './components/create/CampaignDeliverablesEditor';
import CampaignImagePicker from './components/create/CampaignImagePicker';
import '../../components/layout/CampaignWorkflow.css';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import CreateCampaignHeader from './components/create/CreateCampaignHeader';
import CreateCampaignStepper from './components/create/CreateCampaignStepper';
import CreateCampaignAiHero from './components/create/CreateCampaignAiHero';
import CreateCampaignStep1 from './components/create/CreateCampaignStep1';
import CreateCampaignStep2 from './components/create/CreateCampaignStep2';
import CreateCampaignStep3 from './components/create/CreateCampaignStep3';
import CreateCampaignBottomBar from './components/create/CreateCampaignBottomBar';
import CreateCampaignPreviewModal from './components/create/CreateCampaignPreviewModal';
import { getStatusBadge } from './components/create/createCampaignConstants';
import { useCreateCampaignForm } from './hooks/useCreateCampaignForm';

import './CreateCampaignPage.css';

export default function CreateCampaignPage() {
  const { id: paramId } = useParams<{ id?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const context = location.state?.campaignEditContext;
  const legacyId = paramId || searchParams.get('id') || searchParams.get('campaignId')
    || (!context ? location.state?.campaignId || location.state?.id : null);
  const resolvedCampaignId = legacyId || (context?.sessionId === session ? context.campaignId : null);
  const step = Math.max(1, Math.min(3, Number(searchParams.get('step')) || 1));
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  useEffect(() => {
    if (!legacyId) return;
    const target = campaignEditor(legacyId, step);
    navigate(target.path, { replace: true, state: target.state });
  }, [legacyId, step, navigate]);
  if (!resolvedCampaignId && location.pathname.includes('/edit')) return <Alert type="warning" title={isEn ? 'No campaign selected to edit' : 'Chưa chọn chiến dịch để chỉnh sửa'} description={isEn ? 'Open a campaign from the list to continue.' : 'Mở chiến dịch từ danh sách để tiếp tục.'} action={<Button onClick={() => navigate('/campaigns')}>{isEn ? 'Campaign list' : 'Danh sách chiến dịch'}</Button>} />;
  return <CampaignEditor key={session + ':' + (resolvedCampaignId || 'new')} resolvedCampaignId={resolvedCampaignId} />;
}

function CampaignEditor({ resolvedCampaignId }: { resolvedCampaignId: string | null }) {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const prefersReducedMotion = useReducedMotion();
  const isEditMode = Boolean(resolvedCampaignId);
  const [imageUploading, setImageUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<'preview' | 'confirm'>('preview');

  const form = useCreateCampaignForm({
    resolvedCampaignId,
    isEditMode,
  });

  return (
    <div className="ccreate-container">
      {/* 1. Header Section */}
      <CreateCampaignHeader
        isEditMode={isEditMode}
        resolvedCampaignId={resolvedCampaignId}
        campaignStatus={form.campaignStatus}
        campaignName={form.campaignName}
      />

      {/* 2. Top Interactive Wizard Steps Bar */}
      <CreateCampaignStepper
        currentStep={form.currentStep}
        onStepClick={(step) => {
          if (imageUploading) return;
          if (step > form.currentStep && form.campaignStatus === 'DRAFT') { void form.handleNextStep(); return; }
          form.setCurrentStep(step);
          if (resolvedCampaignId) {
            const target = campaignEditor(resolvedCampaignId, step);
            navigate(target.path, { replace: true, state: target.state });
          }
          form.scrollToTop();
        }}
      />

      {/* 3. Main Content: Dynamic Form Blocks */}
      {form.loadError && <Alert type="error" title={form.loadError} action={<Button onClick={() => window.location.reload()}>{isEn ? 'Reload' : 'Tải lại'}</Button>} />}
      <ConfigProvider componentDisabled={!!form.loadError || form.isLoadingCampaign || (isEditMode && form.campaignStatus !== 'DRAFT')}>
        <fieldset disabled={!!form.loadError || form.isLoadingCampaign || (isEditMode && form.campaignStatus !== 'DRAFT')} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <Row gutter={[20, 20]}>
            <Col xs={24}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {/* Edit Mode Alert Banner */}
                {isEditMode && (
                  <Alert
                    className="ccreate-edit-notice"
                    title={
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                        <div style={{ fontSize: 13, color: '#1E293B', lineHeight: 1.5 }}>
                          <strong>{isEn ? 'Campaign edit mode: ' : 'Chế độ chỉnh sửa chiến dịch: '}</strong>
                          <span>
                            {form.isProductLocked
                              ? (isEn ? 'This campaign is no longer a draft. You can only view details; brief and budget are locked.' : 'Chiến dịch đã rời bản nháp. Bạn chỉ có thể xem lại thông tin, không sửa brief hoặc ngân sách.')
                              : (isEn ? 'You can freely update strategy, audience, and budget for this campaign.' : 'Bạn có thể tự do cập nhật mọi thông tin chiến lược, đối tượng và ngân sách của chiến dịch.')}
                          </span>
                        </div>
                        <Tag
                          style={{
                            backgroundColor: getStatusBadge(form.campaignStatus, isEn).bg,
                            borderColor: getStatusBadge(form.campaignStatus, isEn).border,
                            color: getStatusBadge(form.campaignStatus, isEn).color,
                            fontWeight: 700,
                            borderRadius: 6,
                            margin: 0,
                          }}
                        >
                          {getStatusBadge(form.campaignStatus, isEn).label}
                        </Tag>
                      </div>
                    }
                    type={form.isProductLocked ? 'warning' : 'info'}
                    showIcon
                    style={{ borderRadius: 12, border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}
                  />
                )}

                {/* AI Assistant Hero Card */}
                {form.currentStep === 1 && (!isEditMode || form.campaignStatus === 'DRAFT') && <CreateCampaignAiHero
                  aiPrompt={form.aiPrompt}
                  setAiPrompt={form.setAiPrompt}
                  isAiLoading={form.isAiLoading}
                  onAiSuggest={form.handleAiSuggest}
                  isAiAutofilled={form.isAiAutofilled}
                  aiFilledFields={form.aiFilledFields}
                  canUndoAi={form.canUndoAi}
                  onUndoAi={form.handleUndoAi}
                />}
                {form.currentStep > 1 && form.isAiAutofilled && (
                  <div className="ccreate-ai-summary-bar" role="status">
                    <span>{isEn ? '✨ AI-suggested content is filled in. You can edit any field directly before saving.' : '✨ Có nội dung AI gợi ý. Bạn có thể chỉnh sửa trực tiếp từng ô trước khi lưu.'}</span>
                    {form.canUndoAi && (!isEditMode || form.campaignStatus === 'DRAFT') && (
                      <Button size="small" icon={<RotateCcw size={13} />} onClick={form.handleUndoAi}>
                        {isEn ? 'Undo AI' : 'Hoàn tác AI'}
                      </Button>
                    )}
                  </div>
                )}

                {/* Inline Step Readiness Indicator */}
                {(!isEditMode || form.campaignStatus === 'DRAFT') && (
                  <div
                    className={`ccreate-readiness-bar ${form.stepMissingItems.length === 0 ? 'is-ready' : 'is-missing'}`}
                    role="status"
                  >
                    {form.stepMissingItems.length === 0 ? (
                      <span className="ccreate-readiness-lead">
                        <CheckCircle2 size={15} />
                        <strong>{isEn ? `All required fields for Step ${form.currentStep} are ready.` : `Đã đủ thông tin bắt buộc cho Bước ${form.currentStep}.`}</strong>
                      </span>
                    ) : (
                      <div className="ccreate-readiness-missing">
                        <span className="ccreate-readiness-lead">
                          <AlertCircle size={15} />
                          <strong>{isEn ? 'Missing to continue:' : 'Còn thiếu để qua bước:'}</strong>
                        </span>
                        <div className="ccreate-readiness-pills">
                          {form.stepMissingItems.map((item) => (
                            <span key={item} className="ccreate-readiness-pill">{item}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={form.currentStep}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                    style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
                  >
                {/* Step 1: Thông tin & Mục tiêu */}
                {form.currentStep === 1 && (
                  <>
                    <CreateCampaignStep1
                      campaignName={form.campaignName}
                      setCampaignName={form.setCampaignName}
                      product={form.product}
                      setProduct={form.setProduct}
                      isProductLocked={form.isProductLocked}
                      interests={form.interests}
                      setInterests={form.setInterests}
                      selectedObjectives={form.selectedObjectives}
                      toggleObjective={form.toggleObjective}
                      isAiAutofilled={form.isAiAutofilled}
                    />
                    <CampaignImagePicker value={form.imageUrl} onChange={form.setImageUrl} onBusyChange={setImageUploading}
                      disabled={!!form.loadError || form.isLoadingCampaign || form.isSubmitting || form.isSavingDraft || (isEditMode && form.campaignStatus !== 'DRAFT')} />
                  </>
                )}

                {/* Step 2: Yêu cầu Creator & Chân dung khán giả */}
                {form.currentStep === 2 && (
                  <>
                    <CreateCampaignStep2
                      creatorMode={form.creatorMode}
                      setCreatorMode={form.setCreatorMode}
                      selectedPlatforms={form.selectedPlatforms}
                      togglePlatform={form.togglePlatform}
                      creatorQuantity={form.creatorQuantity}
                      setCreatorQuantity={form.setCreatorQuantity}
                      minFollowers={form.minFollowers}
                      handleMinFollowersChange={form.handleMinFollowersChange}
                      locationState={form.formLocation}
                      setLocationState={form.setFormLocation}
                      provinceOptions={form.provinceOptions}
                      loadingProvinces={form.loadingProvinces}
                      selectedAges={form.selectedAges}
                      toggleAge={form.toggleAge}
                      selectedGender={form.selectedGender}
                      setSelectedGender={form.setSelectedGender}
                      creatorBrief={form.creatorBrief}
                      setCreatorBrief={form.setCreatorBrief}
                      isAiAutofilled={form.isAiAutofilled}
                    />
                    <section className="ccreate-card ccreate-audience-description">
                      <label htmlFor="campaign-audience-description">{isEn ? 'Target audience description (optional)' : 'Mô tả khán giả mong muốn (tùy chọn)'}</label>
                      <Input.TextArea id="campaign-audience-description" rows={3} value={form.audienceDescription}
                        onChange={event => form.setAudienceDescription(event.target.value)}
                        placeholder={isEn ? 'One group per line, e.g. University students interested in affordable skincare' : 'Mỗi nhóm một dòng, ví dụ: Sinh viên quan tâm mỹ phẩm bình dân'} />
                    </section>
                    <CampaignDeliverablesEditor value={form.deliverables} onChange={form.setDeliverables} platforms={form.selectedPlatforms} />
                  </>
                )}

                {/* Step 3: Ngân sách & Thời gian thực thi */}
                {form.currentStep === 3 && (
                  <>
                    <CreateCampaignStep3
                      budgetTotal={form.budgetTotal}
                      setBudgetTotal={form.setBudgetTotal}
                      isAiAutofilled={form.isAiAutofilled}
                    >
                      <div className="workflow-fields" style={{ marginTop: 20 }}>
                        {(() => {
                          const todayStr = dayjs().format('YYYY-MM-DD');
                          const startStr = form.savedStartDate || todayStr;
                          const startVal = dayjs(startStr, 'YYYY-MM-DD');
                          const endVal = form.savedEndDate && dayjs(form.savedEndDate, 'YYYY-MM-DD').isValid()
                            ? dayjs(form.savedEndDate, 'YYYY-MM-DD')
                            : null;
                          const baseForEnd = startVal.isValid() && startVal.isAfter(dayjs(), 'day') ? startVal : dayjs().startOf('day');
                          return (
                            <>
                              <label>
                                {isEn ? 'Start Date' : 'Ngày bắt đầu'}
                                <DatePicker
                                  style={{ width: '100%' }}
                                  format="DD/MM/YYYY"
                                  allowClear={false}
                                  placeholder={isEn ? 'Select start date' : 'Chọn ngày bắt đầu'}
                                  value={startVal.isValid() ? startVal : dayjs()}
                                  disabledDate={disablePastDate}
                                  presets={FUTURE_DATE_PRESETS}
                                  onChange={date => form.setSavedStartDate(date ? date.format('YYYY-MM-DD') : todayStr)}
                                />
                              </label>
                              <label>
                                {isEn ? 'End Date' : 'Ngày kết thúc'}
                                <DatePicker
                                  style={{ width: '100%' }}
                                  format="DD/MM/YYYY"
                                  allowClear
                                  placeholder={isEn ? 'Select end date (optional)' : 'Chọn ngày kết thúc (tùy chọn)'}
                                  value={endVal}
                                  disabledDate={disableDateBeforeTodayOrStart(startStr)}
                                  presets={[
                                    { label: isEn ? 'In 2 weeks' : 'Sau 2 tuần', value: () => baseForEnd.add(14, 'day') },
                                    { label: isEn ? 'In 4 weeks' : 'Sau 4 tuần', value: () => baseForEnd.add(28, 'day') },
                                    { label: isEn ? 'In 8 weeks' : 'Sau 8 tuần', value: () => baseForEnd.add(56, 'day') },
                                  ]}
                                  onChange={date => {
                                    if (!date) {
                                      form.setSavedEndDate('');
                                      return;
                                    }
                                    const nextEnd = date.format('YYYY-MM-DD');
                                    if (nextEnd < startStr) {
                                      form.setSavedEndDate('');
                                      return;
                                    }
                                    form.setSavedEndDate(nextEnd);
                                  }}
                                />
                              </label>
                            </>
                          );
                        })()}
                        <label>{isEn ? 'Quick duration (optional)' : 'Chọn nhanh thời lượng (tùy chọn)'}<Select allowClear value={form.campaignDuration || undefined} placeholder={isEn ? 'Select duration' : 'Chọn thời lượng'} onChange={val => form.setCampaignDuration(val ?? '')} options={[{ value: '2_weeks', label: isEn ? '2 weeks (14 days)' : '2 tuần (14 ngày)' }, { value: '4_weeks', label: isEn ? '4 weeks (28 days)' : '4 tuần (28 ngày)' }, { value: '8_weeks', label: isEn ? '8 weeks (56 days)' : '8 tuần (56 ngày)' }]} /></label>
                      </div>
                      <div className="workflow-fields" style={{ marginTop: 20 }}>
                        <label>{isEn ? 'Estimated fee / creator — from' : 'Phí dự kiến / nhà sáng tạo — từ'}<InputNumber<number> min={0} precision={0} step={500000} controls={false}
                          value={form.creatorFeeMin} placeholder={isEn ? 'Optional' : 'Không bắt buộc'} suffix="₫"
                          formatter={value => value == null ? '' : `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                          parser={value => Number((value ?? '').replace(/\./g, ''))}
                          onChange={value => form.setCreatorFeeMin(value != null && value >= 0 && Number.isSafeInteger(value) ? value : undefined)} /></label>
                        <label>{isEn ? 'To' : 'Đến'}<InputNumber<number> min={0} precision={0} step={500000} controls={false}
                          value={form.creatorFeeMax} placeholder={isEn ? 'Optional' : 'Không bắt buộc'} suffix="₫"
                          formatter={value => value == null ? '' : `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                          parser={value => Number((value ?? '').replace(/\./g, ''))}
                          onChange={value => form.setCreatorFeeMax(value != null && value >= 0 && Number.isSafeInteger(value) ? value : undefined)} /></label>
                      </div>
                      <p className="ad-note">{isEn ? 'Estimated fee range per creator (optional). Final fee is confirmed during negotiation.' : 'Khoảng phí cho một nhà sáng tạo, có thể để trống. Phí chính thức được chốt khi thỏa thuận.'}</p>
                    </CreateCampaignStep3>
                  </>
                )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </Col>
          </Row>
        </fieldset>
      </ConfigProvider>

      {/* 4. Sticky Bottom Actions Bar */}
      {(!form.loadError && !form.isLoadingCampaign && (!isEditMode || form.campaignStatus === 'DRAFT')) ? <CreateCampaignBottomBar
        isEditMode={isEditMode}
        resolvedCampaignId={resolvedCampaignId}
        currentStep={form.currentStep}
        handlePrevStep={form.handlePrevStep}
        handleNextStep={() => {
          if (form.currentStep === 3) {
            setPreviewMode('confirm');
            setPreviewOpen(true);
            return;
          }
          void form.handleNextStep();
        }}
        handleUpdateCampaign={form.handleUpdateCampaign}
        handleSaveDraft={form.handleSaveDraft}
        onPreview={() => {
          setPreviewMode('preview');
          setPreviewOpen(true);
        }}
        isSubmitting={form.isSubmitting || imageUploading}
        isSavingDraft={form.isSavingDraft}
      /> : <Button onClick={() => window.history.back()}>{isEn ? 'Back' : 'Quay lại'}</Button>}

      <CreateCampaignPreviewModal
        open={previewOpen}
        mode={previewMode}
        onClose={() => setPreviewOpen(false)}
        onConfirm={async () => {
          setPreviewOpen(false);
          await form.handleNextStep();
        }}
        isSubmitting={form.isSubmitting || imageUploading}
        imageUrl={form.imageUrl}
        campaignName={form.campaignName}
        product={form.product}
        budgetTotal={form.budgetTotal}
        startDate={form.savedStartDate || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`}
        endDate={form.savedEndDate}
        selectedPlatforms={form.selectedPlatforms}
        creatorQuantity={form.creatorQuantity}
        creatorTier={form.creatorTier}
        selectedAges={form.selectedAges}
        selectedGender={form.selectedGender}
        locationState={form.formLocation}
        brief={form.creatorBrief}
        deliverables={form.deliverables}
      />
    </div>
  );
}
