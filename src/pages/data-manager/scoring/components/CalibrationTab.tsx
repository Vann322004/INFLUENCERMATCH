import { Row, Col, Table, Empty } from 'antd';
import type { RecommendationConfigResponseDto } from '../../../../types/api/recommendationConfig.types';
import { numberLabel, percentLabel } from '../configDisplay';

const names: Record<string, string> = {
  TIKTOK: 'TikTok',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
};

function renderKCell(value: number | null | undefined, max: number, barColor: string) {
  const num = typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
  const pct = max > 0 && num > 0 ? Math.max(8, Math.min(100, Math.round((num / max) * 100))) : 0;
  return (
    <div className="dm-cal-k-cell">
      <span className={num > 0 ? 'dm-cal-k-val' : 'dm-cal-k-val is-empty'}>{percentLabel(value)}</span>
      {num > 0 && (
        <div className="dm-cal-k-track" aria-hidden="true">
          <span style={{ width: `${pct}%`, background: barColor }} />
        </div>
      )}
    </div>
  );
}

export default function CalibrationTab({ config }: { config: RecommendationConfigResponseDto }) {
  const saturation = config.halfSaturation;
  const platforms = [...new Set([
    ...Object.keys(saturation?.erViewsK ?? {}),
    ...Object.keys(saturation?.erFollowersK ?? {}),
    ...Object.keys(saturation?.vrK ?? {}),
  ])];

  const rows = platforms.map(platform => ({
    key: platform,
    platform: names[platform] || platform,
    views: saturation?.erViewsK?.[platform],
    followers: saturation?.erFollowersK?.[platform],
    vr: saturation?.vrK?.[platform],
  }));

  const maxViews = Math.max(0, ...rows.map(r => Number(r.views) || 0));
  const maxFollowers = Math.max(0, ...rows.map(r => Number(r.followers) || 0));
  const maxVr = Math.max(0, ...rows.map(r => Number(r.vr) || 0));
  const sampleK = percentLabel(saturation?.erViewsK?.TIKTOK ?? saturation?.defaultFallbackK);

  return (
    <section className="dm-config-tab-panel">
      <div className="dm-cal-card">
        <div className="dm-matrix-head">
          <div>
            <h2>Chuẩn hóa chỉ số tương tác (Hằng số K)</h2>
            <p className="dm-config-muted">
              Các hằng số K dùng để đưa chỉ số tương tác giữa các nền tảng về cùng thang đo [0, 1]. Dấu — là thông số chưa được cung cấp.
            </p>
          </div>
          <span className="dm-config-pill is-purple">Cross-Platform Calibration</span>
        </div>

        {rows.length ? (
          <Table
            className="dm-matrix-table"
            dataSource={rows}
            pagination={false}
            scroll={{ x: 640 }}
            size="middle"
            columns={[
              {
                title: 'Nền tảng',
                dataIndex: 'platform',
                key: 'platform',
                width: 140,
                render: (platform: string) => <strong>{platform}</strong>,
              },
              {
                title: 'K · ER theo lượt xem',
                dataIndex: 'views',
                key: 'views',
                render: (val: number | null | undefined) => renderKCell(val, maxViews, '#6D28D9'),
              },
              {
                title: 'K · ER theo người theo dõi',
                dataIndex: 'followers',
                key: 'followers',
                render: (val: number | null | undefined) => renderKCell(val, maxFollowers, '#A855F7'),
              },
              {
                title: 'K · Tỷ lệ xem (VR)',
                dataIndex: 'vr',
                key: 'vr',
                render: (val: number | null | undefined) => renderKCell(val, maxVr, '#059669'),
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Hệ thống chưa cung cấp hằng số chuẩn hóa" />
        )}
      </div>

      <Row gutter={[16, 16]} className="dm-cal-bottom-grid">
        <Col xs={24} lg={11}>
          <div className="dm-cal-left-stack">
            <div className="dm-cal-card">
              <div className="dm-policy-rule-head">
                <h3>Sàn độ ổn định (Stability Floor)</h3>
                <span className="dm-config-pill is-purple">Cold-start Guard</span>
              </div>
              <strong className="dm-cal-big-val">{numberLabel(config.stability?.stabMissingPolicyFloor)}</strong>
              {config.stability?.description && (
                <div className="dm-cal-code-box">{config.stability.description}</div>
              )}
            </div>

            <div className="dm-cal-card">
              <div className="dm-policy-rule-head">
                <h3>Ngưỡng kiểm tra tương tác bất thường</h3>
                <span className="dm-config-pill is-brown">Anomaly Flag</span>
              </div>
              <strong className="dm-cal-big-val">{percentLabel(config.outlierSanity?.erExtremeOutlierThreshold)}</strong>
              <p className="dm-config-muted">
                Ngưỡng kiểm tra dữ liệu để đánh dấu ngoại lệ (spike/bot check), không phải kết luận gian lận.
              </p>
              {config.outlierSanity?.description && (
                <p className="dm-config-muted" style={{ marginTop: 6 }}>{config.outlierSanity.description}</p>
              )}
            </div>
          </div>
        </Col>

        <Col xs={24} lg={13}>
          <div className="dm-cal-card dm-cal-curve-card">
            <div>
              <h3 className="dm-cal-curve-title">Đường cong chuẩn hóa bão hòa</h3>
              <p className="dm-config-muted">
                Hàm <code>norm(x) = x / (x + K)</code> chống lệch bảng xếp hạng do bài viral cực đoan
              </p>
            </div>

            <div className="dm-cal-svg-wrap" aria-label="Đồ thị hàm Michaelis-Menten norm(x) = x / (x + K)">
              <svg viewBox="0 0 420 155" width="100%" height="155" role="img" aria-label="Đường cong bão hòa">
                {/* Grid lines */}
                <line x1="42" y1="18" x2="404" y2="18" stroke="#E2E8F0" strokeDasharray="3 3" />
                <line x1="42" y1="73" x2="404" y2="73" stroke="#E2E8F0" strokeDasharray="3 3" />
                <line x1="42" y1="128" x2="404" y2="128" stroke="#CBD5E1" />

                {/* Y axis labels */}
                <text x="34" y="22" textAnchor="end" fontSize="10" fill="#64748B">1.0</text>
                <text x="34" y="77" textAnchor="end" fontSize="10" fill="#64748B">0.5</text>
                <text x="34" y="132" textAnchor="end" fontSize="10" fill="#64748B">0.0</text>

                {/* Saturation curve y = x / (x + K) with K at x = 132 (offset 90px from 42) */}
                <path
                  d="M 42 128 Q 78 86 132 73 T 240 42 T 404 26"
                  fill="none"
                  stroke="#6D28D9"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />

                {/* Vertical marker at x = K */}
                <line x1="132" y1="73" x2="132" y2="128" stroke="#059669" strokeDasharray="3 3" strokeWidth="1.5" />
                <circle cx="132" cy="73" r="4.5" fill="#FFFFFF" stroke="#059669" strokeWidth="2.5" />

                {/* Pill label at (K, 0.5) */}
                <rect x="144" y="59" width="128" height="22" rx="11" fill="#ECFDF5" stroke="#A7F3D0" />
                <text x="208" y="74" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#047857">
                  Tại x = K · điểm = 0,50
                </text>

                {/* X axis labels */}
                <text x="132" y="146" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">x = K</text>
                <text x="404" y="146" textAnchor="end" fontSize="10.5" fill="#64748B">Chỉ số thô</text>
              </svg>
            </div>

            <div className="dm-cal-curve-note">
              Khi một bài vượt xa ngưỡng <strong>K ({sampleK})</strong>, điểm chuẩn hóa tiệm cận <strong>1.0</strong> thay vì
              tăng tuyến tính vô hạn, giữ cân bằng công bằng cho thuật toán TOPSIS. K dự phòng:{' '}
              <strong>{percentLabel(saturation?.defaultFallbackK)}</strong>.
            </div>
          </div>
        </Col>
      </Row>
    </section>
  );
}
