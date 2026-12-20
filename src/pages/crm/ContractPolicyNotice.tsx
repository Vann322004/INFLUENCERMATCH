import { wf } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { InfoCircleOutlined } from '@ant-design/icons';

export default function ContractPolicyNotice() {
  useTranslation('outreach');
  return (
    <details className="contact-history-card contact-policy-notice">
      <summary className="contact-history-head" style={{ cursor: 'pointer', listStyle: 'none' }}>
        <span className="contact-history-title">
          <InfoCircleOutlined /> {wf('defaultContractPolicy')}
        </span>
        <span className="contact-history-toggle">{wf('viewDetails')}</span>
      </summary>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12, color: '#475569', lineHeight: 1.55 }}>
        <li><strong>{wf('contentFeedbackDeadline')}</strong> {wf('businessDays')}</li>
        <li><strong>{wf('directPaymentDeadline')}</strong> {wf('businessDaysAfterAcceptanceAndReceiptOf')}</li>
        <li><strong>{wf('timeToRemedyBreaches')}</strong> {wf('businessDays')}</li>
        <li><strong>{wf('organicContentRights')}</strong> {wf('nonExclusiveForMonthsAfterFullPayment')}</li>
        <li><strong>KPI:</strong> {wf('performanceTargetsAreNotGuaranteedAcceptanceAnd')}</li>
        <li><strong>{wf('influencermatchSRole')}</strong> {wf('technologyIntermediaryOnlyNoEscrowDisbursementOr')}</li>
      </ul>
      <p style={{ margin: '6px 0 0', fontSize: 11, color: '#64748b' }}>
        {wf('readTheFullPDFBeforeSigningThis')}
      </p>
    </details>
  );
}
