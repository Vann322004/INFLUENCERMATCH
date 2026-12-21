import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, ConfigProvider, Empty, Skeleton, message } from 'antd';
import enUS from 'antd/locale/en_US';
import viVN from 'antd/locale/vi_VN';
import { ArrowLeftOutlined, ArrowRightOutlined, SwapOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { activeCampaignId } from '../../services/campaignContext';
import { shortlistService } from '../../services/api/shortlistService';
import { aiRecommendationService } from '../../services/api/aiRecommendationService';
import type { RecommendationPreflightDto } from '../../types/api/aiRecommendation.types';
import { getErrorMessage } from '../../services/apiClient';
import { getAuthSessionId, getStoredUser } from '../../services/authSession';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import ShortlistComparison from './components/ShortlistComparison';
import AiPreflightModal from './components/AiPreflightModal';
import './CreatorShortlistPage.css';

const COMPARE_STORAGE_KEY = 'shortlist_compare_context';

export default function ShortlistComparePage() {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
  const location = useLocation();
  const navigate = useNavigate();
  const sessionId = getAuthSessionId();
  const canManage = !!getStoredUser()?.permissions?.includes('MANAGE_OWN_SHORTLIST');
  const canRunAi = !!getStoredUser()?.permissions?.includes('RUN_RECOMMENDATION');

  const compareCtx = useMemo(() => {
    const state = location.state as { campaignId?: string; creatorIds?: string[] } | null;
    if (state?.campaignId && Array.isArray(state.creatorIds) && state.creatorIds.length >= 2) {
      sessionStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify({ campaignId: state.campaignId, creatorIds: state.creatorIds }));
      return { campaignId: state.campaignId, creatorIds: state.creatorIds };
    }
    try {
      const raw = sessionStorage.getItem(COMPARE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { campaignId?: string; creatorIds?: string[] };
        if (parsed.campaignId && Array.isArray(parsed.creatorIds) && parsed.creatorIds.length >= 2) {
          return { campaignId: parsed.campaignId, creatorIds: parsed.creatorIds };
        }
      }
    } catch {
      // Ignore malformed stored state.
    }
    return { campaignId: activeCampaignId() || '', creatorIds: [] as string[] };
  }, [location.state]);

  const valid = !!compareCtx.campaignId && compareCtx.creatorIds.length >= 2 && compareCtx.creatorIds.length <= 5;
  const load = useCallback(
    () => shortlistService.compare(compareCtx.campaignId, compareCtx.creatorIds),
    [compareCtx.campaignId, compareCtx.creatorIds]
  );
  const comparison = useAsyncResource(load, canManage && valid);

  const [checkingPreflight, setCheckingPreflight] = useState(false);
  const [preflightData, setPreflightData] = useState<RecommendationPreflightDto | null>(null);

  const goBack = () => navigate('/creators/shortlist', { state: { campaignId: compareCtx.campaignId } });
  const proceedToAi = () => {
    navigate('/campaign-management?tab=recommendation', {
      state: {
        recommendationContext: { sessionId, campaignId: compareCtx.campaignId, creatorIds: compareCtx.creatorIds },
        recommendationRunIntent: {
          token: crypto.randomUUID(),
          sessionId,
          campaignId: compareCtx.campaignId,
          creatorIds: compareCtx.creatorIds,
        },
      },
    });
  };
  const runAi = async () => {
    if (!valid || checkingPreflight) return;
    setCheckingPreflight(true);
    try {
      const preflight = await aiRecommendationService.preflightCheck(compareCtx.campaignId, compareCtx.creatorIds);
      setPreflightData(preflight);
    } catch (error) {
      message.error(getErrorMessage(error, isEn ? 'Unable to verify AI preflight conditions. No AI credit was used.' : 'Chưa kiểm tra được điều kiện chạy AI. Không có lượt AI nào được chạy.'));
    } finally {
      setCheckingPreflight(false);
    }
  };

  return (
    <ConfigProvider locale={isEn ? enUS : viVN}>
      <div className="sl-page sl-compare-page">
        <header className="sl-panel sl-compare-header">
          <div className="sl-compare-header-left">
            <div className="sl-compare-title-icon" aria-hidden="true">
              <SwapOutlined />
            </div>
            <div>
              <h1>{isEn ? `Compare creators (${compareCtx.creatorIds.length} channels)` : `So sánh nhà sáng tạo (${compareCtx.creatorIds.length} kênh)`}</h1>
              <p className="sl-muted">{isEn ? 'Compare public performance, data confidence, and pricing status side by side to choose the best fit.' : 'Đối chiếu trực tiếp hiệu suất công khai, độ tin cậy dữ liệu và trạng thái báo giá để chọn ứng viên phù hợp.'}</p>
            </div>
          </div>
          <div className="sl-compare-header-actions">
            <Button icon={<ArrowLeftOutlined />} onClick={goBack}>
              {isEn ? 'Back to shortlist' : 'Quay lại danh sách chọn'}
            </Button>
            {valid && canRunAi && (
              <Button type="primary" loading={checkingPreflight} icon={<ArrowRightOutlined />} iconPlacement="end" onClick={() => void runAi()}>
                {isEn ? `Run AI Recommendations (${compareCtx.creatorIds.length})` : `Chạy Gợi ý AI (${compareCtx.creatorIds.length} kênh)`}
              </Button>
            )}
          </div>
        </header>

        {!canManage ? (
          <Alert type="warning" showIcon title={isEn ? 'You do not have permission to view shortlist comparison.' : 'Bạn chưa có quyền xem so sánh danh sách.'} />
        ) : !valid ? (
          <section className="sl-panel">
            <Empty description={isEn ? 'Select 2 to 5 channels in Shortlist to compare.' : 'Cần chọn từ 2 đến 5 kênh trong Danh sách chọn lọc để so sánh.'}>
              <Button type="primary" onClick={goBack}>{isEn ? 'Go to Shortlist' : 'Về Danh sách chọn lọc'}</Button>
            </Empty>
          </section>
        ) : comparison.status === 'loading' ? (
          <section className="sl-panel"><Skeleton active /></section>
        ) : comparison.status === 'error' ? (
          <Alert
            type="error"
            showIcon
            title={isEn ? 'Unable to load comparison data.' : 'Không thể tải dữ liệu so sánh.'}
            action={<Button onClick={() => void comparison.reload()}>{isEn ? 'Retry' : 'Thử lại'}</Button>}
          />
        ) : comparison.data ? (
          <ShortlistComparison data={comparison.data} />
        ) : null}
        <AiPreflightModal
          open={!!preflightData}
          data={preflightData}
          onCancel={() => setPreflightData(null)}
          onConfirm={() => {
            setPreflightData(null);
            proceedToAi();
          }}
        />
      </div>
    </ConfigProvider>
  );
}
