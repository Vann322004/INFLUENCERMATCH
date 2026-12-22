import { Row, Col, Table, Empty } from 'antd';
import type { TableColumnsType } from 'antd';
import type { RecommendationConfigResponseDto } from '../../../../types/api/recommendationConfig.types';
import { hasNumber, numberLabel, percentLabel, textLabel } from '../configDisplay';

const objectives: Record<string, string> = {
  AWARENESS: 'Nhận diện thương hiệu',
  ENGAGEMENT: 'Tương tác',
  TRAFFIC: 'Lưu lượng truy cập',
  CONVERSION: 'Chuyển đổi',
};

const memoryColors = ['#6D28D9', '#059669', '#A855F7', '#D97706'];

function weightPct(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num <= 1 ? Math.round(num * 100) : Math.round(num);
}

function translateInterpretationPolicy(raw: unknown): string {
  const txt = textLabel(raw);
  if (/Business Objective Weights represent predefined decision priorities/i.test(txt)) {
    return 'Trọng số mục tiêu là mức ưu tiên quyết định được cấu hình sẵn trên 4 trục bằng chứng [M1, M2, M3, M4], không phải chỉ số dự báo trực tiếp lượng truy cập, tương tác hay chuyển đổi của chiến dịch.';
  }
  return txt;
}

function translateFallbackMode(raw: unknown): string {
  const txt = textLabel(raw);
  if (/BUSINESS_FALLBACK.*engaged when/i.test(txt)) {
    return 'Dùng trọng số mục tiêu thuần (lambda = 0) khi: số ứng viên < 10, phương sai tiêu chí < EPSILON, số tiêu chí hợp lệ < 2, tổng lượng thông tin C == 0, hoặc lambda == 0.';
  }
  return txt;
}

export default function WeightingTab({ config }: { config: RecommendationConfigResponseDto }) {
  const weighting = config.dynamicWeighting;
  const rows = Object.entries(weighting?.canonicalObjectiveWeights ?? {}).map(([objective, weights]) => ({
    key: objective,
    objective,
    weights: Array.isArray(weights) ? weights : [],
  }));

  const criticPct = hasNumber(weighting?.defaultLambda)
    ? Math.max(0, Math.min(100, Math.round((weighting?.defaultLambda ?? 0) <= 1 ? (weighting?.defaultLambda ?? 0) * 100 : (weighting?.defaultLambda ?? 0))))
    : null;
  const basePct = criticPct != null ? 100 - criticPct : null;

  const columns: TableColumnsType<typeof rows[number]> = [
    {
      title: 'Mục tiêu',
      dataIndex: 'objective',
      key: 'objective',
      width: 210,
      render: (objective: string) => (
        <div className="dm-matrix-objective">
          <strong>{objectives[objective] || objective}</strong>
          <span className="dm-config-muted">{objective}</span>
        </div>
      ),
    },
    {
      title: 'M1 - Uy tín',
      key: '0',
      align: 'center',
      width: 130,
      render: (_, row) => {
        const pct = weightPct(row.weights[0]);
        return <span className={pct >= 40 ? 'dm-weight-cell is-m1' : 'dm-weight-cell'}>{percentLabel(row.weights[0])}</span>;
      },
    },
    {
      title: 'M2 - Hiệu suất',
      key: '1',
      align: 'center',
      width: 130,
      render: (_, row) => {
        const pct = weightPct(row.weights[1]);
        return <span className={pct >= 35 ? 'dm-weight-cell is-m2' : 'dm-weight-cell'}>{percentLabel(row.weights[1])}</span>;
      },
    },
    {
      title: 'M3 - Nội dung',
      key: '2',
      align: 'center',
      width: 130,
      render: (_, row) => {
        const pct = weightPct(row.weights[2]);
        return <span className={pct >= 35 ? 'dm-weight-cell is-m3' : 'dm-weight-cell'}>{percentLabel(row.weights[2])}</span>;
      },
    },
    {
      title: 'M4 - Thương hiệu',
      key: '3',
      align: 'center',
      width: 130,
      render: (_, row) => <span className="dm-weight-cell">{percentLabel(row.weights[3])}</span>,
    },
    {
      title: 'Phân bổ trực quan',
      key: 'visual',
      width: 200,
      render: (_, row) => (
        <div className="dm-weight-stack-bar" aria-label={`Phân bổ trọng số ${row.objective}`}>
          {[0, 1, 2, 3].map(idx => {
            const pct = weightPct(row.weights[idx]);
            return pct > 0 ? (
              <span
                key={idx}
                style={{ width: `${pct}%`, background: memoryColors[idx] }}
                title={`M${idx + 1}: ${pct}%`}
              />
            ) : null;
          })}
        </div>
      ),
    },
  ];

  return (
    <section className="dm-config-tab-panel">
      <Row gutter={[14, 14]}>
        <Col xs={24} md={12}>
          <div className="dm-config-stat-card">
            <div className="dm-config-stat-main">
              <span className="dm-config-stat-label">Tỷ lệ hòa trộn CRITIC (α)</span>
              <div className="dm-config-stat-val-row">
                <strong className="is-purple">{percentLabel(weighting?.defaultLambda)}</strong>
                <span>trọng số khách quan từ dữ liệu</span>
              </div>
            </div>
            {criticPct != null && basePct != null && (
              <div className="dm-critic-ratio-box">
                <div className="dm-critic-ratio-labels">
                  <span>Mục tiêu {basePct}%</span>
                  <strong className="is-purple">{criticPct}%</strong>
                </div>
                <div className="dm-critic-ratio-track">
                  <span style={{ width: `${basePct}%`, background: '#CBD5E1' }} />
                  <span style={{ width: `${criticPct}%`, background: '#6D28D9' }} />
                </div>
              </div>
            )}
          </div>
        </Col>
        <Col xs={24} md={12}>
          <div className="dm-config-stat-card">
            <div className="dm-config-stat-main">
              <span className="dm-config-stat-label">Quy mô mẫu tối thiểu (CRITIC Gate)</span>
              <div className="dm-config-stat-val-row">
                <strong>
                  {numberLabel(weighting?.minPoolSizeForCritic, 0)}
                  {hasNumber(weighting?.minPoolSizeForCritic) ? ' ứng viên' : ''}
                </strong>
                <span>trước khi hòa trộn CRITIC</span>
              </div>
            </div>
            {hasNumber(weighting?.minPoolSizeForCritic) && (
              <span className="dm-config-pill is-green">
                N ≥ {numberLabel(weighting?.minPoolSizeForCritic, 0)}
              </span>
            )}
          </div>
        </Col>
      </Row>

      <div className="dm-matrix-card">
        <div className="dm-matrix-head">
          <div>
            <h2>Trọng số theo mục tiêu chiến dịch</h2>
            <p className="dm-config-muted">Ma trận phân bổ ưu tiên giữa 4 bộ nhớ (tổng mỗi hàng = 100%)</p>
          </div>
          <div className="dm-matrix-legend">
            <span><i style={{ background: memoryColors[0] }} /> M1 Uy tín</span>
            <span><i style={{ background: memoryColors[1] }} /> M2 Hiệu suất</span>
            <span><i style={{ background: memoryColors[2] }} /> M3 Nội dung</span>
            <span><i style={{ background: memoryColors[3] }} /> M4 Thương hiệu</span>
          </div>
        </div>

        {rows.length ? (
          <Table
            className="dm-matrix-table"
            columns={columns}
            dataSource={rows}
            pagination={false}
            scroll={{ x: 720 }}
            size="middle"
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Hệ thống chưa cung cấp ma trận trọng số" />
        )}

        <details className="dm-config-details-bar">
          <summary>Cách áp dụng trọng số &amp; công thức hòa trộn CRITIC</summary>
          <div className="dm-config-details-body">
            <p>{translateInterpretationPolicy(weighting?.interpretationPolicy)}</p>
            <h3>Công thức hòa trộn</h3>
            <div className="dm-formula" tabIndex={0} role="region" aria-label="Công thức hòa trộn">
              {textLabel(weighting?.blendFormula)}
            </div>
            <h3>Điều kiện dùng trọng số cơ sở</h3>
            <p>{translateFallbackMode(weighting?.fallbackMode)}</p>
          </div>
        </details>
      </div>
    </section>
  );
}
