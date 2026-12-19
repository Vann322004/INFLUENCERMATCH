import { Row, Col, Select, InputNumber } from 'antd';
import type { RecommendationConfigResponseDto } from '../../../../types/api/recommendationConfig.types';
import { hasNumber, numberLabel, percentLabel } from '../configDisplay';

interface Props {
  config: RecommendationConfigResponseDto;
  selectedObjective: string;
  setSelectedObjective: (objective: string) => void;
  candidatePoolSize: number;
  setCandidatePoolSize: (size: number) => void;
}

const labels: Record<string, string> = {
  AWARENESS: 'Nhận diện thương hiệu',
  ENGAGEMENT: 'Tương tác',
  TRAFFIC: 'Lưu lượng truy cập',
  CONVERSION: 'Chuyển đổi',
};

export default function PolicyLookup({
  config,
  selectedObjective,
  setSelectedObjective,
  candidatePoolSize,
  setCandidatePoolSize,
}: Props) {
  const weighting = config.dynamicWeighting;
  const weights = weighting?.canonicalObjectiveWeights?.[selectedObjective];
  const minimum = weighting?.minPoolSizeForCritic;
  const eligible = hasNumber(minimum) && candidatePoolSize >= minimum;
  const options = Object.keys(weighting?.canonicalObjectiveWeights ?? {}).map(objective => ({
    value: objective,
    label: `${objective} (${labels[objective] || objective})`,
  }));

  const maxWeight = Array.isArray(weights)
    ? Math.max(...weights.map(v => Number(v) || 0))
    : 0;

  return (
    <section className="dm-policy-lookup">
      <div className="dm-policy-head">
        <div>
          <h2>Tra cứu cách áp dụng (Policy Simulator)</h2>
          <p className="dm-config-muted">
            Chọn mục tiêu và nhập số ứng viên để xem quy tắc tương ứng. Các lựa chọn này không lưu và không thay đổi cấu hình hệ thống.
          </p>
        </div>
        <span className="dm-config-pill is-purple">Mô phỏng tức thì</span>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} md={12}>
          <label htmlFor="policy-objective">Mục tiêu chiến dịch</label>
          <Select
            id="policy-objective"
            aria-label="Mục tiêu chiến dịch"
            value={options.some(option => option.value === selectedObjective) ? selectedObjective : undefined}
            onChange={setSelectedObjective}
            options={options}
            placeholder="Chọn mục tiêu"
            style={{ width: '100%' }}
          />
        </Col>
        <Col xs={24} md={12}>
          <label htmlFor="policy-candidate-count">Số lượng ứng viên (N)</label>
          <InputNumber
            id="policy-candidate-count"
            aria-label="Số lượng ứng viên"
            min={1}
            max={500}
            precision={0}
            value={candidatePoolSize}
            onChange={value => setCandidatePoolSize(value ?? 1)}
            style={{ width: '100%' }}
          />
        </Col>
      </Row>

      <Row gutter={[14, 14]} className="dm-policy-results">
        <Col xs={24} md={12}>
          <div className="dm-config-policy">
            <h3>Trọng số theo mục tiêu đã chọn</h3>
            <div className="dm-policy-weights">
              {['M1', 'M2', 'M3', 'M4'].map((memory, index) => {
                const rawVal = Number(weights?.[index]) || 0;
                const isPeak = rawVal > 0 && rawVal === maxWeight;
                return (
                  <div key={memory} className={isPeak ? 'dm-policy-weight-box is-peak' : 'dm-policy-weight-box'}>
                    <span>{memory}</span>
                    <strong>{percentLabel(weights?.[index])}</strong>
                  </div>
                );
              })}
            </div>
          </div>
        </Col>
        <Col xs={24} md={12}>
          <div className="dm-config-policy">
            <div className="dm-policy-rule-head">
              <h3>Quy tắc theo quy mô mẫu</h3>
              {hasNumber(minimum) && (
                <span className={`dm-config-pill ${eligible ? 'is-green' : 'is-amber'}`}>
                  {eligible ? 'ĐẠT ĐIỀU KIỆN CẦN' : 'BUSINESS_FALLBACK'}
                </span>
              )}
            </div>
            {!hasNumber(minimum) ? (
              <p>Hệ thống chưa cung cấp ngưỡng kích hoạt CRITIC.</p>
            ) : eligible ? (
              <>
                <p>
                  {candidatePoolSize} ứng viên đạt ngưỡng {minimum}. Engine còn kiểm tra độ biến thiên và lượng thông tin
                  trước khi áp dụng CRITIC. Tỷ lệ CRITIC theo cấu hình: {percentLabel(weighting?.defaultLambda)}.
                </p>
              </>
            ) : (
              <p>
                {candidatePoolSize} ứng viên thấp hơn ngưỡng {numberLabel(minimum, 0)}. Theo quy tắc quy mô mẫu,
                sử dụng trọng số cơ sở theo mục tiêu.
              </p>
            )}
            <p className="dm-config-muted dm-policy-italic">
              Đây là giải thích chính sách, không phải kết quả chạy xếp hạng trên một tập ứng viên thực tế.
            </p>
          </div>
        </Col>
      </Row>
    </section>
  );
}
