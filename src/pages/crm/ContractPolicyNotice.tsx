import { InfoCircleOutlined } from '@ant-design/icons';

export default function ContractPolicyNotice() {
  return (
    <details className="contact-history-card contact-policy-notice">
      <summary className="contact-history-head" style={{ cursor: 'pointer', listStyle: 'none' }}>
        <span className="contact-history-title">
          <InfoCircleOutlined /> Chính sách mặc định hợp đồng
        </span>
        <span className="contact-history-toggle">Xem chi tiết</span>
      </summary>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12, color: '#475569', lineHeight: 1.55 }}>
        <li><strong>Thời hạn phản hồi nội dung:</strong> 05 ngày làm việc.</li>
        <li><strong>Thời hạn thanh toán trực tiếp:</strong> 07 ngày làm việc sau nghiệm thu và nhận đủ chứng từ hợp lệ (thương hiệu thanh toán trực tiếp cho nhà sáng tạo).</li>
        <li><strong>Thời hạn khắc phục vi phạm:</strong> 05 ngày làm việc.</li>
        <li><strong>Quyền sử dụng nội dung organic:</strong> Phi độc quyền 12 tháng sau khi thanh toán đầy đủ (không mặc định bao gồm quảng cáo trả phí/Spark Ads).</li>
        <li><strong>KPI:</strong> Là mục tiêu kỳ vọng theo dõi hiệu suất, không mặc định bảo đảm kết quả; hệ thống không tự động nghiệm thu hoặc thanh toán.</li>
        <li><strong>Vai trò InfluencerMatch:</strong> Nền tảng trung gian công nghệ; không giữ tiền (escrow), không giải ngân và không ký thay hai bên.</li>
      </ul>
      <p style={{ margin: '6px 0 0', fontSize: 11, color: '#64748b' }}>
        * Tóm tắt giúp hai bên nắm rõ trước khi chốt; việc xem tóm tắt không thay thế việc xem toàn bộ hợp đồng PDF và ký kết.
      </p>
    </details>
  );
}
