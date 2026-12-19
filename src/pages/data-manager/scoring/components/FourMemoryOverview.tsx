import { Row, Col } from 'antd';
import { RefreshCw } from 'lucide-react';

// Explanatory labels, not measured data or substitute configuration values.
const dimensions = [
  {
    code: 'M1',
    tone: 'm1',
    name: 'Uy tín lịch sử',
    tech: 'Bayesian R-T-K',
    description: 'Tổng hợp review cuối, bàn giao đúng hạn và mức đạt KPI; cần tối thiểu 3 hợp tác từ 2 thương hiệu trong 24 tháng.',
  },
  {
    code: 'M2',
    tone: 'm2',
    name: 'Hiệu suất công khai',
    tech: 'ER · VR · STAB',
    description: 'Chuẩn hóa tỷ lệ tương tác, lượt xem/người theo dõi và độ ổn định của bài đăng công khai.',
  },
  {
    code: 'M3',
    tone: 'm3',
    name: 'Phù hợp nội dung',
    tech: 'Cosine Embedding',
    description: 'So khớp ngữ nghĩa giữa brief chiến dịch và lịch sử nội dung Creator bằng Vector Embedding.',
  },
  {
    code: 'M4',
    tone: 'm4',
    name: 'Phù hợp thương hiệu',
    tech: '4-Tier Evidence',
    description: 'Ưu tiên review trực tiếp, mở rộng sang nhóm cùng nền tảng/ngách khi đủ bằng chứng, rồi fallback về Brand Affinity.',
  },
];

export default function FourMemoryOverview() {
  return (
    <section className="dm-memory-overview" aria-label="Bốn chiều đánh giá">
      <Row gutter={[12, 12]}>
        {dimensions.map(dimension => (
          <Col xs={24} sm={12} lg={6} key={dimension.code}>
            <div className={`dm-memory-card is-${dimension.tone}`}>
              <div className="dm-memory-card-top">
                <span className={`dm-memory-code is-${dimension.tone}`}>{dimension.code}</span>
                <h2>{dimension.name}</h2>
              </div>
              <span className={`dm-memory-tech is-${dimension.tone}`}>{dimension.tech}</span>
              <p>{dimension.description}</p>
            </div>
          </Col>
        ))}
      </Row>

      <div className="dm-learning-flow">
        <div className="dm-learning-flow-label">
          <RefreshCw size={14} aria-hidden="true" />
          <strong>Vòng lặp Post-Campaign Learning</strong>
        </div>
        <div className="dm-learning-steps">
          <span className="dm-learning-step">1. Nghiệm thu &amp; Đánh giá</span>
          <span className="dm-learning-arrow" aria-hidden="true">→</span>
          <span className="dm-learning-step">2. Cập nhật M1 (Bayesian) &amp; M4 (evidence)</span>
          <span className="dm-learning-arrow" aria-hidden="true">→</span>
          <span className="dm-learning-step is-highlight">3. TOPSIS; MMR tùy chế độ gợi ý</span>
        </div>
      </div>
    </section>
  );
}
