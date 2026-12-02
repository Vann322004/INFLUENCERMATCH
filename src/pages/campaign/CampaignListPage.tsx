import CampaignImage from '../../components/common/CampaignImage';
import { useState, useMemo, useEffect } from 'react';
import { Alert, Button, Input, Select, Tabs, Spin } from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  CalendarOutlined,
  ArrowRightOutlined,
} from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { campaignService } from '../../services/api/campaignService';
import { getErrorMessage } from '../../services/apiClient';
import { rememberCampaign } from '../../services/campaignContext';
import type { CampaignResponse } from '../../types/api/campaign.types';
import './CampaignListPage.css';

interface DisplayCampaign {
  id: string;
  title: string;
  tags: string[];
  thumbnail: string;
  status: 'running' | 'draft' | 'completed' | 'ready_for_discovery';
  statusText: string;
  confirmedCreators: number;
  targetCreators: number;
  budgetTotal: number;
  budgetLabel: string;
  date: string;
  createdMs: number;
}

const objectiveLabels: Record<string, string> = {
  AWARENESS: 'Nhận diện thương hiệu',
  ENGAGEMENT: 'Tăng tương tác',
  TRAFFIC: 'Tăng truy cập',
  CONVERSION: 'Chuyển đổi đơn hàng',
};

function getStatusConfig(status: DisplayCampaign['status']) {
  switch (status) {
    case 'running':
      return { color: '#047857', bg: '#ECFDF5', border: '#A7F3D0', dot: '#10B981', label: 'Đang chạy' };
    case 'ready_for_discovery':
      return { color: '#6D28D9', bg: '#F5F3FF', border: '#DDD6FE', dot: '#7C3AED', label: 'Sẵn sàng tìm kênh' };
    case 'draft':
      return { color: '#475569', bg: '#F1F5F9', border: '#E2E8F0', dot: '#94A3B8', label: 'Bản nháp' };
    case 'completed':
      return { color: '#334155', bg: '#F8FAFC', border: '#E2E8F0', dot: '#64748B', label: 'Hoàn thành' };
    default:
      return { color: '#475569', bg: '#F1F5F9', border: '#E2E8F0', dot: '#94A3B8', label: 'Chưa xác định' };
  }
}

const formatCompactVnd = (amount: number) => {
  if (!amount) return '0 ₫';
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} Tỷ ₫`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} Tr ₫`;
  return `${amount.toLocaleString('vi-VN')} ₫`;
};

export default function CampaignListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') || 'all';
  const [campaigns, setCampaigns] = useState<DisplayCampaign[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [activeTab, setActiveTab] = useState(urlTab);
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('latest');

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) setActiveTab(tabParam);
  }, [searchParams]);

  const handleTabChange = (key: string) => {
    setActiveTab(key);
    setSearchParams(key === 'all' ? {} : { tab: key });
  };

  const fetchCampaigns = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await campaignService.getCampaigns();
      const mapped: DisplayCampaign[] = data.map((c: CampaignResponse) => {
        const rawStatus = (c.status || 'DRAFT').toUpperCase();
        let uiStatus: DisplayCampaign['status'] = 'draft';
        let statusText = 'Bản nháp';

        if (rawStatus === 'ACTIVE' || rawStatus === 'RUNNING') {
          uiStatus = 'running';
          statusText = 'Đang chạy';
        } else if (rawStatus === 'READY_FOR_DISCOVERY') {
          uiStatus = 'ready_for_discovery';
          statusText = 'Sẵn sàng tìm kênh';
        } else if (rawStatus === 'COMPLETED' || rawStatus === 'ARCHIVED' || rawStatus === 'CLOSED') {
          uiStatus = 'completed';
          statusText = rawStatus === 'CLOSED' ? 'Đã đóng' : rawStatus === 'ARCHIVED' ? 'Đã lưu trữ' : 'Hoàn thành';
        }

        const budgetTotal = Number(c.totalBudget ?? c.budgetMax ?? 0) || 0;
        const confirmed = Number((c as { confirmedCreatorsCount?: number }).confirmedCreatorsCount ?? 0) || 0;
        const target = Math.max(1, Number(c.targetCreatorCount ?? 1) || 1);

        const tags = [
          c.objective ? objectiveLabels[c.objective] || c.objective : null,
          ...(c.platforms || []),
          ...(c.niches || []).slice(0, 1),
        ].filter((v): v is string => Boolean(v));

        return {
          id: c.id,
          title: c.name || 'Chiến dịch chưa đặt tên',
          tags: tags.slice(0, 3),
          thumbnail: c.imageUrl || '',
          status: uiStatus,
          statusText,
          confirmedCreators: confirmed,
          targetCreators: target,
          budgetTotal,
          budgetLabel: budgetTotal > 0 ? `${budgetTotal.toLocaleString('vi-VN')} ₫` : 'Chưa thiết lập',
          date: c.createdAt ? new Date(c.createdAt).toLocaleDateString('vi-VN') : 'Mới tạo',
          createdMs: c.createdAt ? new Date(c.createdAt).getTime() : 0,
        };
      });
      setCampaigns(mapped);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Không thể tải danh sách chiến dịch.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCampaigns();
  }, []);

  const filteredCampaigns = useMemo(() => {
    let list = [...campaigns];

    if (activeTab === 'running') list = list.filter((c) => c.status === 'running');
    else if (activeTab === 'ready_for_discovery') list = list.filter((c) => c.status === 'ready_for_discovery');
    else if (activeTab === 'draft') list = list.filter((c) => c.status === 'draft');
    else if (activeTab === 'completed') list = list.filter((c) => c.status === 'completed');

    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      list = list.filter((c) => c.title.toLowerCase().includes(q));
    }

    if (sortBy === 'latest') list.sort((a, b) => b.createdMs - a.createdMs);
    else if (sortBy === 'budget') list.sort((a, b) => b.budgetTotal - a.budgetTotal);
    else if (sortBy === 'creators') list.sort((a, b) => b.targetCreators - a.targetCreators);

    return list;
  }, [campaigns, activeTab, searchText, sortBy]);

  const tabItems = [
    { key: 'all', label: `Tất cả (${campaigns.length})` },
    { key: 'running', label: `Đang chạy (${campaigns.filter((c) => c.status === 'running').length})` },
    { key: 'ready_for_discovery', label: `Sẵn sàng tìm kênh (${campaigns.filter((c) => c.status === 'ready_for_discovery').length})` },
    { key: 'draft', label: `Bản nháp (${campaigns.filter((c) => c.status === 'draft').length})` },
    { key: 'completed', label: `Hoàn thành (${campaigns.filter((c) => c.status === 'completed').length})` },
  ];

  const runningCount = campaigns.filter((c) => c.status === 'running').length;
  const readyCount = campaigns.filter((c) => c.status === 'ready_for_discovery').length;
  const totalBudget = campaigns.reduce((sum, c) => sum + c.budgetTotal, 0);
  const totalTargetCreators = campaigns.reduce((sum, c) => sum + c.targetCreators, 0);
  const totalConfirmedCreators = campaigns.reduce((sum, c) => sum + c.confirmedCreators, 0);

  const handleOpenDetail = (campId: string) => {
    rememberCampaign(campId);
    navigate('/campaigns/detail', { state: { campaignId: campId } });
  };

  return (
    <div className="clist-page">
      {/* Header */}
      <div className="clist-header">
        <div>
          <h1 className="clist-title">Quản lý Chiến dịch</h1>
          <p className="clist-subtitle">
            Theo dõi tiến độ triển khai, ngân sách và số lượng Nhà sáng tạo mục tiêu của từng chiến dịch.
          </p>
        </div>
        <Button
          type="primary"
          className="clist-btn-create"
          icon={<PlusOutlined />}
          onClick={() => navigate('/campaigns/create')}
        >
          Tạo chiến dịch mới
        </Button>
      </div>

      {/* 4 ô KPI chuẩn phong cách /creators/detail */}
      <div className="clist-dm-stats-grid">
        <div className="clist-dm-stat-card">
          <span className="clist-dm-stat-label">TỔNG CHIẾN DỊCH</span>
          <strong className="clist-dm-stat-value">{campaigns.length}</strong>
          <span className="clist-dm-stat-sub">{readyCount} chiến dịch sẵn sàng tìm kênh</span>
        </div>

        <div className="clist-dm-stat-card is-highlight">
          <span className="clist-dm-stat-label is-green">ĐANG TRIỂN KHAI</span>
          <strong className="clist-dm-stat-value is-green">{runningCount}</strong>
          <span className="clist-dm-stat-sub is-green">Đang hợp tác thực tế</span>
        </div>

        <div className="clist-dm-stat-card">
          <span className="clist-dm-stat-label">TỔNG NGÂN SÁCH KẾ HOẠCH</span>
          <strong className="clist-dm-stat-value is-rose">{formatCompactVnd(totalBudget)}</strong>
          <span className="clist-dm-stat-sub">
            {totalBudget > 0 ? `${totalBudget.toLocaleString('vi-VN')} ₫` : 'Chưa thiết lập'}
          </span>
        </div>

        <div className="clist-dm-stat-card">
          <span className="clist-dm-stat-label">NHÀ SÁNG TẠO MỤC TIÊU</span>
          <strong className="clist-dm-stat-value is-purple">
            {totalConfirmedCreators} / {totalTargetCreators}
          </strong>
          <span className="clist-dm-stat-sub">Đã chốt / Tổng mục tiêu</span>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="clist-filter-bar">
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={tabItems}
          className="clist-tabs"
        />
        <div className="clist-filter-controls">
          <Input
            placeholder="Tìm chiến dịch..."
            prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="clist-search"
            allowClear
          />
          <Select
            value={sortBy}
            onChange={setSortBy}
            className="clist-sort"
            options={[
              { value: 'latest', label: 'Mới nhất' },
              { value: 'budget', label: 'Ngân sách cao' },
              { value: 'creators', label: 'Nhiều mục tiêu' },
            ]}
          />
        </div>
      </div>

      {loadError && (
        <Alert
          type="error"
          showIcon
          title={loadError}
          action={<Button size="small" onClick={() => void fetchCampaigns()}>Thử lại</Button>}
        />
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0' }}>
          <Spin size="large" />
        </div>
      ) : (
        <>
          <div className="clist-grid">
            {filteredCampaigns.map((campaign) => {
              const cfg = getStatusConfig(campaign.status);
              const creatorPct = campaign.targetCreators > 0
                ? Math.min(100, Math.round((campaign.confirmedCreators / campaign.targetCreators) * 100))
                : 0;

              return (
                <article key={campaign.id} className="clist-card">
                  {/* Card Header: Thumbnail + Title + Status badge */}
                  <div className="clist-card-header">
                    <CampaignImage
                      src={campaign.thumbnail}
                      alt={campaign.title}
                      className="clist-card-thumb"
                      onClick={() => handleOpenDetail(campaign.id)}
                    />
                    <div className="clist-card-meta">
                      <div className="clist-card-title-row">
                        <h3 className="clist-card-name" onClick={() => handleOpenDetail(campaign.id)} title={campaign.title}>
                          {campaign.title}
                        </h3>
                        <span
                          className="clist-status-badge"
                          style={{ color: cfg.color, background: cfg.bg, borderColor: cfg.border }}
                        >
                          <span className="clist-status-dot" style={{ background: cfg.dot }} />
                          {cfg.label}
                        </span>
                      </div>
                      <div className="clist-card-tags">
                        {campaign.tags.map((tag) => (
                          <span key={tag} className="clist-tag">{tag}</span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 2 chỉ số sống còn: Ngân sách & Tiến độ chốt kênh */}
                  <div className="clist-card-progress-box">
                    <div className="clist-progress-row">
                      <div className="clist-progress-head">
                        <span>Ngân sách kế hoạch</span>
                        <strong>{campaign.budgetLabel}</strong>
                      </div>
                      <div className="clist-progress-track">
                        <div
                          className="clist-progress-fill is-budget"
                          style={{ width: campaign.budgetTotal > 0 ? '100%' : '0%' }}
                        />
                      </div>
                    </div>

                    <div className="clist-progress-row">
                      <div className="clist-progress-head">
                        <span>Nhà sáng tạo đã chốt</span>
                        <strong>{campaign.confirmedCreators} / {campaign.targetCreators} kênh</strong>
                      </div>
                      <div className="clist-progress-track">
                        <div
                          className="clist-progress-fill is-creators"
                          style={{ width: `${creatorPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="clist-card-footer">
                    <span className="clist-card-date">
                      <CalendarOutlined /> {campaign.date}
                    </span>
                    <div className="clist-card-actions">
                      <Button size="small" onClick={() => handleOpenDetail(campaign.id)}>
                        Chi tiết
                      </Button>
                      {campaign.status === 'ready_for_discovery' || campaign.status === 'draft' ? (
                        <Button
                          type="primary"
                          size="small"
                          icon={<SearchOutlined />}
                          onClick={() => {
                            rememberCampaign(campaign.id);
                            navigate('/discovery', { state: { campaignId: campaign.id } });
                          }}
                        >
                          Khám phá KOC
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          className="clist-btn-pipeline"
                          icon={<ArrowRightOutlined />}
                          onClick={() => handleOpenDetail(campaign.id)}
                        >
                          Theo dõi
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredCampaigns.length === 0 && !loadError && (
            <div className="clist-empty">
              <div className="clist-empty-title">Không tìm thấy chiến dịch nào</div>
              <div className="clist-empty-sub">Thử thay đổi bộ lọc hoặc tạo chiến dịch mới để bắt đầu.</div>
              <Button
                type="primary"
                className="clist-btn-create"
                icon={<PlusOutlined />}
                onClick={() => navigate('/campaigns/create')}
                style={{ marginTop: 16 }}
              >
                Tạo chiến dịch mới
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
