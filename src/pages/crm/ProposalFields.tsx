import { types, label } from './kpis';
import { DeleteOutlined } from '@ant-design/icons';
import { wf } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { Button, Form, Input, InputNumber, Select } from 'antd';
import type { FormInstance } from 'antd';
import dayjs from 'dayjs';
import { FormDateTimePicker } from '../../components/common/FormDatePickers';
import type { Deal } from '../../services/api/dealService';
import type { ProposalForm } from './proposalForm';
import ProposalNumberInput from './ProposalNumberInput';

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
  const { i18n } = useTranslation('outreach');
  const en = i18n.language.startsWith('en');
  const metrics = Form.useWatch('kpis', form) ?? initialValues.kpis ?? [];
  const current = deal.lastSentProposal ?? deal.proposal;
  const previous = deal.previousSentProposal;
  const mark = (changed: boolean) => current && previous && changed ? 'proposal-changed' : undefined;
  const unitMark = (index: number, key: keyof NonNullable<typeof current>['deliverables'][number]) =>
    mark(JSON.stringify(current?.deliverables[index]?.[key]) !== JSON.stringify(previous?.deliverables[index]?.[key]));
  return (<Form scrollToFirstError={{ block: 'center', focus: true }} form={form} layout="vertical" initialValues={initialValues} disabled={!mutable || busy} onValuesChange={onDirty} onFinish={onFinish}>
      <div className="contact-step-block">
        <div className="contact-step-head"><h4>{wf('feeKPICommitment')}</h4></div>
        <div>
          <div><Form.Item className={mark(current?.fee !== previous?.fee)} name="fee" validateStatus={feeWarning ? "error" : undefined} help={feeWarning ? <span role="alert">{feeWarning}</span> : undefined} label={wf('totalFeeVND')} rules={[{ required: true, message: wf('pleaseEnterTheTotalFee') }, { type: 'number', min: 1, message: wf('feeInvalid') }]}><ProposalNumberInput suffix="₫" /></Form.Item>
          </div>
          <Form.List name="kpis">{(fields,{add,remove}) => <>
            <div className="contact-step-head">
              <strong>{wf('kpiCommitment')} ({fields.length}/5)</strong>
              {mutable && <Button disabled={busy || fields.length >= 5} onClick={() => add({type:types.find(t => !metrics.some(k => k?.type === t)),target:null})}>
                {en ? '+ Add KPI' : '+ Thêm KPI'}
              </Button>}
            </div>
            {!fields.length && <small>{wf('noKPICommitment')}</small>}
            {fields.map(({key,name}) => <div key={key} style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr) auto',gap:8,alignItems:'end'}}>
              <Form.Item style={{minWidth:0}} name={[name,'type']} label={en ? 'KPI type' : 'Loại KPI'} rules={[{required:true}]}>
                <Select options={types.map(type => ({value:type,label:label(type),disabled:metrics.some((k,i) => i !== name && k?.type === type)}))} />
              </Form.Item>
              <Form.Item style={{minWidth:0}} name={[name,'target']} label={wf('kpiTarget')} rules={[{required:true,type:'integer',min:1,message:wf('selectAKPIAndEnterAPositive')}]}>
                <ProposalNumberInput onKeyDown={event => { if (['.',',','-'].includes(event.key)) event.preventDefault(); }}
                  onPaste={event => { if (!/^(?:[0-9]+|[0-9]{1,3}(?:[.,][0-9]{3})+)$/.test(event.clipboardData.getData('text').trim())) event.preventDefault(); }} />
              </Form.Item>
              {mutable && <Form.Item><Button danger type="text" aria-label={(en ? 'Remove KPI ' : 'Xóa KPI ') + (name+1)} icon={<DeleteOutlined />} onClick={() => remove(name)} /></Form.Item>}
            </div>)}
          </>}</Form.List>
        </div>
        <p className="contact-kpi-hint">{en ? 'Targets apply to the combined results of all deliverables.' : 'KPI được tính trên tổng các ấn phẩm bàn giao.'}</p>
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
