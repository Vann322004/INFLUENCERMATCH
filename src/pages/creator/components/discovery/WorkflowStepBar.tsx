import { Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { campaignPath } from '../../../../services/campaignContext';

export type WorkflowFlowStep = 'discovery' | 'shortlist' | 'recommendation';

interface WorkflowStepBarProps {
  selectedCampaignId: string | null;
  currentStep?: WorkflowFlowStep;
  shortlistCount?: number | null;
  targetCreatorCount?: number | null;
}

const STEP_ORDER: WorkflowFlowStep[] = ['discovery', 'shortlist', 'recommendation'];

export default function WorkflowStepBar({
  selectedCampaignId,
  currentStep = 'discovery',
  shortlistCount,
  targetCreatorCount,
}: WorkflowStepBarProps) {
  const navigate = useNavigate();
  const id = selectedCampaignId || '';
  const activeIdx = STEP_ORDER.indexOf(currentStep);

  const shortlistCountLabel =
    shortlistCount != null
      ? targetCreatorCount != null && targetCreatorCount > 0
        ? `${shortlistCount}/${targetCreatorCount} kênh`
        : `${shortlistCount} kênh`
      : null;

  const isShortlistTargetMet =
    shortlistCount != null &&
    targetCreatorCount != null &&
    targetCreatorCount > 0 &&
    shortlistCount >= targetCreatorCount;

  const steps: {
    key: WorkflowFlowStep;
    index: number;
    label: string;
    disabled: boolean;
    onClick: () => void;
    badge?: string | null;
    badgeSuccess?: boolean;
  }[] = [
    {
      key: 'discovery',
      index: 1,
      label: 'Khám phá',
      disabled: false,
      onClick: () => navigate(id ? campaignPath('/discovery', id) : '/discovery'),
    },
    {
      key: 'shortlist',
      index: 2,
      label: 'Chọn lọc',
      disabled: !id,
      badge: shortlistCountLabel,
      badgeSuccess: isShortlistTargetMet,
      onClick: () => navigate(campaignPath('/creators/shortlist', id)),
    },
    {
      key: 'recommendation',
      index: 3,
      label: 'Đánh giá AI',
      disabled: !id,
      onClick: () =>
        navigate(campaignPath('/campaign-management', id, { tab: 'recommendation' })),
    },
  ];

  return (
    <nav className="cflow-stepper" aria-label="Tiến trình chọn nhà sáng tạo">
      {steps.map((step, idx) => {
        const isDone = idx < activeIdx;
        const isActive = idx === activeIdx;
        return (
          <div key={step.key} className="cflow-stepper-group">
            <button
              type="button"
              disabled={step.disabled}
              onClick={step.onClick}
              className={`cflow-step-btn ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}`}
            >
              <span className="cflow-step-dot">
                {isDone ? <Check size={12} strokeWidth={3} /> : step.index}
              </span>
              <span className="cflow-step-label">{step.label}</span>
              {step.badge && (
                <span className={`cflow-step-count ${step.badgeSuccess ? 'is-success' : ''}`}>
                  {step.badge}
                </span>
              )}
            </button>
            {idx < steps.length - 1 && (
              <span
                className={`cflow-step-connector ${idx < activeIdx ? 'is-done' : ''}`}
                aria-hidden="true"
              />
            )}
          </div>
        );
      })}
    </nav>
  );
}
