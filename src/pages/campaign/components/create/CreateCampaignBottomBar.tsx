import React, { useLayoutEffect, useRef } from 'react';
import { Space, Button } from 'antd';
import {
  EyeOutlined,
  LeftOutlined,
  RightOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

interface CreateCampaignBottomBarProps {
  isEditMode: boolean;
  resolvedCampaignId: string | null;
  currentStep: number;
  handlePrevStep: () => void;
  handleNextStep: () => void;
  handleUpdateCampaign: () => void;
  handleSaveDraft: () => void;
  onPreview: () => void;
  isSubmitting: boolean;
  isSavingDraft: boolean;
}

export const CreateCampaignBottomBar: React.FC<CreateCampaignBottomBarProps> = ({
  isEditMode,
  resolvedCampaignId,
  currentStep,
  handlePrevStep,
  handleNextStep,
  handleUpdateCampaign,
  handleSaveDraft,
  onPreview,
  isSubmitting,
  isSavingDraft,
}) => {
  const navigate = useNavigate();
  const barRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const updateHeight = () => {
      const distanceFromViewportBottom = window.innerHeight - bar.getBoundingClientRect().top;
      document.documentElement.style.setProperty('--ccreate-actions-top-offset', `${Math.max(0, distanceFromViewportBottom)}px`);
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(bar);
    window.addEventListener('resize', updateHeight);
    document.addEventListener('scroll', updateHeight, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateHeight);
      document.removeEventListener('scroll', updateHeight, true);
      document.documentElement.style.removeProperty('--ccreate-actions-top-offset');
    };
  }, []);

  return (
    <div ref={barRef} className="ccreate-bottom-actions">
      <Button
        type="text"
        onClick={() => navigate(isEditMode && resolvedCampaignId ? `/campaigns/${resolvedCampaignId}` : '/campaigns')}
        className="ccreate-btn-cancel"
      >
        {isEditMode ? '✕ Hủy & Quay lại' : '✕ Hủy'}
      </Button>

      <Space size={12} wrap>
        <Button icon={<EyeOutlined />} onClick={onPreview} disabled={isSubmitting}>
          Xem trước
        </Button>
        {/* Ở Edit Mode: Luôn có nút Lưu thay đổi tức thì */}
        <Button icon={<SaveOutlined />} onClick={isEditMode ? handleUpdateCampaign : handleSaveDraft} loading={isSavingDraft} disabled={isSubmitting}>Lưu bản nháp</Button>
        {currentStep > 1 && <Button icon={<LeftOutlined />} onClick={handlePrevStep}>Quay lại</Button>}
        <Button type="primary" className="ccreate-btn-next" onClick={handleNextStep} loading={isSubmitting} disabled={isSavingDraft}>
          {currentStep === 3 ? 'Sẵn sàng khám phá' : 'Lưu và tiếp tục'}<RightOutlined />
        </Button>
      </Space>
    </div>
  );
};

export default CreateCampaignBottomBar;

