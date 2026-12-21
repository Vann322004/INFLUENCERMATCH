import React from 'react';
import { Input, Button, Spin, Popover } from 'antd';
import { RotateCcw } from 'lucide-react';
import { ThunderboltFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { AI_SAMPLE_PROMPTS } from './createCampaignConstants';

interface CreateCampaignAiHeroProps {
  aiPrompt: string;
  setAiPrompt: (val: string) => void;
  isAiLoading: boolean;
  onAiSuggest: (overridePrompt?: string) => void;
  isAiAutofilled?: boolean;
  aiFilledFields?: string[];
  canUndoAi?: boolean;
  onUndoAi?: () => void;
}

export const CreateCampaignAiHero: React.FC<CreateCampaignAiHeroProps> = ({
  aiPrompt,
  setAiPrompt,
  isAiLoading,
  onAiSuggest,
  isAiAutofilled = false,
  aiFilledFields = [],
  canUndoAi = false,
  onUndoAi,
}) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');

  return (
    <div className="ccreate-ai-hero-card">
      <div className="ccreate-ai-hero-header">
        <div className="ccreate-ai-hero-title-group">
          <div className="ccreate-ai-hero-icon">
            <ThunderboltFilled />
          </div>
          <div>
            <span className="ccreate-ai-hero-title">{isEn ? 'AI Campaign Assistant' : 'Trợ lý AI Chiến dịch'}</span>
            <span className="ccreate-ai-hero-sub" style={{ marginLeft: 8 }}>
              {isEn ? 'Describe your idea to get campaign suggestions' : 'Mô tả ý tưởng để nhận đề xuất cho chiến dịch'}
            </span>
          </div>
        </div>
      </div>

      {/* AI Input Row */}
      <div className="ccreate-ai-input-wrap">
        <Input
          aria-label={isEn ? 'Describe campaign for AI' : 'Mô tả chiến dịch cho AI'}
          disabled={isAiLoading}
          maxLength={1000}
          value={aiPrompt}
          onChange={(e) => setAiPrompt(e.target.value)}
          placeholder={isEn
            ? 'Promote [product] to [audience], goal [objective], budget [amount]…'
            : 'Quảng bá [sản phẩm] cho [khách hàng], mục tiêu [mục tiêu], ngân sách [số tiền]…'}
          className="ccreate-ai-input-field"
        />
        <Button
          type="primary"
          icon={<ThunderboltFilled />}
          loading={isAiLoading}
          onClick={() => onAiSuggest()}
          className="ccreate-ai-action-btn"
        >
          {isEn ? 'AI Autofill' : 'AI Tự động điền'}
        </Button>
      </div>

      {/* Sample Prompt Chips */}
      <div className="ccreate-ai-samples-strip">
        <button type="button" className="ccreate-ai-sample-chip" disabled={isAiLoading}
          onClick={() => setAiPrompt(isEn
            ? 'Promote oil-control sunscreen under 200,000 VND for students, brand awareness goal on TikTok, total budget 15 million VND, collaborate with 3 creators for 3 review videos over 4 weeks. Emphasize natural finish, no medical claims.'
            : 'Quảng bá kem chống nắng kiềm dầu giá dưới 200.000đ cho sinh viên, mục tiêu tăng nhận diện trên TikTok, tổng ngân sách 15 triệu đồng, hợp tác với 3 nhà sáng tạo để thực hiện tổng cộng 3 video đánh giá trong 4 tuần. Nhấn mạnh lớp nền tự nhiên, không cam kết điều trị da.')}>
          {isEn ? 'Sunscreen for students' : 'Kem chống nắng cho sinh viên'}
        </button>
        {AI_SAMPLE_PROMPTS.map((item, idx) => (
          <Popover key={idx} trigger="click" placement="bottomLeft" title={isEn ? 'Prompt template' : 'Cấu trúc một câu mô tả'}
            content={<p style={{ width: 'min(320px, calc(100vw - 64px))', margin: 0, lineHeight: 1.6 }}>{isEn ? item.promptEn : item.prompt}</p>}>
          <button
            type="button"
            key={idx}
            className="ccreate-ai-sample-chip"
            disabled={isAiLoading}
          >
            {isEn ? item.labelEn : item.label}
          </button>
          </Popover>
        ))}
      </div>

      {/* AI Processing Spin Indicator */}
      {isAiLoading && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            background: 'rgba(237, 233, 254, 0.7)',
            border: '1px dashed #A78BFA',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <Spin size="small" />
          <span style={{ fontSize: 12.5, color: '#6D28D9', fontWeight: 600 }}>
            {isEn
              ? 'AI Assistant is analyzing your prompt and filling campaign fields...'
              : 'Trợ lý AI đang phân tích yêu cầu và tự động điền các thông số vào từng bước...'}
          </span>
        </div>
      )}

      {/* AI Autofill Summary + Quick Undo */}
      {!isAiLoading && isAiAutofilled && (
        <div className="ccreate-ai-summary-bar" role="status">
          <div className="ccreate-ai-summary-copy">
            <strong>
              {isEn
                ? `✨ AI pre-filled ${aiFilledFields.length > 0 ? `${aiFilledFields.length} fields` : 'campaign details'}`
                : `✨ AI đã điền sẵn ${aiFilledFields.length > 0 ? `${aiFilledFields.length} mục` : 'thông tin'}`}
            </strong>
            {aiFilledFields.length > 0 && (
              <span>: {aiFilledFields.slice(0, 6).join(', ')}{aiFilledFields.length > 6 ? ` (+${aiFilledFields.length - 6})` : ''}</span>
            )}
          </div>
          {canUndoAi && onUndoAi && (
            <Button size="small" icon={<RotateCcw size={13} />} onClick={onUndoAi}>
              {isEn ? 'Undo AI' : 'Hoàn tác AI'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default CreateCampaignAiHero;

