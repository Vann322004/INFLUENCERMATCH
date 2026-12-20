import { wf, workflowLocale } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { Button, Form, Input, InputNumber, Select } from 'antd';
import type { FormInstance } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { FormDateTimePicker } from '../../components/common/FormDatePickers';
import type { Deal } from '../../services/api/dealService';
import type { ProposalForm } from './proposalForm';
const numberFormat = {
  formatter: (value?: number | string) => value == null ? '' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, workflowLocale() === 'en-US' ? ',' : '.'),
  parser: (value?: string) => (value ?? '').replace(/[.,]/g, ''),
};

export default function ProposalFields({ form, deal, initialValues, mutable, busy, onDirty, onFinish, feeWarning }: {
  form: FormInstance<ProposalForm>;
  deal: Deal;
  initialValues: Partial<ProposalForm>;
  mutable: boolean;
  busy: boolean;
  onDirty: () => void;
  onFinish: (values: ProposalForm) => void;
  compose?: boolean;
  feeWarning?: string;
}) {
  useTranslation('outreach');
  const current = deal.lastSentProposal ?? deal.proposal;
  const previous = deal.previousSentProposal;
  const mark = (changed: boolean) => current && previous && changed ? 'proposal-changed' : undefined;
  const unitMark = (index: number, key: keyof NonNullable<typeof current>['deliverables'][number]) =>
    mark(JSON.stringify(current?.deliverables[index]?.[key]) !== JSON.stringify(previous?.deliverables[index]?.[key]));
  return (<Form scrollToFirstError={{ block: 'center', focus: true }} form={form} layout="vertical" initialValues={initialValues} disabled={!mutable || busy} onValuesChange={onDirty} onFinish={onFinish}>
      <div className="contact-step-block">
        <div className="contact-step-head"><h4>{wf('feeKPICommitment')}</h4></div>
        <div className="contact-form-grid-3">
          <Form.Item className={mark(current?.fee !== previous?.fee)} name="fee" validateStatus={feeWarning ? "error" : undefined} help={feeWarning ? <span role="alert">{feeWarning}</span> : undefined} label={wf('totalFeeVND')} rules={[{ required: true, message: wf('pleaseEnterTheTotalFee') }, { type: 'number', min: 1, message: wf('feeInvalid') }]}><InputNumber<number | string> max={Number.MAX_SAFE_INTEGER} precision={0} controls={false} suffix="₫" style={{ width: '100%' }} {...numberFormat} /></Form.Item>
          <Form.Item className={mark(current?.kpiType !== previous?.kpiType)} name="kpiType" label={wf('kpiCommitment')}>
            <Select allowClear placeholder={wf('noKPICommitment')} onChange={value => { if (!value) form.setFieldValue('kpiTarget', null); }} options={[
              { value: 'VIEWS', label: wf('views') },
              { value: 'CLICKS', label: wf('clicks') },
              { value: 'LIKES', label: wf('likes') },
              { value: 'COMMENTS', label: wf('comments') },
              { value: 'SHARES', label: wf('shares') },
            ]} />
          </Form.Item>
          <Form.Item className={mark(current?.kpiTarget !== previous?.kpiTarget)} name="kpiTarget" label={wf('kpiTarget')} dependencies={['kpiType']} rules={[({ getFieldValue }) => ({
            validator(_, value) {
              const type = getFieldValue('kpiType');
              if (!type && value == null) return Promise.resolve();
              if (type && Number.isSafeInteger(value) && value > 0) return Promise.resolve();
              return Promise.reject(new Error(wf('selectAKPIAndEnterAPositive')));
            },
          })]}>
            <InputNumber<number | string> {...numberFormat} min={1} max={Number.MAX_SAFE_INTEGER} precision={0} controls={false} style={{ width: '100%' }} />
          </Form.Item>
        </div>
        <p className="contact-kpi-hint">{wf('kpisBecomeBindingOnConfirmationLeaveBlank')}</p>
      </div>

      <div className="contact-step-block">
        <Form.List name="units">{(fields, { add, remove }) => <>
          <div className="contact-step-head">
            <h4>{wf('deliverablesLabel540')}</h4>
            {mutable && <Button size="small" disabled={busy || fields.length >= 100} onClick={() => add({ quantity: 1, maxRevisionRounds: 1 })}>{wf('addItem')}</Button>}
          </div>
          {fields.map(field => <div className="contact-proposal-unit" key={field.key}>
            <div className="contact-form-grid">
              <Form.Item className={unitMark(field.name, 'creatorId')} name={[field.name, 'creatorId']} label={wf('channel')} rules={[{ required: true }]}><Select options={deal.channels.map(channel => ({ value: channel.creatorId, label: `${channel.platform} · @${channel.username}` }))} /></Form.Item>
              <Form.Item className={unitMark(field.name, 'contentType')} name={[field.name, 'contentType']} label={wf('contentFormat')} rules={[{ required: true, whitespace: true }]}><Input maxLength={100} placeholder={wf('exampleReviewVideo')} /></Form.Item>
            </div>
            <div className="contact-form-grid-unit-meta">
              <Form.Item className={unitMark(field.name, 'quantity')} name={[field.name, 'quantity']} label={wf('quantity')} rules={[{ required: true }]}><InputNumber min={1} max={100} precision={0} style={{ width: '100%' }} /></Form.Item>
              <Form.Item
                className={unitMark(field.name, 'dueAt')} name={[field.name, 'dueAt']}
                label={wf('deliveryDeadline')}
                rules={[
                  { required: true, message: wf('chooseADeadline') },
                  {
                    validator: (_, value: string | undefined) => {
                      if (!value) return Promise.resolve();
                      const parsed = dayjs(value);
                      if (!parsed.isValid()) return Promise.reject(new Error(wf('invalidDeadline')));
                      if (parsed.isBefore(dayjs().subtract(1, 'minute'))) {
                        return Promise.reject(new Error(wf('deadlineCannotBeInThePast')));
                      }
                      return Promise.resolve();
                    },
                  },
                ]}
              >
                <FormDateTimePicker mode="future" placeholder={wf('selectDateTime')} />
              </Form.Item>
              <Form.Item className={unitMark(field.name, 'maxRevisionRounds')} name={[field.name, 'maxRevisionRounds']} label={wf('revisionRounds')} rules={[{ required: true }]}><InputNumber min={0} max={10} precision={0} style={{ width: '100%' }} /></Form.Item>
            </div>
            <Form.Item className={unitMark(field.name, 'acceptanceChecklist')} name={[field.name, 'checklist']} label={wf('reviewCriteriaOnePerLine')} rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={3} maxLength={25049} placeholder={wf('showTheProductClearlyMentionTheCorrect')} /></Form.Item>
            {mutable && fields.length > 1 && <div className="contact-unit-remove"><Button type="text" size="small" danger disabled={busy} onClick={() => remove(field.name)}>{wf('removeItem')}</Button></div>}
          </div>)}
        </>}</Form.List>
      </div>

      <div className="contact-step-block">
        <div className="contact-step-head"><h4>{wf('collaborationTerms')}</h4></div>
        <Form.Item className={mark(current?.terms !== previous?.terms)} name="terms" rules={[{ required: true, whitespace: true, message: wf('enterCollaborationTerms') }]}><Input.TextArea aria-label={wf('collaborationTermsLabel555')} rows={mutable ? 3 : 4} maxLength={4000} placeholder={wf('scopePaymentUsageRights')} /></Form.Item>
      </div>
    </Form>); }
