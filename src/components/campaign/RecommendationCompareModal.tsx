import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Empty, Modal, Select } from 'antd';
import { CheckCircleOutlined, SwapOutlined } from '@ant-design/icons';
import CreatorAvatar from '../../pages/creator/components/discovery/CreatorAvatar';
import { formatCreatorNicheLabel } from '../../pages/creator/components/discovery/discoveryUtils';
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

const fmtScore = (value?: number | null, isEn = false) =>
  typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString(isEn ? 'en-US' : 'vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    : '—';

const fmtInt = (value?: number | null, isEn = false) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(value).toLocaleString(isEn ? 'en-US' : 'vi-VN') : '—';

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
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith('en') ?? false;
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

  const afterRunNumber = useMemo(() => {
    const idx = comparableRuns.findIndex(r => r.id === afterRun?.id);
    return idx >= 0 ? comparableRuns.length - idx : comparableRuns.length;
  }, [comparableRuns, afterRun]);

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
      const delta = beforeFinal != null && afterFinal != null ? afterFinal - beforeFinal : null;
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

  const isMmrCompare =
    !!beforeRun &&
    !!afterRun &&
    beforeRun.runMetadata?.rankingMode !== afterRun.runMetadata?.rankingMode &&
    (beforeRun.runMetadata?.rankingMode === 'DIVERSIFIED_MATCH' ||
      afterRun.runMetadata?.rankingMode === 'DIVERSIFIED_MATCH');
  const mmrLambda =
    afterRun?.runMetadata?.rankingMode === 'DIVERSIFIED_MATCH'
      ? afterRun.runMetadata?.lambdaUsed
      : beforeRun?.runMetadata?.lambdaUsed;

  const hasAnyScoreChange = useMemo(
    () =>
      rows.some(
        r =>
          (typeof r.delta === 'number' && Math.abs(r.delta) >= 0.05) ||
          (r.beforeRank != null && r.afterRank != null && r.beforeRank !== r.afterRank)
      ),
    [rows]
  );

  const topGainer = useMemo(() => {
    const withPositive = rows.filter(r => typeof r.delta === 'number' && r.delta > 0.05);
    if (!withPositive.length) return null;
    return [...withPositive].sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0))[0];
  }, [rows]);

  const runOptions = comparableRuns.map((run, idx) => ({
    value: run.id,
    label: `${isEn ? 'Run' : 'Lượt'} #${comparableRuns.length - idx} · ${formatDate(run.createdAt).replace(/\s*\(UTC\+7\)/i, '')}`,
  }));

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={
        comparableRuns.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 12, color: '#64748B', textAlign: 'left', flex: '1 1 280px' }}>
              {topGainer ? (
                <>
                  <strong style={{ color: '#0F172A' }}>{isEn ? 'Notable change:' : 'Thay đổi nổi bật:'}</strong>{' '}
                  <strong style={{ color: '#0F172A' }}>{topGainer.item.displayName || topGainer.item.userName}</strong>{' '}
                  {isEn ? 'gained' : 'tăng'} <strong style={{ color: '#059669' }}>+{fmtScore(topGainer.delta, isEn)} {isEn ? 'pts' : 'điểm'}</strong> {isEn ? `in Run #${afterRunNumber}` : `ở Lượt #${afterRunNumber}`}.
                </>
              ) : (
                isEn
                  ? `Composite match score from collaboration history (M1) and brand affinity (M4) across ${rows.length} scored channels.`
                  : `Điểm phù hợp tổng hợp từ lịch sử hợp tác (M1) và gu thương hiệu (M4) trên ${rows.length} kênh đã chấm.`
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button onClick={onClose} style={{ borderRadius: 8 }}>
                {isEn ? 'Close' : 'Đóng'}
              </Button>
              {onSelectRun && afterRun && (
                <Button
                  type="primary"
                  onClick={() => {
                    onSelectRun(afterRun);
                    onClose();
                  }}
                  style={{ borderRadius: 8, fontWeight: 600 }}
                >
                  {isEn ? `View Run #${afterRunNumber}` : `Xem kết quả Lượt #${afterRunNumber}`}
                </Button>
              )}
            </div>
          </div>
        ) : null
      }
      width="min(1020px, calc(100vw - 24px))"
      styles={{
        wrapper: { overflow: 'hidden' },
        body: { paddingTop: 10, paddingBottom: 6 },
      }}
      centered
      destroyOnHidden
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              border: '1px solid #E2E8F0',
              background: '#F8FAFC',
              display: 'grid',
              placeItems: 'center',
              color: '#334155',
              flexShrink: 0,
            }}
          >
            <SwapOutlined />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15.5, fontWeight: 700, color: '#0F172A', lineHeight: 1.25 }}>
              {isEn ? 'Compare changes between 2 runs' : 'So sánh thay đổi giữa 2 lượt chạy'}
            </div>
            <div style={{ fontSize: 12, fontWeight: 400, color: '#64748B', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {isEn ? 'Campaign:' : 'Chiến dịch:'} {campaignName}
            </div>
          </div>
        </div>
      }
    >
      {comparableRuns.length === 0 ? (
        <Empty description={isEn ? 'No completed evaluation runs available to compare.' : 'Chưa có lượt đánh giá hoàn tất nào để so sánh.'} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Thanh chọn lượt chạy + trạng thái */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              paddingBottom: 10,
              borderBottom: '1px solid #F1F5F9',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748B' }}>{isEn ? 'BEFORE' : 'TRƯỚC'}</span>
              <Select
                size="small"
                value={beforeRun?.id}
                onChange={setBeforeId}
                options={runOptions}
                placement="bottomLeft"
                builtinPlacements={DOWNWARD_SELECT_PLACEMENTS}
                style={{ width: 205 }}
              />
              <span style={{ color: '#9333EA', fontWeight: 700 }}>→</span>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#6D28D9' }}>{isEn ? 'AFTER' : 'SAU'}</span>
              <Select
                size="small"
                value={afterRun?.id}
                onChange={setAfterId}
                options={runOptions}
                placement="bottomLeft"
                builtinPlacements={DOWNWARD_SELECT_PLACEMENTS}
                style={{ width: 205 }}
              />
            </div>

            {comparableRuns.length === 1 ? (
              <span
                style={{
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: '#EFF6FF',
                  color: '#1D4ED8',
                  fontSize: 11.5,
                  fontWeight: 600,
                }}
              >
                {isEn ? 'Only 1 evaluation run so far' : 'Mới có 1 lượt đánh giá'}
              </span>
            ) : sameContext ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '3px 11px',
                  borderRadius: 999,
                  background: isMmrCompare ? '#F5F3FF' : '#ECFDF5',
                  color: isMmrCompare ? '#6D28D9' : '#047857',
                  fontSize: 11.5,
                  fontWeight: 600,
                }}
              >
                <CheckCircleOutlined />
                {isMmrCompare
                  ? (isEn
                    ? `MMR Rerank (λ = ${(mmrLambda ?? 0.7).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) · Same scores, diversified order`
                    : `MMR (λ = ${(mmrLambda ?? 0.7).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) · Giữ nguyên điểm, đa dạng theo nội dung & ngành`)
                  : hasAnyScoreChange
                    ? (isEn ? 'Same criteria · Updated scores' : 'Cùng tiêu chí · Đã cập nhật điểm mới')
                    : (isEn ? 'Same criteria · No score changes' : 'Cùng tiêu chí · Không có thay đổi điểm')}
              </span>
            ) : (
              <span
                style={{
                  padding: '3px 11px',
                  borderRadius: 999,
                  background: '#FFFBEB',
                  color: '#B45309',
                  fontSize: 11.5,
                  fontWeight: 600,
                }}
              >
                {isEn ? 'Different campaign criteria across runs' : 'Khác tiêu chí chiến dịch giữa 2 lượt'}
              </span>
            )}
          </div>

          {/* Bảng đối chiếu gọn */}
          <div style={{ overflowX: 'auto', maxHeight: 'calc(100dvh - 300px)', overflowY: 'auto' }}>
            <table style={{ width: '100%', minWidth: 740, borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead style={{ position: 'sticky', top: 0, zIndex: 1, background: '#FFFFFF' }}>
                <tr style={{ borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B', fontSize: 11.5, fontWeight: 600 }}>
                  <th style={{ padding: '8px 10px' }}>{isEn ? 'Creator' : 'Nhà sáng tạo'}</th>
                  <th style={{ padding: '8px 10px' }}>{isEn ? 'History (M1)' : 'Lịch sử (M1)'}</th>
                  <th style={{ padding: '8px 10px' }}>{isEn ? 'Brand Fit (M4)' : 'Gu thương hiệu (M4)'}</th>
                  <th style={{ padding: '8px 10px' }}>{isEn ? 'Match Score' : 'Điểm phù hợp'}</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>{isEn ? 'Status' : 'Trạng thái'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => {
                  const bm = row.beforeItem?.scoreBreakdown;
                  const am = row.afterItem?.scoreBreakdown;
                  const bm1 = bm?.m1Score ?? null;
                  const am1 = am?.m1Score ?? null;
                  const m1Changed = bm1 != null && am1 != null && Math.abs(am1 - bm1) >= 0.05;

                  const bm4 = getM4Score(row.beforeItem);
                  const am4 = getM4Score(row.afterItem);
                  const m4Changed = bm4 != null && am4 != null && Math.abs(am4 - bm4) >= 0.05;

                  const hasM1After = am?.m1Availability === 'AVAILABLE' || (am?.eligibleEvaluatedCollaborations ?? 0) > 0;
                  const hasDelta = typeof row.delta === 'number' && Math.abs(row.delta) >= 0.05;
                  const rankChanged = row.beforeRank != null && row.afterRank != null && row.beforeRank !== row.afterRank;

                  return (
                    <tr key={row.creatorId} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '10px 10px' }}>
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
                              {(() => {
                                const primaryNiche = [row.item.niche, row.item.category]
                                  .flatMap(v => (v ? v.split(/[,;]/) : []))
                                  .map(s => formatCreatorNicheLabel(s.trim(), isEn))
                                  .find(Boolean);
                                return [
                                  `@${row.item.userName.replace(/^@+/, '')}`,
                                  row.item.platform,
                                  primaryNiche,
                                ]
                                  .filter(Boolean)
                                  .join(' · ');
                              })()}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '10px 10px' }}>
                        <div style={{ fontWeight: 600, color: hasM1After ? '#059669' : '#475569' }}>
                          {m1Changed ? `${fmtScore(bm1, isEn)} → ${fmtScore(am1, isEn)}` : fmtScore(am1, isEn)}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>
                          {hasM1After
                            ? (isEn
                              ? `${fmtInt(am?.eligibleEvaluatedCollaborations, isEn)} collabs · ${fmtInt(am?.distinctBrandCount, isEn)} brands`
                              : `${fmtInt(am?.eligibleEvaluatedCollaborations)} hợp tác · ${fmtInt(am?.distinctBrandCount)} thương hiệu`)
                            : (isEn ? 'No collaboration data yet' : 'Chưa có dữ liệu hợp tác')}
                        </div>
                      </td>

                      <td style={{ padding: '10px 10px' }}>
                        <div style={{ fontWeight: 600, color: '#0F172A' }}>
                          {m4Changed ? `${fmtScore(bm4, isEn)} → ${fmtScore(am4, isEn)}` : fmtScore(am4, isEn)}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>
                          {am?.m4LearnedScore != null
                            ? (isEn ? 'Matched brand taste' : 'Khớp gu thương hiệu')
                            : (isEn ? 'By campaign criteria' : 'Theo tiêu chí chiến dịch')}
                        </div>
                      </td>

                      <td style={{ padding: '10px 10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ color: '#6D28D9', fontSize: 14 }}>
                            {hasDelta ? `${fmtScore(row.beforeFinal, isEn)} → ${fmtScore(row.afterFinal, isEn)}` : fmtScore(row.afterFinal, isEn)}
                          </strong>
                          <span
                            style={{
                              padding: '1px 7px',
                              borderRadius: 999,
                              background: '#F5F3FF',
                              color: '#6D28D9',
                              fontSize: 11,
                              fontWeight: 700,
                            }}
                          >
                            {rankChanged ? `#${row.beforeRank} → #${row.afterRank}` : row.afterRank ? `#${row.afterRank}` : '—'}
                          </span>
                          {hasDelta && (
                            <span
                              style={{
                                padding: '1px 6px',
                                borderRadius: 999,
                                background: row.delta! > 0 ? '#ECFDF5' : '#FEF2F2',
                                color: row.delta! > 0 ? '#047857' : '#DC2626',
                                fontSize: 11,
                                fontWeight: 700,
                              }}
                            >
                              {row.delta! > 0 ? `+${fmtScore(row.delta, isEn)}` : fmtScore(row.delta, isEn)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '10px 10px', textAlign: 'right' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 600,
                            background: hasM1After ? '#ECFDF5' : '#F1F5F9',
                            color: hasM1After ? '#047857' : '#475569',
                          }}
                        >
                          {hasM1After ? (isEn ? 'Has history' : 'Đã có lịch sử') : (isEn ? 'Provisional' : 'Tham khảo')}
                        </span>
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
