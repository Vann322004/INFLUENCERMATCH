import { useCallback, useMemo } from 'react';
import { Alert, Button, ConfigProvider, Empty, Skeleton } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { ArrowLeftOutlined, ArrowRightOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { activeCampaignId } from '../../services/campaignContext';
import { shortlistService } from '../../services/api/shortlistService';
import { getAuthSessionId, getStoredUser } from '../../services/authSession';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import ShortlistComparison from './components/ShortlistComparison';
import './CreatorShortlistPage.css';

const COMPARE_STORAGE_KEY = 'shortlist_compare_context';

export default function ShortlistComparePage() {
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

  const goBack = () => navigate('/creators/shortlist', { state: { campaignId: compareCtx.campaignId } });
  const runAi = () => {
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

  return (
    <ConfigProvider locale={viVN}>
      <div className="sl-page sl-compare-page">
        <header className="sl-panel sl-compare-header">
          <div className="sl-compare-header-left">
            <Button icon={<ArrowLeftOutlined />} onClick={goBack}>
              Quay lại Danh sách chọn lọc
            </Button>
            <div>
              <h1>So sánh kênh ({compareCtx.creatorIds.length} kênh)</h1>
              <p className="sl-muted">Đối chiếu trực tiếp chỉ số công khai, độ mới dữ liệu và trạng thái xác minh.</p>
            </div>
          </div>
          {valid && canRunAi && (
            <Button type="primary" icon={<ArrowRightOutlined />} iconPlacement="end" onClick={runAi}>
              Chạy Gợi ý AI ({compareCtx.creatorIds.length} kênh)
            </Button>
          )}
        </header>

        {!canManage ? (
          <Alert type="warning" showIcon title="Bạn chưa có quyền xem so sánh danh sách." />
        ) : !valid ? (
          <section className="sl-panel">
            <Empty description="Cần chọn từ 2 đến 5 kênh trong Danh sách chọn lọc để so sánh.">
              <Button type="primary" onClick={goBack}>Về Danh sách chọn lọc</Button>
            </Empty>
          </section>
        ) : comparison.status === 'loading' ? (
          <section className="sl-panel"><Skeleton active /></section>
        ) : comparison.status === 'error' ? (
          <Alert
            type="error"
            showIcon
            title="Không thể tải dữ liệu so sánh."
            action={<Button onClick={() => void comparison.reload()}>Thử lại</Button>}
          />
        ) : comparison.data ? (
          <>
            {(() => {
              const items = comparison.data.creators;
              const bestBy = (getter: (c: typeof items[number]) => number | null | undefined) => {
                let winner: typeof items[number] | null = null;
                let max = -Infinity;
                for (const item of items) {
                  const v = getter(item);
                  if (typeof v === 'number' && Number.isFinite(v) && v > max) {
                    max = v;
                    winner = item;
                  }
                }
                return winner && max > 0 ? { item: winner, value: max } : null;
              };
              const topFollowers = bestBy(c => c.metrics?.followers);
              const topEr = bestBy(c => c.metrics?.engagementRate);
              const topViews = bestBy(c => c.metrics?.avgViews);

              return (
                <section className="sl-kpi-strip" aria-label="Tóm tắt đối chiếu kênh">
                  <div className="sl-kpi-tile">
                    <span className="sl-kpi-lbl">SỐ KÊNH ĐỐI CHIẾU</span>
                    <strong className="sl-kpi-val">{items.length} kênh</strong>
                    <span className="sl-kpi-sub">So sánh song song các chỉ số công khai</span>
                  </div>
                  <div className="sl-kpi-tile">
                    <span className="sl-kpi-lbl">NGƯỜI THEO DÕI CAO NHẤT</span>
                    <strong className="sl-kpi-val">
                      {topFollowers ? Math.round(topFollowers.value).toLocaleString('vi-VN') : '—'}
                    </strong>
                    <span className="sl-kpi-sub">
                      {topFollowers ? (topFollowers.item.displayName || topFollowers.item.userName || 'Kênh dẫn đầu') : 'Chưa có dữ liệu'}
                    </span>
                  </div>
                  <div className="sl-kpi-tile is-emerald">
                    <span className="sl-kpi-lbl">TƯƠNG TÁC CAO NHẤT</span>
                    <strong className="sl-kpi-val">
                      {topEr ? `${(topEr.value * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : '—'}
                    </strong>
                    <span className="sl-kpi-sub">
                      {topEr ? (topEr.item.displayName || topEr.item.userName || 'Kênh dẫn đầu') : 'Chưa có dữ liệu'}
                    </span>
                  </div>
                  <div className="sl-kpi-tile is-violet">
                    <span className="sl-kpi-lbl">LƯỢT XEM TB CAO NHẤT</span>
                    <strong className="sl-kpi-val">
                      {topViews ? Math.round(topViews.value).toLocaleString('vi-VN') : '—'}
                    </strong>
                    <span className="sl-kpi-sub">
                      {topViews ? (topViews.item.displayName || topViews.item.userName || 'Kênh dẫn đầu') : 'Chưa có dữ liệu'}
                    </span>
                  </div>
                </section>
              );
            })()}
            <section className="sl-panel sl-compare-board">
              <ShortlistComparison data={comparison.data} />
            </section>
          </>
        ) : null}
      </div>
    </ConfigProvider>
  );
}
