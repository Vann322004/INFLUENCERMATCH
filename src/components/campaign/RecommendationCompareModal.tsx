import { useEffect, useMemo, useState } from 'react';
import { Button, Empty, Modal, Select, Tag } from 'antd';
import { SwapOutlined } from '@ant-design/icons';
import CreatorAvatar from '../../pages/creator/components/discovery/CreatorAvatar';
import { DOWNWARD_SELECT_PLACEMENTS } from '../../utils/selectPlacements';
import type { CreatorRecommendationItemDto, RecommendationRun } from '../../types/api/aiRecommendation.types';

interface RecommendationCompareModalProps {
  open: boolean;
  campaignName: string;
  runs: RecommendationRun[];
  formatDate: (value?: string | null) => string;
  onSelectRun?: (run: RecommendationRun) => void;
  onClose: () => void;
}

const fmtScore = (value?: number | null) =>
  typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    : '—';

const fmtInt = (value?: number | null) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(value).toLocaleString('vi-VN') : '—';

function getM4Score(item?: CreatorRecommendationItemDto | null): number | null {
  const b = item?.scoreBreakdown;
  if (!b) return null;
  return b.m4EffectiveScore ?? b.m4Score ?? b.m4LearnedScore ?? b.m4ExplicitScore ?? null;
}

export default function RecommendationCompareModal({
  open,
  campaignName,
  runs,
  formatDate,
  onSelectRun,
  onClose,
}: RecommendationCompareModalProps) {
  const comparableRuns = useMemo(
    () => runs.filter(r => r.status === 'COMPLETED' && Array.isArray(r.scoringSnapshot) && r.scoringSnapshot.length > 0),
    [runs]
  );

  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');

  useEffect(() => {
    if (!open || comparableRuns.length === 0) return;
    setAfterId(comparableRuns[0].id);
    setBeforeId(comparableRuns.length > 1 ? comparableRuns[1].id : comparableRuns[0].id);
  }, [open, comparableRuns]);

  const beforeRun = comparableRuns.find(r => r.id === beforeId) ?? comparableRuns[comparableRuns.length - 1];
  const afterRun = comparableRuns.find(r => r.id === afterId) ?? comparableRuns[0];

  const rows = useMemo(() => {
    if (!beforeRun || !afterRun) return [];
    const beforeList = beforeRun.scoringSnapshot ?? [];
    const afterList = afterRun.scoringSnapshot ?? [];
    const beforeMap = new Map<string, { item: CreatorRecommendationItemDto; rank: number }>();
    const afterMap = new Map<string, { item: CreatorRecommendationItemDto; rank: number }>();

    beforeList.forEach((item, idx) => beforeMap.set(item.creatorId, { item, rank: idx + 1 }));
    afterList.forEach((item, idx) => afterMap.set(item.creatorId, { item, rank: idx + 1 }));

    const allIds = [...new Set([...afterList.map(i => i.creatorId), ...beforeList.map(i => i.creatorId)])];
    return allIds.map(creatorId => {
      const b = beforeMap.get(creatorId);
      const a = afterMap.get(creatorId);
      const item = a?.item ?? b!.item;
      const beforeFinal = b?.item.finalScore ?? null;
      const afterFinal = a?.item.finalScore ?? null;
      const delta =
        beforeFinal != null && afterFinal != null ? afterFinal - beforeFinal : null;
      return {
        creatorId,
        item,
        beforeItem: b?.item ?? null,
        afterItem: a?.item ?? null,
        beforeRank: b?.rank ?? null,
        afterRank: a?.rank ?? null,
        beforeFinal,
        afterFinal,
        delta,
      };
    });
  }, [beforeRun, afterRun]);

  const sameContext =
    !!beforeRun &&
    !!afterRun &&
    beforeRun.contextVersion === afterRun.contextVersion &&
    (beforeRun.scoringPolicyVersion ?? '') === (afterRun.scoringPolicyVersion ?? '');

  const topGainer = useMemo(() => {
    const withPositive = rows.filter(r => typeof r.delta === 'number' && r.delta > 0.05);
    if (!withPositive.length) return null;
    return [...withPositive].sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0))[0];
  }, [rows]);

  const runOptions = comparableRuns.map((run, idx) => ({
    value: run.id,
    label: `Run #${comparableRuns.length - idx} · ${formatDate(run.createdAt)} (${run.candidatesCount} kênh)`,
  }));

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={
        comparableRuns.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 12, color: '#334155', textAlign: 'left', flex: '1 1 260px' }}>
              {topGainer ? (
                <>
                  <strong>Điểm thay đổi nổi bật:</strong>{' '}
                  <b>{topGainer.item.displayName || topGainer.item.userName}</b> tăng{' '}
                  <b style={{ color: '#059669' }}>+{fmtScore(topGainer.delta)} điểm</b> ở Run After.
                </>
              ) : (
                'Chọn 2 lượt chạy khác nhau để xem mức thay đổi điểm M1, M4 và thứ hạng TOPSIS.'
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button onClick={onClose}>Đóng</Button>
              {onSelectRun && afterRun && (
                <Button
                  type="primary"
                  onClick={() => {
                    onSelectRun(afterRun);
                    onClose();
                  }}
                >
                  Xem kết quả Run After
                </Button>
              )}
            </div>
          </div>
        ) : null
      }
      width="min(1060px, calc(100vw - 24px))"
      styles={{ body: { paddingTop: 6, paddingBottom: 4 } }}
      centered
      destroyOnHidden
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <SwapOutlined style={{ color: '#6D28D9' }} />
          <span>So sánh Before – After: Tác động của M1 &amp; M4 (SP-01)</span>
          <Tag color="purple" style={{ margin: 0 }}>{campaignName}</Tag>
        </div>
      }
    >
      {comparableRuns.length === 0 ? (
        <Empty description="Chưa có lượt đánh giá hoàn tất nào có snapshot điểm để so sánh." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 10,
              alignItems: 'center',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 10,
              padding: '8px 12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748B', whiteSpace: 'nowrap' }}>
                BEFORE:
              </span>
              <Select
                size="small"
                value={beforeRun?.id}
                onChange={setBeforeId}
                options={runOptions}
                placement="bottomLeft"
                builtinPlacements={DOWNWARD_SELECT_PLACEMENTS}
                style={{ flex: 1, minWidth: 0 }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#6D28D9', whiteSpace: 'nowrap' }}>
                AFTER:
              </span>
              <Select
                size="small"
                value={afterRun?.id}
                onChange={setAfterId}
                options={runOptions}
                placement="bottomLeft"
                builtinPlacements={DOWNWARD_SELECT_PLACEMENTS}
                style={{ flex: 1, minWidth: 0 }}
              />
            </div>
          </div>

          {comparableRuns.length === 1 ? (
            <div style={{ padding: '6px 12px', borderRadius: 8, background: '#EFF6FF', border: '1px solid #BFDBFE', fontSize: 12, color: '#1E40AF' }}>
              Hiện mới có 1 lượt đánh giá. Chạy lại AI Recommendation sau khi có thêm dữ liệu lịch sử để so sánh Before – After.
            </div>
          ) : sameContext ? (
            <div style={{ padding: '6px 12px', borderRadius: 8, background: '#ECFDF5', border: '1px solid #A7F3D0', fontSize: 12, color: '#065F46', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span>✓ <b>Cùng Brief &amp; Policy</b> (Context v{afterRun.contextVersion}{afterRun.scoringPolicyVersion ? ` · ${afterRun.scoringPolicyVersion}` : ''})</span>
              <span>Điểm thay đổi phản ánh thuần dữ liệu lịch sử M1/M4</span>
            </div>
          ) : (
            <div style={{ padding: '6px 12px', borderRadius: 8, background: '#FFFBEB', border: '1px solid #FDE68A', fontSize: 12, color: '#92400E' }}>
              ⚠ Khác ngữ cảnh: Before v{beforeRun.contextVersion} ({beforeRun.scoringPolicyVersion || '—'}) vs After v{afterRun.contextVersion} ({afterRun.scoringPolicyVersion || '—'}).
            </div>
          )}

          <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 300px)', overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 10 }}>
            <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569', whiteSpace: 'nowrap' }}>
                  <th style={{ padding: '9px 12px' }}>Nhà sáng tạo</th>
                  <th style={{ padding: '9px 12px' }}>M1 (Lịch sử)</th>
                  <th style={{ padding: '9px 12px' }}>M4 (Gu Brand)</th>
                  <th style={{ padding: '9px 12px' }}>Điểm TOPSIS</th>
                  <th style={{ padding: '9px 12px' }}>Trạng thái &amp; Bằng chứng</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => {
                  const bm = row.beforeItem?.scoreBreakdown;
                  const am = row.afterItem?.scoreBreakdown;
                  const bm4 = getM4Score(row.beforeItem);
                  const am4 = getM4Score(row.afterItem);
                  const hasM1After = am?.m1Availability === 'AVAILABLE' || (am?.eligibleEvaluatedCollaborations ?? 0) > 0;
                  const hasDelta = typeof row.delta === 'number' && Math.abs(row.delta) >= 0.05;

                  return (
                    <tr key={row.creatorId} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <CreatorAvatar
                            size={34}
                            src={row.item.avatarUrl}
                            name={row.item.displayName || row.item.userName}
                          />
                          <div>
                            <div style={{ fontWeight: 700, color: '#0F172A' }}>
                              {row.item.displayName || row.item.userName}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748B' }}>
                              @{row.item.userName.replace(/^@+/, '')} · {row.item.platform}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div>
                          <span style={{ color: '#64748B' }}>{fmtScore(bm?.m1Score)}</span>
                          {' → '}
                          <strong style={{ color: hasM1After ? '#059669' : '#64748B' }}>
                            {fmtScore(am?.m1Score)}
                          </strong>
                        </div>
                        <div style={{ fontSize: 11, color: '#64748B', whiteSpace: 'nowrap' }}>
                          {hasM1After
                            ? `R: ${fmtScore(am?.rScore)} · T: ${fmtScore(am?.tScore)} · K: ${fmtScore(am?.kScore)}`
                            : 'Chưa đủ ngưỡng'}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div>
                          <span style={{ color: '#64748B' }}>{fmtScore(bm4)}</span>
                          {' → '}
                          <strong>{fmtScore(am4)}</strong>
                        </div>
                        <div style={{ fontSize: 11, color: '#64748B', whiteSpace: 'nowrap' }}>
                          {am?.m4ExplicitScore != null || am?.m4LearnedScore != null
                            ? `Exp ${fmtScore(am?.m4ExplicitScore)} · Learn ${fmtScore(am?.m4LearnedScore)}`
                            : 'Fallback tiêu chí'}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ color: '#64748B' }}>{fmtScore(row.beforeFinal)}</span>
                          <span>→</span>
                          <strong style={{ color: '#6D28D9', fontSize: 14 }}>{fmtScore(row.afterFinal)}</strong>
                          {hasDelta && (
                            <Tag color={row.delta! > 0 ? 'green' : 'red'} style={{ margin: 0, fontWeight: 700 }}>
                              {row.delta! > 0 ? `+${fmtScore(row.delta)}` : fmtScore(row.delta)}
                            </Tag>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748B' }}>
                          Hạng: {row.beforeRank ? `#${row.beforeRank}` : '—'} → {row.afterRank ? `#${row.afterRank}` : '—'}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {hasM1After ? (
                            <Tag color="green" style={{ margin: 0 }}>Đã có lịch sử M1</Tag>
                          ) : (
                            <Tag style={{ margin: 0 }}>Tham khảo</Tag>
                          )}
                          {am?.m4LearnedScore != null && (
                            <Tag color="purple" style={{ margin: 0 }}>AI đã học gu Brand</Tag>
                          )}
                        </div>
                        {am?.eligibleEvaluatedCollaborations != null && (
                          <div style={{ fontSize: 11, color: '#64748B', marginTop: 3 }}>
                            {fmtInt(am.eligibleEvaluatedCollaborations)} hợp tác · {fmtInt(am.distinctBrandCount)} Brand
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
