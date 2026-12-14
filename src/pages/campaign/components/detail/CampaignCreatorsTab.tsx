import { Avatar, Button, Empty, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowUpRight, Search, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { rememberCampaign } from '../../../../services/campaignContext';
import type { CampaignCreatorRow } from './campaignDetailTypes';
import { PlatformBrandChip } from './campaignDetailUtils';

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
  const { i18n } = useTranslation();
  const isEn = i18n.language === 'en';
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
          <span className="cdetail-ov-title-row">
            <span className="cdetail-ov-icon" aria-hidden="true"><Users size={15} /></span>
            <h3 className="cdetail-card-title-modern">
              {isEn ? `Participating Creators (${participatingCreators.length})` : `Nhà sáng tạo tham gia (${participatingCreators.length})`}
            </h3>
          </span>
          <p className="cdetail-card-sub-modern" style={{ marginTop: 4 }}>
            {isEn ? 'Track agreed fees, collaboration status, and deliverables per creator' : 'Theo dõi mức phí đã chốt, trạng thái hợp tác và tiến độ bàn giao của từng kênh'}
          </p>
        </div>
        {participatingCreators.length > 0 && (
          <div className="cdetail-creators-header-actions">
            <Button
              type="default"
              size="small"
              icon={<Search size={13} />}
              onClick={() => {
                rememberCampaign(resolvedId);
                navigate(`/discovery?campaignId=${resolvedId}`);
              }}
            >
              {isEn ? 'Discover more' : 'Tìm thêm KOC'}
            </Button>
            <Button
              type="primary"
              size="small"
              icon={<ArrowUpRight size={14} />}
              onClick={openCrm}
            >
              {isEn ? 'Manage deals' : 'Quản lý hợp tác'}
            </Button>
          </div>
        )}
      </div>

      {participatingCreators.length > 0 ? (
        <div className="cdetail-creators-table-wrap">
          <div className="cdetail-creators-table-head" aria-hidden="true">
            <span>{isEn ? 'CREATOR' : 'NHÀ SÁNG TẠO'}</span>
            <span>{isEn ? 'AGREED FEE' : 'MỨC PHÍ ĐÃ CHỐT'}</span>
            <span>{isEn ? 'FOLLOWERS' : 'NGƯỜI THEO DÕI'}</span>
            <span>{isEn ? 'STATUS' : 'TRẠNG THÁI'}</span>
            <span style={{ textAlign: 'right' }}>{isEn ? 'ACTIONS' : 'THAO TÁC'}</span>
          </div>

          <div className="cdetail-creators-ledger">
            {participatingCreators.map((row) => (
              <div key={row.id} className="cdetail-creator-row-card">
                <div className="cdetail-creator-row-identity">
                  <Avatar
                    src={row.avatar || undefined}
                    size={44}
                    className="cdetail-creator-avatar"
                  >
                    {(row.name || 'K').slice(0, 1).toUpperCase()}
                  </Avatar>
                  <div className="cdetail-creator-identity">
                    <div className="cdetail-creator-name-line">
                      <span className="cdetail-creator-name" title={row.name}>
                        {row.name}
                      </span>
                      <PlatformBrandChip platform={row.platform || 'TIKTOK'} />
                    </div>
                    <div className="cdetail-creator-handle">
                      {row.username ? (row.username.startsWith('@') ? row.username : `@${row.username}`) : (isEn ? 'No @username yet' : 'Chưa có @username')}
                    </div>
                  </div>
                </div>

                <div className="cdetail-creator-fee im-tabular">{row.fee}</div>
                <div className="cdetail-creator-followers im-tabular">{row.followers}</div>

                <div className="cdetail-creator-status-row">
                  <Tag color={row.stageColor || 'blue'} style={{ margin: 0, borderRadius: 999 }}>
                    {row.stageText}
                  </Tag>
                  <Tag color="purple" style={{ margin: 0, borderRadius: 999 }}>
                    {row.deliverableStatus}
                  </Tag>
                </div>

                <div className="cdetail-creator-row-actions">
                  <button
                    type="button"
                    className="cdetail-creator-btn-primary"
                    onClick={openCrm}
                  >
                    <span>{isEn ? 'View collaboration' : 'Xem chi tiết'}</span>
                    <ArrowUpRight size={14} />
                  </button>
                  <button
                    type="button"
                    className="cdetail-creator-btn-ghost"
                    onClick={() => openCreatorProfile(row.id)}
                    title={isEn ? 'View creator profile' : 'Xem hồ sơ nhà sáng tạo'}
                  >
                    <Users size={14} />
                    <span>{isEn ? 'Profile' : 'Hồ sơ'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={isEn ? 'No creators participating in this campaign yet' : 'Chưa có nhà sáng tạo nào tham gia chiến dịch này'}
        >
          <Button
            type="primary"
            icon={<Search size={14} />}
            onClick={() => {
              rememberCampaign(resolvedId);
              navigate(`/discovery?campaignId=${resolvedId}`);
            }}
          >
            {isEn ? 'Find matching creators' : 'Tìm nhà sáng tạo phù hợp'}
          </Button>
        </Empty>
      )}
    </div>
  );
};
