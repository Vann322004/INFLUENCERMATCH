import React from 'react';
import { useTranslation } from 'react-i18next';

interface CreateCampaignStepperProps {
  currentStep: number;
  onStepClick: (step: number) => void;
}

export const CreateCampaignStepper: React.FC<CreateCampaignStepperProps> = ({
  currentStep,
  onStepClick,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');

  return (
    <div className="ccreate-stepper-card">
      <div className="ccreate-stepper-grid">
        {/* Step 1 */}
        <div
          className={`ccreate-step-item ${currentStep === 1 ? 'active' : currentStep > 1 ? 'completed' : ''}`}
          onClick={() => onStepClick(1)}
        >
          <div className="ccreate-step-num">1</div>
          <div className="ccreate-step-info">
            <span className="ccreate-step-title">{isEn ? 'Info & Objectives' : 'Thông tin & Mục tiêu'}</span>
            <span className="ccreate-step-desc">{isEn ? 'Campaign name, product' : 'Tên chiến dịch, sản phẩm'}</span>
          </div>
        </div>

        <div className={`ccreate-stepper-connector ${currentStep >= 2 ? 'active' : ''}`} />

        {/* Step 2 */}
        <div
          className={`ccreate-step-item ${currentStep === 2 ? 'active' : currentStep > 2 ? 'completed' : ''}`}
          onClick={() => onStepClick(2)}
        >
          <div className="ccreate-step-num">2</div>
          <div className="ccreate-step-info">
            <span className="ccreate-step-title">{isEn ? 'Creator Requirements' : 'Yêu cầu Nhà sáng tạo'}</span>
            <span className="ccreate-step-desc">{isEn ? 'Audience, brief, criteria' : 'Đối tượng, nội dung, tiêu chí'}</span>
          </div>
        </div>

        <div className={`ccreate-stepper-connector ${currentStep >= 3 ? 'active' : ''}`} />

        {/* Step 3 */}
        <div
          className={`ccreate-step-item ${currentStep === 3 ? 'active' : ''}`}
          onClick={() => onStepClick(3)}
        >
          <div className="ccreate-step-num">3</div>
          <div className="ccreate-step-info">
            <span className="ccreate-step-title">{isEn ? 'Metrics & Budget' : 'Chỉ số & Ngân sách'}</span>
            <span className="ccreate-step-desc">{isEn ? 'Budget, timeline' : 'Ngân sách, thời gian'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateCampaignStepper;

