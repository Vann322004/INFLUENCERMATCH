import React from 'react';
import { Button, Tag } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getStatusBadge } from './createCampaignConstants';

interface CreateCampaignHeaderProps {
  isEditMode: boolean;
  resolvedCampaignId: string | null;
  campaignStatus: string;
  campaignName: string;
}

export const CreateCampaignHeader: React.FC<CreateCampaignHeaderProps> = ({
  isEditMode,
  resolvedCampaignId,
  campaignStatus,
  campaignName,
}) => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const badge = getStatusBadge(campaignStatus, isEn);

  return (
    <div className="ccreate-header">
      <div className="ccreate-title-wrap">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
          {isEditMode && (
            <Button
              type="text"
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate(resolvedCampaignId ? `/campaigns/${resolvedCampaignId}` : '/campaigns')}
              style={{ padding: '4px 8px', borderRadius: 8, color: '#6D28D9', fontWeight: 600, fontSize: 13 }}
            >
              {isEn ? 'Back to details' : 'Quay lại chi tiết'}
            </Button>
          )}
          <h1 style={{ margin: 0 }}>
            {isEditMode
              ? (isEn ? 'Edit campaign' : 'Chỉnh sửa thông tin chiến dịch')
              : (isEn ? 'Create new campaign' : 'Tạo chiến dịch mới')}
          </h1>
          {isEditMode && (
            <Tag
              style={{
                backgroundColor: badge.bg,
                borderColor: badge.border,
                color: badge.color,
                fontWeight: 700,
                fontSize: 12,
                padding: '2px 10px',
                borderRadius: 8,
              }}
            >
              {badge.label}
            </Tag>
          )}
        </div>
        <p>
          {isEditMode
            ? (isEn
                ? `Update strategy, objectives, and budget for campaign: ${campaignName}`
                : `Cập nhật thông số chiến lược, mục tiêu và ngân sách cho chiến dịch: ${campaignName}`)
            : (isEn
                ? 'Set up your campaign details so AI can suggest strategy, target audience, and optimize execution.'
                : 'Thiết lập thông tin chiến dịch để AI gợi ý chiến lược, đối tượng và tối ưu hóa hiệu quả thực thi.')}
        </p>
      </div>
    </div>
  );
};

export default CreateCampaignHeader;

