import { Avatar, Button, Empty, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowUpRight, Search, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { rememberCampaign } from '../../../../services/campaignContext';
import type { CampaignCreatorRow } from './campaignDetailTypes';

interface Props {
  participatingCreators: CampaignCreatorRow[];
  creatorColumns: ColumnsType<CampaignCreatorRow>;
  resolvedId: string;
}

export const CampaignCreatorsTab = ({
  participatingCreators,
  creatorColumns: _creatorColumns,
  resolvedId,
}: Props) => {
  const navigate = useNavigate();

  const openCrm = () => {
    rememberCampaign(resolvedId);
    navigate('/crm', { state: { campaignId: resolvedId } });
  };

  const openCreatorProfile = (creatorId: string) => {
    rememberCampaign(resolvedId);
    navigate('/creators/detail', { state: { creatorId, campaignId: resolvedId } });
  };

  return (
    <div className="cdetail-card-modern">
      <div className="cdetail-card-header-modern">
        <div>
          <h3 className="cdetail-card-title-modern">
            Nhà sáng tạo tham gia ({participatingCreators.length})
          </h3>
          <p className="cdetail-card-sub-modern">
            Theo dõi mức phí đã chốt, trạng thái hợp tác và tiến độ bàn giao của từng kênh
          </p>
        </div>
        {participatingCreators.length > 0 && (
          <Button
            type="default"
            size="small"
            icon={<ArrowUpRight size={14} />}
            onClick={openCrm}
          >
            Quản lý hợp tác
          </Button>
        )}
      </div>

      {participatingCreators.length > 0 ? (
        <div className="cdetail-creators-grid">
          {participatingCreators.map((row) => (
            <div key={row.id} className="cdetail-creator-card">
              <div className="cdetail-creator-card-head">
                <Avatar
                  src={row.avatar || undefined}
                  size={44}
                  className="cdetail-creator-avatar"
                >
                  {(row.name || 'K').slice(0, 1).toUpperCase()}
                </Avatar>
                <div className="cdetail-creator-identity">
                  <div className="cdetail-creator-name" title={row.name}>
                    {row.name}
                  </div>
                  <div className="cdetail-creator-handle">
                    {row.username || 'Chưa có @username'}
                  </div>
                </div>
                <span className="cdetail-creator-platform">
                  {row.platform || 'KÊNH'}
                </span>
              </div>

              <div className="cdetail-creator-stats-box">
                <div className="cdetail-creator-stat">
                  <span className="cdetail-creator-stat-label">Mức phí đã chốt</span>
                  <span className="cdetail-creator-stat-value is-fee">{row.fee}</span>
                </div>
                <div className="cdetail-creator-stat">
                  <span className="cdetail-creator-stat-label">Người theo dõi</span>
                  <span className="cdetail-creator-stat-value">{row.followers}</span>
                </div>
              </div>

              <div className="cdetail-creator-status-row">
                <Tag color={row.stageColor || 'blue'} style={{ margin: 0, borderRadius: 999 }}>
                  {row.stageText}
                </Tag>
                <Tag color={row.deliverableColor || 'default'} style={{ margin: 0, borderRadius: 999 }}>
                  {row.deliverableStatus}
                </Tag>
              </div>

              <div className="cdetail-creator-actions">
                <button
                  type="button"
                  className="cdetail-creator-btn-primary"
                  onClick={openCrm}
                >
                  <span>Xem chi tiết hợp tác</span>
                  <ArrowUpRight size={14} />
                </button>
                <button
                  type="button"
                  className="cdetail-creator-btn-ghost"
                  onClick={() => openCreatorProfile(row.id)}
                  title="Xem hồ sơ nhà sáng tạo"
                >
                  <Users size={14} />
                  <span>Hồ sơ</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Chưa có nhà sáng tạo nào tham gia chiến dịch này"
        >
          <Button
            type="primary"
            icon={<Search size={14} />}
            onClick={() => {
              rememberCampaign(resolvedId);
              navigate(`/discovery?campaignId=${resolvedId}`);
            }}
          >
            Tìm nhà sáng tạo phù hợp
          </Button>
        </Empty>
      )}
    </div>
  );
};
