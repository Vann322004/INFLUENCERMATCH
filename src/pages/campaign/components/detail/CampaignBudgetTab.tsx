import { Alert, Table, Tag } from 'antd';
import type { CampaignCreatorRow } from './campaignDetailTypes';

interface Props {
  campaignBudgetFormatted: string;
  allocatedBudget: number | null;
  remainingBudget: number | null;
  confirmedCreatorCount?: number | null;
  participatingCreators: CampaignCreatorRow[];
  campaignTitle: string;
  collaborationsError?: string | null;
}

const money = (value: number | null) => (value == null ? 'Chưa có dữ liệu' : `${value.toLocaleString('vi-VN')} ₫`);

export const CampaignBudgetTab = ({
  campaignBudgetFormatted,
  allocatedBudget,
  remainingBudget,
  confirmedCreatorCount,
  participatingCreators,
  collaborationsError,
}: Props) => (
  <div className="cdetail-dm-split">
    {/* Cột trái: Bảng thỏa thuận & lưu ý */}
    <div className="cdetail-dm-main">
      <div className="cdetail-dm-heading">
        <div>
          <h2>Ngân sách &amp; thỏa thuận hợp tác</h2>
          <p>Chi tiết chi phí theo từng thỏa thuận hợp tác đã chốt với Nhà sáng tạo.</p>
        </div>
      </div>

      <div className="cdetail-dm-brief-box">
        <p className="cdetail-dm-brief-text">
          Chi phí thỏa thuận là mức cam kết theo hợp đồng hợp tác, không đồng nghĩa đã thanh toán. Chưa có dữ liệu chứng từ thanh toán tại đây.
        </p>
      </div>

      <div className="cdetail-dm-section">
        <div className="cdetail-dm-section-head">
          <h3>Danh sách thỏa thuận</h3>
          <span>{participatingCreators.length} hợp tác</span>
        </div>
        {collaborationsError ? (
          <Alert type="error" showIcon title="Không tải được danh sách hợp tác." description={collaborationsError} />
        ) : (
          <Table<CampaignCreatorRow>
            rowKey="id"
            dataSource={participatingCreators}
            pagination={false}
            scroll={{ x: 480 }}
            locale={{ emptyText: 'Chưa có hợp tác nào được chốt' }}
            columns={[
              { title: 'Nhà sáng tạo', dataIndex: 'name' },
              { title: 'Chi phí thỏa thuận', dataIndex: 'fee' },
              {
                title: 'Trạng thái hợp tác',
                dataIndex: 'stageText',
                render: (text: string) => <Tag>{text}</Tag>,
              },
            ]}
          />
        )}
      </div>
    </div>

    {/* Cột phải: Tóm tắt ngân sách */}
    <aside className="cdetail-dm-sidebar" aria-label="Tóm tắt ngân sách">
      <div className="cdetail-dm-sidebar-head">
        <h3>Tóm tắt ngân sách</h3>
        <p>Tổng hợp dự toán và phần ngân sách khả dụng.</p>
      </div>

      <div className="cdetail-dm-summary-card">
        <div className="cdetail-dm-summary-row">
          <span>Ngân sách kế hoạch</span>
          <strong>{campaignBudgetFormatted}</strong>
        </div>
        <div className="cdetail-dm-summary-row">
          <span>Ngân sách đã cam kết</span>
          <strong>{money(allocatedBudget)}</strong>
        </div>
        <div className="cdetail-dm-summary-row">
          <span>Ngân sách còn lại</span>
          <strong style={{ color: '#6D28D9' }}>{money(remainingBudget)}</strong>
        </div>
        <div className="cdetail-dm-summary-row">
          <span>Nhà sáng tạo đã chốt</span>
          <strong>{confirmedCreatorCount != null ? `${confirmedCreatorCount} kênh` : 'Chưa có dữ liệu'}</strong>
        </div>
      </div>

      <p className="cdetail-dm-sidebar-note">
        Số liệu cam kết tự động cập nhật khi có thỏa thuận mới được xác nhận với Nhà sáng tạo.
      </p>
    </aside>
  </div>
);
