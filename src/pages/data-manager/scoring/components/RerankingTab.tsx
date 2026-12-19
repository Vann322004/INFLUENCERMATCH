import { Row, Col } from 'antd';
import type { RecommendationConfigResponseDto } from '../../../../types/api/recommendationConfig.types';
import { hasNumber, percentLabel, textLabel } from '../configDisplay';

export default function RerankingTab({ config }: { config: RecommendationConfigResponseDto }) {
  const diversity = config.diversityReranking;
  const status = diversity?.intraBucketMmrStatus;
  const normalizedStatus = status?.toUpperCase();
  const isIntraBucketDisabled = ['DISABLED_IN_MVP', 'DISABLED', 'OFF'].includes(normalizedStatus ?? '');
  const isIntraBucketEnabled = ['ENABLED', 'ACTIVE', 'ON'].includes(normalizedStatus ?? '');
  const statusLabel = isIntraBucketDisabled
    ? 'Tắt trong MVP'
    : isIntraBucketEnabled
      ? 'Đang bật'
      : textLabel(status);

  const rawLambda = diversity?.defaultMmrLambda;
  const lambdaPct = hasNumber(rawLambda)
    ? Math.max(0, Math.min(100, Math.round((rawLambda ?? 0) <= 1 ? (rawLambda ?? 0) * 100 : (rawLambda ?? 0))))
    : null;
  const penaltyPct = lambdaPct == null ? null : 100 - lambdaPct;
  const lambdaDecimal = lambdaPct == null ? '—' : (lambdaPct / 100).toFixed(2).replace('.', ',');

  return (
    <section className="dm-config-tab-panel">
      <div className="dm-cal-card">
        <div className="dm-matrix-head">
          <div>
            <h2>Đa dạng hóa danh sách gợi ý (MMR)</h2>
            <p className="dm-config-muted">
              Maximal Marginal Relevance cân bằng độ phù hợp và độ đa dạng của danh sách. Trạng thái dưới đây lấy từ cấu hình hệ thống.
            </p>
          </div>
          <span className="dm-config-engine-badge">Reranking Layer</span>
        </div>

        <Row gutter={[14, 14]}>
          <Col xs={24} md={12}>
            <div className="dm-mmr-stat-box">
              <div className="dm-policy-rule-head">
                <span className="dm-config-stat-label">MMR theo nhóm ngân sách</span>
                <span className={`dm-config-pill ${isIntraBucketDisabled ? 'is-neutral' : isIntraBucketEnabled ? 'is-green' : 'is-amber'}`}>
                  {isIntraBucketDisabled ? 'OFF' : isIntraBucketEnabled ? 'ON' : 'Chưa rõ'}
                </span>
              </div>
              <strong className="dm-mmr-big-status">{statusLabel}</strong>
              <span className="dm-config-muted">
                {isIntraBucketDisabled
                  ? 'Chỉ MMR trong từng nhóm ngân sách đang tắt; MMR thường vẫn chạy ở chế độ DIVERSIFIED_MATCH.'
                  : isIntraBucketEnabled
                    ? 'MMR trong từng nhóm ngân sách đang bật.'
                    : 'Backend chưa cung cấp trạng thái MMR trong từng nhóm ngân sách.'}
              </span>
            </div>
          </Col>

          <Col xs={24} md={12}>
            <div className="dm-mmr-stat-box">
              <div className="dm-policy-rule-head">
                <span className="dm-config-stat-label">Hệ số ưu tiên độ phù hợp (λ)</span>
                <strong className="dm-mmr-lambda-pct">{percentLabel(rawLambda)}</strong>
              </div>
              <div
                className="dm-mmr-split-track"
                aria-label={lambdaPct != null && penaltyPct != null
                  ? `Độ phù hợp ${lambdaPct}% và Phạt tương đồng ${penaltyPct}%`
                  : 'Chưa có hệ số MMR từ backend'}
              >
                {lambdaPct != null && penaltyPct != null && (
                  <>
                    <span style={{ width: `${lambdaPct}%`, background: '#6D28D9' }} />
                    <span style={{ width: `${penaltyPct}%`, background: '#059669' }} />
                  </>
                )}
              </div>
              <div className="dm-mmr-split-labels">
                {lambdaPct != null && penaltyPct != null ? (
                  <>
                    <span className="is-purple">{lambdaPct}% Độ phù hợp (Relevance)</span>
                    <span className="is-green">{penaltyPct}% Phạt tương đồng</span>
                  </>
                ) : <span className="dm-config-muted">Backend chưa cung cấp hệ số λ.</span>}
              </div>
            </div>
          </Col>
        </Row>
      </div>

      <Row gutter={[16, 16]} className="dm-cal-bottom-grid">
        <Col xs={24} lg={12}>
          <div className="dm-cal-card dm-mmr-panel">
            <div>
              <h3>Công thức MMR &amp; Giảm lặp nội dung</h3>
              <p className="dm-config-muted">
                MMR cân bằng độ phù hợp với độ tương đồng embedding; khi thiếu embedding, backend đối chiếu ngách và danh mục.
              </p>
            </div>

            <div className="dm-mmr-formula-box">
              <span className="dm-mmr-formula-eyebrow">OBJECTIVE FUNCTION</span>
              <code>{textLabel(diversity?.mmrFormula)}</code>
            </div>

            <Row gutter={[12, 12]}>
              <Col xs={24} sm={12}>
                <div className="dm-mmr-term-box">
                  <strong className="is-purple">λ · Sim₁(dᵢ, q)</strong>
                  <p>
                    {lambdaPct == null
                      ? 'Hệ số λ chưa được backend cung cấp.'
                      : `Điểm phù hợp TOPSIS giữa nhà sáng tạo dᵢ và yêu cầu chiến dịch q (hệ số ${lambdaPct}%).`}
                  </p>
                </div>
              </Col>
              <Col xs={24} sm={12}>
                <div className="dm-mmr-term-box">
                  <strong className="is-green">(1 − λ) · Sim₂(dᵢ, dⱼ)</strong>
                  <p>
                    {penaltyPct == null
                      ? 'Hệ số phạt tương đồng chưa được backend cung cấp.'
                      : `Độ tương đồng với các nhà sáng tạo dⱼ đã chọn trước đó (hệ số phạt ${penaltyPct}%).`}
                  </p>
                </div>
              </Col>
            </Row>
          </div>
        </Col>

        <Col xs={24} lg={12}>
          <div className="dm-cal-card dm-mmr-panel">
            <div className="dm-policy-rule-head">
              <div>
                <h3>Minh họa MMR{lambdaPct == null ? '' : ` (λ = ${lambdaDecimal})`}</h3>
                <p className="dm-config-muted">
                  Ví dụ minh họa tĩnh, không phải kết quả API hay kết quả xếp hạng thực tế.
                </p>
              </div>
              <span className="dm-config-pill is-green">Preview</span>
            </div>

            <Row gutter={[12, 12]}>
              <Col xs={24} sm={12}>
                <div className="dm-mmr-preview-col">
                  <span className="dm-mmr-preview-title">BEST_MATCH (ví dụ)</span>
                  <div className="dm-mmr-preview-item">
                    <span>#1 Review Skincare</span>
                    <strong className="is-purple">0.91</strong>
                  </div>
                  <div className="dm-mmr-preview-item">
                    <span>#2 Review Skincare</span>
                    <strong className="is-purple">0.89</strong>
                  </div>
                  <div className="dm-mmr-preview-item">
                    <span>#3 Review Skincare</span>
                    <strong className="is-purple">0.88</strong>
                  </div>
                </div>
              </Col>

              <Col xs={24} sm={12}>
                <div className="dm-mmr-preview-col is-green">
                  <span className="dm-mmr-preview-title is-green">DIVERSIFIED_MATCH (ví dụ)</span>
                  <div className="dm-mmr-preview-item">
                    <span>#1 Review Skincare</span>
                    <strong>Giữ #1</strong>
                  </div>
                  <div className="dm-mmr-preview-item">
                    <span>#2 Dược sĩ da liễu</span>
                    <strong className="is-green">Đẩy lên</strong>
                  </div>
                  <div className="dm-mmr-preview-item">
                    <span>#3 Vlog Sinh viên</span>
                    <strong className="is-green">Mở rộng</strong>
                  </div>
                </div>
              </Col>
            </Row>
          </div>
        </Col>
      </Row>
    </section>
  );
}
