import { useState, type ReactNode } from 'react';
import { Button, InputNumber } from 'antd';
import { useTranslation } from 'react-i18next';

interface Props {
  budgetTotal: number;
  setBudgetTotal: (value: number) => void;
  isAiAutofilled: boolean;
  children: ReactNode;
}

export const CreateCampaignStep3 = ({
  budgetTotal,
  setBudgetTotal,
  isAiAutofilled,
  children,
}: Props) => {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const [budgetInputError, setBudgetInputError] = useState<string>('');

  return (
  <div className={`ccreate-card ${isAiAutofilled ? 'ai-highlight-card' : ''}`}>
    <div className="ccreate-card-header">
      <div className="ccreate-card-badge">3</div>
      <div>
        <div className="ccreate-card-title">{isEn ? 'Budget & Timeline' : 'Ngân sách & thời gian'}</div>
        <div className="ccreate-card-subtitle">
          {isEn
            ? 'Set the estimated budget and campaign execution schedule.'
            : 'Thiết lập ngân sách dự kiến và khung thời gian triển khai chiến dịch.'}
        </div>
      </div>
    </div>

    <label className="ccreate-field-label" htmlFor="campaign-total-budget">
      {isEn ? 'Total Estimated Budget (VND)' : 'Tổng ngân sách dự kiến (VND)'} <span className="req">*</span>
    </label>
    <InputNumber<number>
      id="campaign-total-budget"
      max={Number.MAX_SAFE_INTEGER}
      precision={0}
      controls={false}
      status={budgetInputError ? 'error' : undefined}
      value={budgetTotal > 0 ? budgetTotal : null}
      placeholder={isEn ? 'Enter total budget' : 'Nhập tổng ngân sách'}
      onChange={(value) => {
        if (value == null || Number.isNaN(value)) {
          setBudgetInputError('');
          setBudgetTotal(0);
          return;
        }
        if (!Number.isSafeInteger(value) || value <= 0) {
          setBudgetInputError(isEn ? 'Budget must be a positive integer greater than 0.' : 'Ngân sách phải là số nguyên lớn hơn 0.');
          setBudgetTotal(0);
          return;
        }
        setBudgetInputError('');
        setBudgetTotal(value);
      }}
      formatter={(value) => (value == null ? '' : `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.'))}
      parser={(value) => Number((value ?? '').replace(/\./g, ''))}
      suffix="₫"
      style={{ width: '100%' }}
    />
    {budgetInputError && (
      <div role="alert" style={{ color: '#cf1322', fontSize: 12, marginTop: 6 }}>
        {budgetInputError}
      </div>
    )}
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
      <span className="ad-note">{isEn ? 'Quick select:' : 'Chọn nhanh:'}</span>
      {[5_000_000, 10_000_000, 20_000_000, 50_000_000].map((value) => (
        <Button
          key={value}
          size="small"
          type={budgetTotal === value ? 'primary' : 'default'}
          aria-pressed={budgetTotal === value}
          onClick={() => {
            setBudgetInputError('');
            setBudgetTotal(value);
          }}
        >
          {isEn ? `${value / 1_000_000}M VND` : `${value / 1_000_000} triệu`}
        </Button>
      ))}
    </div>

    {children}
  </div>
  );
};

export default CreateCampaignStep3;
