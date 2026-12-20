import React, { useState, useEffect, useRef } from 'react';
import {
  App,
  Typography,
  Card,
  Row,
  Col,
  Tabs,
  Form,
  Input,
  Select,
  Button,
  Tag,
  Space,
  Spin,
  Checkbox,
  Alert,
  Tooltip,
  Steps,
} from 'antd';
import { Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ShopOutlined,
  CheckCircleFilled,
  GlobalOutlined,
  EnvironmentOutlined,
  SaveOutlined,
  AimOutlined,
  AppstoreOutlined,
  PlusOutlined,
  ShareAltOutlined,
} from '@ant-design/icons';
import { brandService } from '../../services/api/brandService';
import { authService } from '../../services/api/authService';
import { deferBrandOnboarding, hasDeferredBrandOnboarding } from '../../services/brandOnboarding';
import type { BrandRequest, BrandResponse } from '../../types/api/brand.types';
import apiClient, { getErrorMessage } from '../../services/apiClient';
import GoogleLinkModal from './GoogleLinkModal';
import ContractProfileFields, { brandFields } from '../collaboration/ContractProfileFields';
import ContractProfileEditor from '../collaboration/ContractProfileEditor';
import './BrandProfilePage.css';
import ImageUploadButton from '../../components/common/ImageUploadButton';
import CreatorAvatar from '../creator/components/discovery/CreatorAvatar';
import CampaignImage from '../../components/common/CampaignImage';

const { Title, Paragraph } = Typography;
const { TextArea } = Input;

const BRAND_PLATFORM_OPTIONS = [
  { value: 'TIKTOK', label: 'TikTok (Video ngắn / Livestream)' },
  { value: 'INSTAGRAM', label: 'Instagram (Reels / Story / Post)' },
  { value: 'FACEBOOK', label: 'Facebook (Reels / Story / Post / Livestream)' },
];

interface BrandProfileState {
  brandName: string;
  description: string;
  logo: string;
  coverImage: string;
  website: string;
  location: string;
  industry: string;
  subCategories: string[];
  targetLocations: string[];
  targetAgeRange: string[];
  brandTone: string;
  preferredPlatforms: string[];
  phoneNumber: string;
}

const EMPTY_BRAND_PROFILE: BrandProfileState = {
  brandName: '',
  description: '',
  logo: '',
  coverImage: '',
  website: '',
  location: '',
  industry: '',
  subCategories: [],
  targetLocations: [],
  targetAgeRange: [],
  brandTone: '',
  preferredPlatforms: [],
  phoneNumber: '',
};

const requiredFields = [
  ['businessName', 'general', 'Nhập tên thương hiệu.'],
  ['phoneNumber', 'general', 'Nhập số điện thoại.'],
  ['brandTone', 'general', 'Chọn giọng điệu thương hiệu.'],
  ['industry', 'products', 'Chọn ngành hàng.'],
  ['productCategories', 'products', 'Thêm ít nhất một nhóm sản phẩm.'],
  ['targetAudiences', 'target', 'Chọn ít nhất một nhóm khách hàng.'],
  ['preferredPlatforms', 'target', 'Chọn ít nhất một nền tảng.'],
] as const;

function toForm(brand: BrandResponse | null): BrandProfileState {
  return {
    ...EMPTY_BRAND_PROFILE,
    logo: brand?.logoUrl ?? '',
    coverImage: brand?.coverImageUrl ?? '',
    brandName: brand?.businessName ?? '',
    description: brand?.description ?? '',
    industry: brand?.industry ?? '',
    subCategories: brand?.productCategories ?? [],
    website: brand?.website ?? '',
    location: brand?.location ?? '',
    targetLocations: brand?.targetMarkets ?? [],
    targetAgeRange: brand?.targetAudiences ?? [],
    brandTone: brand?.brandTone ?? '',
    preferredPlatforms: (brand?.preferredPlatforms ?? []).filter((platform) =>
      BRAND_PLATFORM_OPTIONS.some((option) => option.value === platform)),
    phoneNumber: brand?.phoneNumber ?? '',
  };
}

function hasCompleteBrandContractProfile(data: Record<string, string> | null | undefined): boolean {
  if (!data) return false;
  return Object.keys(brandFields).every((key) => typeof data[key] === 'string' && data[key].trim().length > 0);
}

export function BrandOnboardingPage() {
  const user = authService.getCurrentUser();
  if (!authService.isAuthenticated() || !user?.id) return <Navigate to="/login" replace />;
  if (authService.isCreator()) return <Navigate to="/creator/dashboard" replace />;
  if (authService.hasManagementAccess()) return <Navigate to="/admin/dashboard" replace />;
  if (user.role !== 'BRAND' || hasDeferredBrandOnboarding(user.id)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <BrandProfilePage key={user.id} onboardingUserId={user.id} />;
}

export default function BrandProfilePage({ onboardingUserId }: { onboardingUserId?: string }) {
  const isOnboarding = !!onboardingUserId;
  const { t } = useTranslation(['brand']);
  const { modal, message } = App.useApp();
  const [profile, setProfile] = useState<BrandProfileState>(EMPTY_BRAND_PROFILE);
  const [brand, setBrand] = useState<BrandResponse | null>(null);
  const [etag, setEtag] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [imageUploading, setImageUploading] = useState(false);
  const [action, setAction] = useState<'save' | 'complete' | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState('general');
  const [inputSubCat, setInputSubCat] = useState('');
  const [isAddingSubCat, setIsAddingSubCat] = useState(false);
  const [linkGoogleOpen, setLinkGoogleOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<0 | 1>(0);
  const initialLoadCheckedRef = useRef(false);
  const [contractForm] = Form.useForm<Record<string, string>>();
  const [contractSaved, setContractSaved] = useState(false);
  const [contractSaving, setContractSaving] = useState(false);
  const [contractError, setContractError] = useState('');
  const navigate = useNavigate();
  const pending = brand?.onboardingStatus !== 'COMPLETED';
  const permissions = authService.getCurrentUser()?.permissions ?? [];
  const canEdit = permissions.includes(brand ? 'UPDATE_BRAND_PROFILE' : 'CREATE_BRAND_PROFILE');
  const canComplete = canEdit && permissions.includes('UPDATE_BRAND_PROFILE');
  const busy = loading || imageUploading || action !== null;
  const writeDisabled = busy || !!loadError || conflict || !canEdit || (!!brand && !etag);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setLoadError('');
    const currentUser = authService.getCurrentUser();
    Promise.all([
      brandService.getMyBrandForEdit(),
      currentUser?.role === 'BRAND'
        ? apiClient.get<{ data?: Record<string, string> }>('/me/contract-profile').catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([editable, contractResponse]) => {
        if (!mounted) return;
        const loaded = editable?.brand ?? null;
        if (isOnboarding && !initialLoadCheckedRef.current && loaded?.onboardingStatus === 'COMPLETED') {
          initialLoadCheckedRef.current = true;
          navigate('/dashboard', { replace: true });
          return;
        }
        initialLoadCheckedRef.current = true;
        setBrand(loaded);
        setProfile(toForm(loaded));
        setEtag(editable?.etag ?? null);
        setFieldErrors({});
        setConflict(false);

        const rawContract = contractResponse?.data?.data ?? {};
        const completeContract = hasCompleteBrandContractProfile(rawContract);
        setContractSaved(completeContract);
        contractForm.setFieldsValue(
          completeContract
            ? rawContract
            : {
                client_name: loaded?.businessName?.trim() || undefined,
                client_rep: currentUser?.fullName?.trim() || undefined,
                ...rawContract,
              },
        );
      })
      .catch((err) => {
        if (mounted) setLoadError(getErrorMessage(err, 'Không tải được hồ sơ. Vui lòng thử lại.'));
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [contractForm, isOnboarding, loadAttempt, navigate]);

  function showFieldErrors(errors: Record<string, string>) {
    setFieldErrors(errors);
    const first = requiredFields.find(([name]) => errors[name]);
    if (first) setActiveTab(first[1]);
  }

  const feedback = (field: string) => ({
    validateStatus: fieldErrors[field] ? 'error' as const : undefined,
    help: fieldErrors[field],
  });

  const handleSaveProfile = async (complete: boolean) => {
    if (writeDisabled || (complete && !canComplete)) return;
    const payload: BrandRequest = {
      businessName: profile.brandName.trim(),
      industry: profile.industry,
      productCategories: profile.subCategories,
      website: profile.website.trim(),
      location: profile.location.trim(),
      targetMarkets: profile.targetLocations,
      targetAudiences: profile.targetAgeRange,
      brandTone: profile.brandTone,
      description: profile.description.trim(),
      preferredPlatforms: profile.preferredPlatforms,
      phoneNumber: profile.phoneNumber.trim() || null,
    };
    const errors: Record<string, string> = {};
    for (const [field, , hint] of requiredFields) {
      if (field !== 'businessName' && !complete && pending) continue;
      const value = payload[field];
      if (Array.isArray(value) ? value.length === 0 : !value?.trim()) errors[field] = hint;
    }
    if (payload.phoneNumber && !/^(?:0[0-9]{9,10}|\+[1-9][0-9]{7,14})$/.test(payload.phoneNumber.replace(/[\s().-]/g, ''))) {
      errors.phoneNumber = 'Nhập số điện thoại Việt Nam hoặc số quốc tế bắt đầu bằng +.';
    }
    if (profile.preferredPlatforms.length > BRAND_PLATFORM_OPTIONS.length) errors.preferredPlatforms = 'Chọn tối đa ba nền tảng.';
    showFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setAction(complete ? 'complete' : 'save');
    let savedProfile = false;
    try {
      const saved = await brandService.saveMyBrand(payload, etag);
      savedProfile = true;
      setBrand(saved.brand);
      setProfile(toForm(saved.brand));
      setEtag(saved.etag);
      if (!complete) {
        message.success('Đã lưu hồ sơ thương hiệu.');
        return;
      }
      const etagForComplete = saved.etag || (saved.brand?.id ? brandService.formatBrandRevisionTag(saved.brand.id, saved.brand.profileRevision) : '');
      const completed = await brandService.completeOnboarding(etagForComplete || saved.brand);
      setBrand(completed.brand);
      setEtag(completed.etag);
      if (completed.brand.onboardingStatus !== 'COMPLETED') throw new Error('Hệ thống chưa xác nhận hoàn tất hồ sơ.');
      message.success('Đã hoàn tất hồ sơ thương hiệu.');
      if (isOnboarding) {
        if (!contractSaved) {
          const currentBrandName = completed.brand.businessName?.trim();
          const currentRepName = authService.getCurrentUser()?.fullName?.trim();
          contractForm.setFieldsValue({
            ...(currentBrandName ? { client_name: currentBrandName } : {}),
            ...(currentRepName ? { client_rep: currentRepName } : {}),
          });
        }
        setOnboardingStep(1);
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      const result = (err as { response?: { status?: number; data?: { fieldErrors?: Record<string, string[]> } } }).response;
      if (result?.status === 409) setConflict(true);
      if (result?.data?.fieldErrors) {
        showFieldErrors(Object.fromEntries(Object.entries(result.data.fieldErrors).map(([field, reasons]) => [
          field, requiredFields.find(([name]) => name === field)?.[2] ?? reasons.join(' '),
        ])));
      }
      const detail = getErrorMessage(err, err instanceof Error ? err.message : 'Vui lòng thử lại.');
      message.error(savedProfile ? 'Đã lưu hồ sơ. ' + detail : detail);
    } finally {
      setAction(null);
    }
  };

  async function uploadBrandImage(kind: 'logo' | 'cover', file: File, signal: AbortSignal) {
    if (!brand || !etag || writeDisabled) return;
    try {
      const saved = await brandService.uploadImage(kind, file, etag, signal);
      if (signal.aborted) return;
      setBrand(saved.brand);
      setEtag(saved.etag);
      setProfile(previous => ({ ...previous, logo: saved.brand.logoUrl ?? '', coverImage: saved.brand.coverImageUrl ?? '' }));
    } catch (error) {
      if ((error as { response?: { status?: number } }).response?.status === 409) setConflict(true);
      throw error;
    }
  }

  function handleDefer() {
    if (!onboardingUserId || action) return;
    const leave = () => {
      deferBrandOnboarding(onboardingUserId);
      navigate('/dashboard', { replace: true });
    };
    if (JSON.stringify(profile) === JSON.stringify(toForm(brand)) && !inputSubCat.trim()) {
      leave();
      return;
    }
    modal.confirm({
      title: 'Để sau và bỏ thay đổi đang nhập?',
      content: 'Khi quay lại Hồ sơ thương hiệu, bạn sẽ tiếp tục từ bản đã lưu.',
      okText: 'Để sau',
      cancelText: 'Tiếp tục nhập',
      onOk: leave,
    });
  }

  const handleAddSubCategory = () => {
    if (inputSubCat.trim() && !profile.subCategories.includes(inputSubCat.trim())) {
      setProfile((prev) => ({
        ...prev,
        subCategories: [...prev.subCategories, inputSubCat.trim()],
      }));
      setInputSubCat('');
      setIsAddingSubCat(false);
    }
  };

  const handleRemoveSubCat = (tag: string) => {
    setProfile((prev) => ({
      ...prev,
      subCategories: prev.subCategories.filter((t) => t !== tag),
    }));
  };

  async function handleSaveContractProfile(values: Record<string, string>) {
    if (contractSaving) return;
    setContractSaving(true);
    setContractError('');
    try {
      const clean = Object.fromEntries(
        Object.keys(brandFields).map((key) => [key, (values[key] ?? '').trim()]),
      );
      await apiClient.put('/me/contract-profile', clean);
      setContractSaved(true);
      message.success(t('brand:onboarding.contractSavedToast'));
      navigate('/dashboard', { replace: true });
    } catch (cause) {
      setContractError(getErrorMessage(cause, 'Không lưu được thông tin hợp đồng. Vui lòng kiểm tra lại.'));
    } finally {
      setContractSaving(false);
    }
  }

  function handleSkipContractStep() {
    if (contractSaving) return;
    navigate('/dashboard', { replace: true });
  }

  return (
    <div className={isOnboarding ? 'brand-profile-container brand-onboarding' : 'brand-profile-container'}>
      {linkGoogleOpen && <GoogleLinkModal onClose={() => setLinkGoogleOpen(false)} />}
      {/* 1. Header Section */}
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <Title level={2} style={{ margin: 0, fontWeight: 800, color: '#0F172A', letterSpacing: -0.5 }}>
              {isOnboarding ? t('brand:onboarding.title') : 'Hồ sơ thương hiệu'}
            </Title>
            <Paragraph style={{ color: '#64748B', fontSize: 13, margin: '4px 0 0 0' }}>
              {isOnboarding
                ? t('brand:onboarding.subtitle')
                : 'Quản lý thông tin thương hiệu, ngành hàng và khách hàng mục tiêu.'}
            </Paragraph>
          </div>

          <Space wrap className="brand-profile-actions">
            {!isOnboarding && authService.getCurrentUser()?.role === 'BRAND' &&
              <Button onClick={() => setLinkGoogleOpen(true)}>Liên kết Google</Button>}
            {isOnboarding && onboardingStep === 0 && (
              <>
                <Button onClick={handleDefer} disabled={action !== null}>{t('brand:onboarding.defer')}</Button>
                <Button onClick={() => handleSaveProfile(false)} loading={action === 'save'} disabled={writeDisabled}>
                  {t('brand:onboarding.saveDraft')}
                </Button>
                {canComplete && (
                  <Button type="primary" onClick={() => handleSaveProfile(true)}
                    loading={action === 'complete'} disabled={writeDisabled}>
                    {t('brand:onboarding.saveAndContinue')}
                  </Button>
                )}
              </>
            )}
            {isOnboarding && onboardingStep === 1 && (
              <>
                <Button onClick={() => setOnboardingStep(0)} disabled={contractSaving}>{t('brand:onboarding.back')}</Button>
                <Button onClick={handleSkipContractStep} disabled={contractSaving}>{t('brand:onboarding.skipForNow')}</Button>
                <Button type="primary" onClick={() => contractForm.submit()} loading={contractSaving}>
                  {t('brand:onboarding.saveAndFinish')}
                </Button>
              </>
            )}
          </Space>
        </div>
        {isOnboarding && (
          <div style={{ marginTop: 16 }}>
            <Steps
              current={onboardingStep}
              items={[
                { title: t('brand:onboarding.step1Title'), description: t('brand:onboarding.step1Desc') },
                { title: t('brand:onboarding.step2Title'), description: t('brand:onboarding.step2Desc') },
              ]}
            />
          </div>
        )}
      </div>

      {loadError && <Alert type="error" showIcon title="Không tải được hồ sơ" description={loadError}
        action={<Button onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Thử lại</Button>} />}
      {conflict && <Alert type="warning" showIcon title="Hồ sơ đã thay đổi"
        description="Nội dung đang nhập vẫn ở trên màn hình. Hãy sao chép thay đổi cần giữ, rồi tải lại trang để đối chiếu với bản mới." />}
      {!isOnboarding && !loading && !loadError && (
        <Alert type={pending ? 'info' : 'success'} showIcon
          title={pending ? 'Hồ sơ chưa hoàn tất' : 'Hồ sơ đã hoàn tất'}
          description={pending ? 'Bạn có thể lưu dở và hoàn tất hồ sơ sau khi điền đủ thông tin bắt buộc.' : undefined} />
      )}
      <Spin spinning={loading} description="Đang đồng bộ dữ liệu hồ sơ thương hiệu...">
        <div style={{ marginTop: 8 }}>
          {!isOnboarding && <>
            {/* 2. Cover Banner & Header Card */}
            <div className="brand-cover-wrapper">
              <>
                <CampaignImage src={profile.coverImage} alt="" aria-hidden="true" className="brand-cover-backdrop" />
                <CampaignImage src={profile.coverImage} alt="Ảnh bìa thương hiệu" className="brand-cover-img" />
              </>
              <div style={{ position: 'absolute', top: 14, right: 14 }}>
                <Tooltip title={!brand ? 'Lưu tên thương hiệu trước để tải ảnh' : undefined}>
                  <span>
                    <ImageUploadButton label="Đổi ảnh bìa" disabled={writeDisabled || !brand}
                      upload={(file, signal) => uploadBrandImage('cover', file, signal)} onBusyChange={setImageUploading} />
                  </span>
                </Tooltip>
              </div>
            </div>

            <div className="brand-header-card">
              <Row gutter={[20, 16]} align="middle">
                <Col xs={24} sm="auto">
                  <div style={{ position: 'relative', width: 84, height: 84 }}>
                    <CreatorAvatar src={profile.logo} name={profile.brandName || 'Thương hiệu'} size={84} />
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <Tooltip title={!brand ? 'Lưu tên thương hiệu trước để tải ảnh' : undefined}>
                      <span>
                        <ImageUploadButton label="Đổi logo" disabled={writeDisabled || !brand}
                          upload={(file, signal) => uploadBrandImage('logo', file, signal)} onBusyChange={setImageUploading} />
                      </span>
                    </Tooltip>
                  </div>
                </Col>

                <Col xs={24} sm={16} md={18}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontWeight: 800, fontSize: 22, color: '#0F172A' }}>
                      {profile.brandName || 'Tên thương hiệu chưa đặt'}
                    </h2>
                    <Tag
                      color="success"
                      icon={<CheckCircleFilled />}
                      style={{ borderRadius: 999, fontWeight: 700 }}
                    >
                      Thương hiệu SME
                    </Tag>
                    <Tag color="blue" style={{ borderRadius: 999, fontWeight: 600 }}>
                      {profile.industry}
                    </Tag>
                  </div>

                  <div style={{ color: '#64748B', fontSize: 13, marginTop: 4 }}>
                    {profile.description || 'Chưa có mô tả ngắn về thương hiệu'}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: 16,
                      marginTop: 8,
                      flexWrap: 'wrap',
                      fontSize: 12,
                      color: '#475569',
                    }}
                  >
                    {profile.website && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <GlobalOutlined style={{ color: '#7C3AED' }} /> {profile.website}
                      </span>
                    )}
                    {profile.location && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <EnvironmentOutlined style={{ color: '#10B981' }} /> {profile.location}
                      </span>
                    )}
                    {profile.preferredPlatforms.length > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <ShareAltOutlined style={{ color: '#7C3AED' }} /> Nền tảng: {profile.preferredPlatforms.join(', ')}
                      </span>
                    )}
                  </div>
                </Col>
              </Row>
            </div>
          </>}

          {/* 3. Form Content in Tabs (2-Column Format aligned with /data-manager/jobs) */}
          {isOnboarding && onboardingStep === 1 ? (
            <Card className="brand-form-card" styles={{ body: { padding: 28 } }}>
              <Space orientation="vertical" size={16} style={{ width: '100%' }}>
                <Alert
                  type="info"
                  showIcon
                  title={t('brand:onboarding.step2BannerTitle')}
                  description={t('brand:onboarding.step2BannerDesc')}
                />
                <Alert
                  type={contractSaved ? 'success' : 'warning'}
                  showIcon
                  title={contractSaved ? t('brand:onboarding.confirmedNotice') : t('brand:onboarding.prefillNotice')}
                />
                {contractError && <Alert type="error" showIcon title={contractError} />}
                <Form
                  form={contractForm}
                  layout="vertical"
                  onFinish={handleSaveContractProfile}
                  disabled={contractSaving}
                >
                  <Row gutter={[20, 4]}>
                    <Col xs={24} md={24}>
                      <ContractProfileFields brand />
                    </Col>
                  </Row>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                    <Button onClick={() => setOnboardingStep(0)} disabled={contractSaving}>
                      {t('brand:onboarding.back')}
                    </Button>
                    <Button onClick={handleSkipContractStep} disabled={contractSaving}>
                      {t('brand:onboarding.skipForNow')}
                    </Button>
                    <Button type="primary" htmlType="submit" loading={contractSaving}>
                      {t('brand:onboarding.saveAndFinish')}
                    </Button>
                  </div>
                </Form>
              </Space>
            </Card>
          ) : (
          <Card className="brand-form-card" styles={{ body: { padding: 0 } }}>
            <div className="brand-setup-shell">
              <div className="brand-setup-main">
                <Tabs
                  activeKey={activeTab}
                  onChange={(key) => setActiveTab(key)}
                  animated={false}
                  size="middle"
              items={[
                {
                  key: 'general',
                  label: (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                      <ShopOutlined /> Thông tin thương hiệu
                    </span>
                  ),
                  children: (
                    <div style={{ marginTop: 16 }}>
                      <Form layout="vertical" disabled={busy || !!loadError || !canEdit}>
                        {isOnboarding && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
                            <CreatorAvatar src={profile.logo} name={profile.brandName || 'Brand'} size={56} />
                            <div>
                              <div style={{ fontWeight: 600, marginBottom: 6 }}>Logo thương hiệu (tùy chọn)</div>
                              <ImageUploadButton
                                label={profile.logo ? 'Đổi logo' : 'Tải logo'}
                                disabled={writeDisabled || !brand}
                                upload={(file, signal) => uploadBrandImage('logo', file, signal)}
                                onBusyChange={setImageUploading}
                              />
                            </div>
                          </div>
                        )}
                        <Row gutter={[20, 16]}>
                          <Col xs={24} md={12}>
                            <Form.Item
                              label={<strong>Tên thương hiệu hiển thị</strong>}
                          {...feedback('businessName')}
                              required
                              tooltip="Tên cửa hàng / nhãn hàng của bạn sẽ xuất hiện trên chiến dịch và khi gửi lời mời tới nhà sáng tạo"
                            >
                              <Input
                                value={profile.brandName}
                                onChange={(e) => setProfile({ ...profile, brandName: e.target.value })}
                                size="large"
                                placeholder="Nhập tên thương hiệu hoặc tên shop..."
                              />
                            </Form.Item>
                          </Col>

                          <Col xs={24} md={12}>
                            <Form.Item
                              label={<strong>Website hoặc Gian hàng online</strong>}
                          {...feedback('website')}
                              tooltip="Đường link website, TikTok Shop, Shopee hoặc Fanpage chính thức của bạn"
                            >
                              <Input
                                prefix={<GlobalOutlined style={{ color: '#94A3B8' }} />}
                                value={profile.website}
                                onChange={(e) => setProfile({ ...profile, website: e.target.value })}
                                size="large"
                                placeholder="https://..."
                              />
                            </Form.Item>
                          </Col>
                        </Row>

                        <Row gutter={[20, 16]}>
                          <Col xs={24} md={12}>
                            <Form.Item
                              label={<strong>Địa chỉ / Khu vực hoạt động chính</strong>}
                              tooltip="Thành phố hoặc địa chỉ cửa hàng/kho của bạn"
                            >
                              <Input
                                prefix={<EnvironmentOutlined style={{ color: '#94A3B8' }} />}
                                value={profile.location}
                                onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                                size="large"
                                placeholder="Ví dụ: TP. Hồ Chí Minh, Hà Nội, Đà Nẵng..."
                              />
                            </Form.Item>
                          </Col>

                          <Col xs={24} md={12}>
                            <Form.Item
                              label={<strong>Giọng điệu thương hiệu</strong>}
                          {...feedback('brandTone')}
                              tooltip="Phong cách giao tiếp và truyền thông mong muốn khi nhà sáng tạo thực hiện nội dung"
                            >
                              <Select
                                value={profile.brandTone}
                                onChange={(val) => setProfile({ ...profile, brandTone: val })}
                                size="large"
                                options={[
                                  { value: 'Thân thiện', label: 'Thân thiện, gần gũi' },
                                  { value: 'Trẻ trung', label: 'Trẻ trung, năng động' },
                                  { value: 'Chuyên nghiệp', label: 'Chuyên nghiệp, đáng tin cậy' },
                                  { value: 'Hài hước', label: 'Hài hước, bắt trend' },
                                  { value: 'Sang trọng', label: 'Sang trọng, tinh tế' },
                                  { value: 'Chân thật', label: 'Chân thật, mộc mạc' },
                                ]}
                              />
                            </Form.Item>
                          </Col>
                        </Row>

                        <Row gutter={[20, 16]}>
                          <Col xs={24} md={12}>
                            <Form.Item label={<strong>Số điện thoại</strong>} required {...feedback('phoneNumber')}>
                              <Input type="tel" autoComplete="tel" size="large" maxLength={30} value={profile.phoneNumber}
                                onChange={(e) => setProfile({ ...profile, phoneNumber: e.target.value })} />
                            </Form.Item>
                          </Col>
                        </Row>
                        <Form.Item
                          label={<strong>Mô tả thương hiệu & định hướng</strong>}
                          tooltip="Giới thiệu câu chuyện thương hiệu, sản phẩm chính và thông điệp bạn muốn nhà sáng tạo hiểu rõ"
                        >
                          <TextArea
                            rows={4}
                            value={profile.description}
                            onChange={(e) => setProfile({ ...profile, description: e.target.value })}
                            style={{ borderRadius: 10 }}
                            placeholder="Mô tả ngắn gọn về thương hiệu, điểm mạnh của sản phẩm hoặc định hướng hợp tác cùng nhà sáng tạo..."
                          />
                        </Form.Item>
                      </Form>
                    </div>
                  ),
                },
                {
                  key: 'products',
                  label: (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                      <AppstoreOutlined /> Ngành hàng & Sản phẩm
                    </span>
                  ),
                  children: (
                    <div style={{ marginTop: 16 }}>
                      <Form layout="vertical" disabled={busy || !!loadError || !canEdit}>
                        <Form.Item
                          label={<strong>Ngành hàng kinh doanh chính</strong>}
                          {...feedback('industry')}
                          required
                          tooltip="Lĩnh vực cốt lõi để AI lọc ra các nhà sáng tạo phù hợp trong ngành"
                        >
                          <Select
                            value={profile.industry}
                            onChange={(val) => setProfile({ ...profile, industry: val })}
                            size="large"
                            options={[
                              { value: 'Mỹ phẩm & Chăm sóc cá nhân', label: 'Mỹ phẩm & Chăm sóc cá nhân' },
                              { value: 'Thời trang & Phụ kiện', label: 'Thời trang & Phụ kiện' },
                              { value: 'Ẩm thực & Đồ uống', label: 'Ẩm thực & Đồ uống' },
                              { value: 'Công nghệ & Điện tử', label: 'Công nghệ & Điện tử' },
                              { value: 'Mẹ và Bé', label: 'Mẹ và Bé' },
                              { value: 'Sức khỏe & Thể hình', label: 'Sức khỏe & Thể hình' },
                              { value: 'Gia dụng & Đời sống', label: 'Gia dụng & Đời sống' },
                              { value: 'Du lịch & Trải nghiệm', label: 'Du lịch & Trải nghiệm' },
                            ]}
                          />
                        </Form.Item>

                        <Form.Item
                          label={<strong>Danh mục sản phẩm / Dòng sản phẩm thế mạnh</strong>}
                          {...feedback('productCategories')}
                          tooltip="Các sản phẩm cụ thể bạn thường xuyên triển khai chiến dịch cùng nhà sáng tạo"
                        >
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                            {profile.subCategories.map((cat) => (
                              <Tag
                                key={cat}
                                closable
                                onClose={(event) => { event.preventDefault(); if (!busy && canEdit) handleRemoveSubCat(cat); }}
                                style={{
                                  padding: '5px 12px',
                                  borderRadius: 8,
                                  fontSize: 13,
                                  background: '#F1F5F9',
                                  borderColor: '#E2E8F0',
                                  color: '#1E293B',
                                }}
                              >
                                {cat}
                              </Tag>
                            ))}

                            {isAddingSubCat ? (
                              <Space.Compact>
                                <Input
                                  size="small"
                                  style={{ width: 160 }}
                                  value={inputSubCat}
                                  onChange={(e) => setInputSubCat(e.target.value)}
                                  onPressEnter={handleAddSubCategory}
                                  placeholder="Nhập tên sản phẩm..."
                                  autoFocus
                                />
                                <Button size="small" type="primary" onClick={handleAddSubCategory}>
                                  Thêm
                                </Button>
                              </Space.Compact>
                            ) : (
                              <Button
                                size="small"
                                type="dashed"
                                icon={<PlusOutlined />}
                                onClick={() => setIsAddingSubCat(true)}
                              >
                                Thêm sản phẩm
                              </Button>
                            )}
                          </div>
                          <div style={{ fontSize: 12, color: '#64748B', marginTop: 8 }}>
                            Hệ thống AI sẽ dựa trên danh mục sản phẩm này để gợi ý các Creator có nội dung chuyên môn tương đồng.
                          </div>
                        </Form.Item>
                      </Form>
                    </div>
                  ),
                },
                {
                  key: 'target',
                  label: (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                      <AimOutlined /> Khách hàng & Nền tảng
                    </span>
                  ),
                  children: (
                    <div style={{ marginTop: 16 }}>
                      <Form layout="vertical" disabled={busy || !!loadError || !canEdit}>
                        <Form.Item
                          label={<strong>Nền tảng mạng xã hội muốn ưu tiên hợp tác</strong>}
                          {...feedback('preferredPlatforms')}
                          extra="Chọn từ một đến ba nền tảng."
                          tooltip="Chọn các nền tảng bạn muốn nhà sáng tạo đăng tải video / bài viết quảng bá"
                        >
                          <Checkbox.Group
                            value={profile.preferredPlatforms}
                            onChange={(vals) =>
                              vals.length <= BRAND_PLATFORM_OPTIONS.length && setProfile({ ...profile, preferredPlatforms: vals })
                            }
                            style={{ width: '100%' }}
                          >
                            <Row gutter={[16, 12]}>
                              {BRAND_PLATFORM_OPTIONS.map((item) => (
                                <Col xs={24} sm={12} key={item.value}>
                                  <div
                                    style={{
                                      padding: '12px 16px',
                                      borderRadius: 10,
                                      border: profile.preferredPlatforms.includes(item.value)
                                        ? '1.5px solid #7C3AED'
                                        : '1px solid #E2E8F0',
                                      background: profile.preferredPlatforms.includes(item.value)
                                        ? '#F3E8FF'
                                        : '#FFFFFF',
                                      transition: 'all 0.2s',
                                    }}
                                  >
                                    <Checkbox value={item.value}
                                      disabled={profile.preferredPlatforms.length >= BRAND_PLATFORM_OPTIONS.length && !profile.preferredPlatforms.includes(item.value)}
                                      style={{ width: '100%', fontWeight: 600 }}>
                                      {item.label}
                                    </Checkbox>
                                  </div>
                                </Col>
                              ))}
                            </Row>
                          </Checkbox.Group>
                        </Form.Item>

                        <Row gutter={[20, 16]}>
                          <Col xs={24} md={12}>
                            <Form.Item
                              label={<strong>Thị trường mục tiêu (Khu vực)</strong>}
                              tooltip="Các tỉnh thành hoặc khu vực khách hàng tiềm năng của bạn"
                            >
                              <Select
                                mode="multiple"
                                style={{ width: '100%' }}
                                value={profile.targetLocations}
                                onChange={(vals) => setProfile({ ...profile, targetLocations: vals })}
                                size="large"
                                options={[
                                  { value: 'Toàn quốc', label: 'Toàn quốc' },
                                  { value: 'TP. Hồ Chí Minh', label: 'TP. Hồ Chí Minh' },
                                  { value: 'Hà Nội', label: 'Hà Nội' },
                                  { value: 'Đà Nẵng', label: 'Đà Nẵng' },
                                  { value: 'Cần Thơ', label: 'Cần Thơ' },
                                  { value: 'Hải Phòng', label: 'Hải Phòng' },
                                  { value: 'Miền Nam', label: 'Miền Nam' },
                                  { value: 'Miền Bắc', label: 'Miền Bắc' },
                                  { value: 'Miền Trung', label: 'Miền Trung' },
                                ]}
                              />
                            </Form.Item>
                          </Col>

                          <Col xs={24} md={12}>
                            <Form.Item
                              label={<strong>Độ tuổi khách hàng mục tiêu</strong>}
                          {...feedback('targetAudiences')}
                              tooltip="AI sẽ ưu tiên nhà sáng tạo có người theo dõi trong các độ tuổi này"
                            >
                              <Select
                                mode="multiple"
                                style={{ width: '100%' }}
                                value={profile.targetAgeRange}
                                onChange={(vals) => setProfile({ ...profile, targetAgeRange: vals })}
                                size="large"
                                options={[
                                  { value: 'Dưới 18 tuổi', label: 'Dưới 18 tuổi (Học sinh)' },
                                  { value: '18 - 24 tuổi', label: '18 - 24 tuổi (Sinh viên & Trẻ tuổi)' },
                                  { value: '25 - 34 tuổi', label: '25 - 34 tuổi (Người đi làm)' },
                                  { value: '35 - 44 tuổi', label: '35 - 44 tuổi (Gia đình)' },
                                  { value: 'Trên 45 tuổi', label: 'Trên 45 tuổi' },
                                ]}
                              />
                            </Form.Item>
                          </Col>
                        </Row>
                      </Form>
                    </div>
                  ),
                },
              ]}
            />
              </div>

              <aside className="brand-setup-sidebar" aria-label="Tóm tắt hồ sơ">
                <div className="brand-sidebar-heading">
                  <h3>Tóm tắt hồ sơ</h3>
                  <p>Thông tin này giúp AI gợi ý đúng Nhà sáng tạo phù hợp với thương hiệu.</p>
                </div>
                <div className="brand-summary-list">
                  <div className="brand-summary-row">
                    <span>Thương hiệu</span>
                    <strong>{profile.brandName || 'Chưa nhập'}</strong>
                  </div>
                  <div className="brand-summary-row">
                    <span>Ngành hàng</span>
                    <strong>{profile.industry || 'Chưa chọn'}</strong>
                  </div>
                  <div className="brand-summary-row">
                    <span>Nhóm sản phẩm</span>
                    <strong>{profile.subCategories.length ? `${profile.subCategories.length} nhóm` : 'Chưa có'}</strong>
                  </div>
                  <div className="brand-summary-row">
                    <span>Nền tảng ưu tiên</span>
                    <strong>{profile.preferredPlatforms.length ? profile.preferredPlatforms.join(', ') : 'Chưa chọn'}</strong>
                  </div>
                  <div className="brand-summary-row">
                    <span>Trạng thái</span>
                    <strong style={{ color: pending ? '#D97706' : '#059669' }}>
                      {pending ? 'Chưa hoàn tất' : 'Đã hoàn tất'}
                    </strong>
                  </div>
                  <div className="brand-summary-row">
                    <span>{t('brand:onboarding.contractStatusLabel')}</span>
                    <strong style={{ color: contractSaved ? '#059669' : '#64748B' }}>
                      {contractSaved ? t('brand:onboarding.contractReady') : t('brand:onboarding.contractPending')}
                    </strong>
                  </div>
                </div>
                {!isOnboarding && (
                  <div className="brand-sidebar-actions">
                    <Button
                      block
                      type="primary"
                      icon={<SaveOutlined />}
                      onClick={() => handleSaveProfile(false)}
                      loading={action === 'save'}
                      disabled={writeDisabled}
                    >
                      Lưu thay đổi
                    </Button>
                    {pending && canComplete && (
                      <Button
                        block
                        onClick={() => handleSaveProfile(true)}
                        loading={action === 'complete'}
                        disabled={writeDisabled}
                      >
                        Hoàn tất hồ sơ
                      </Button>
                    )}
                    {authService.getCurrentUser()?.role === 'BRAND' && (
                      <ContractProfileEditor brand name={authService.getCurrentUser()?.fullName ?? ''} />
                    )}
                  </div>
                )}
              </aside>
            </div>
          </Card>
          )}
        </div>
      </Spin>
    </div>
  );
}
