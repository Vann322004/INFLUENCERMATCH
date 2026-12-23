import { Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Select, message } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../services/apiClient';
import { campaignHistoryService } from '../../services/api/campaignHistoryService';
import { campaignService } from '../../services/api/campaignService';
import { rememberCampaign } from '../../services/campaignContext';
import { CreateCampaignPreviewModal } from '../campaign/components/create/CreateCampaignPreviewModal';
import '../campaign/CreateCampaignPage.css';
import { historyPlatforms, type BriefPreview, type DuplicateBriefRequest, type HistoryBrief } from '../../types/api/campaignHistory.types';
import { BriefFacts } from './HistoryFacts';
import { HistoryReadState, problem, provenanceLabel, useHistoryRead } from './historyView';
import {
  disableDateBeforeTodayOrStart,
  disablePastDate,
  FUTURE_DATE_PRESETS,
} from '../../components/common/FormDatePickers';

type EditableFields = 'name' | 'totalBudget' | 'creatorFeeMin' | 'creatorFeeMax'
  | 'creatorMode' | 'targetCreatorCount' | 'deliverables';
type DraftForm = Partial<Pick<HistoryBrief, EditableFields>> & { startDate?: Dayjs | null; endDate?: Dayjs | null };
type Submission = { key: string; payload: DuplicateBriefRequest };

const editableFields = ['name', 'startDate', 'endDate', 'totalBudget', 'creatorFeeMin', 'creatorFeeMax',
  'creatorMode', 'targetCreatorCount', 'deliverables'] as const satisfies readonly (keyof DraftForm)[];
const readOnlyFields: (keyof HistoryBrief)[] = ['productService', 'objective', 'brief', 'targetAudiences',
  'contentType', 'platforms', 'niches', 'locations', 'followerMin', 'followerMax'];
const warnings: Record<string, string> = {
  LEGACY_BUDGET_NOT_CONVERTED: 'Khoảng ngân sách cũ chưa xác định là tổng ngân sách hay phí mỗi nhà sáng tạo. Hãy nhập lại nếu cần.',
  SOURCE_FIELDS_MISSING: 'Brief nguồn còn thiếu một số dữ liệu. Bạn có thể bổ sung sau khi tạo bản nháp.',
  HISTORICAL_CONTEXT_MISSING_CURRENT_RECORD_ONLY: 'Chiến dịch chưa có bản lưu brief. Bản xem trước dùng thông tin hiện tại.',
  CURRENT_DRAFT_NOT_A_HISTORICAL_SNAPSHOT: 'Nguồn là bản nháp hiện tại.',
};
const validName = [{ required: true, whitespace: true, message: 'Nhập tên chiến dịch.' }, { max: 200 }];
const maxCount = 2147483647;

function formValues(draft: HistoryBrief): DraftForm {
  return {
    name: draft.name ?? '', startDate: null, endDate: null, totalBudget: draft.totalBudget,
    creatorFeeMin: draft.creatorFeeMin, creatorFeeMax: draft.creatorFeeMax, creatorMode: draft.creatorMode,
    targetCreatorCount: draft.targetCreatorCount, deliverables: draft.deliverables ?? [],
  };
}

function buildDraft(source: HistoryBrief, form: DraftForm): HistoryBrief {
  return {
    name: form.name?.trim() ?? '', productService: source.productService, objective: source.objective,
    brief: source.brief, targetAudiences: source.targetAudiences, contentType: source.contentType,
    platforms: source.platforms, niches: source.niches, locations: source.locations,
    followerMin: source.followerMin, followerMax: source.followerMax,
    startDate: form.startDate?.format('YYYY-MM-DD') ?? null, endDate: form.endDate?.format('YYYY-MM-DD') ?? null,
    totalBudget: form.totalBudget ?? null, currency: form.totalBudget != null || form.creatorFeeMin != null
      || form.creatorFeeMax != null ? 'VND' : source.currency,
    creatorFeeMin: form.creatorFeeMin ?? null, creatorFeeMax: form.creatorFeeMax ?? null,
    creatorMode: form.creatorMode ?? null, targetCreatorCount: form.targetCreatorCount ?? null,
    deliverables: (form.deliverables ?? []).map(item => ({
      platform: item.platform, contentType: item.contentType.trim(), quantity: item.quantity,
    })),
  };
}

const vndInputProps = {
  min: 0,
  precision: 0,
  controls: false,
  formatter: (val?: string | number) =>
    val != null && val !== ''
      ? String(Math.round(Number(val))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
      : '',
  parser: (val?: string) => {
    const digits = (val || '').replace(/\./g, '').replace(/[^\d]/g, '');
    return digits ? Number(digits) : (undefined as unknown as number);
  },
};

function Editor({ initial, campaignId, contextId, contextVersion, onClose }: {
  initial: BriefPreview; campaignId: string; contextId?: string; contextVersion?: number | null; onClose: () => void;
}) {
  const navigate = useNavigate();
  const [form] = Form.useForm<DraftForm>();
  const watchedStartDate = Form.useWatch('startDate', form);
  const [preview, setPreview] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [sourceStale, setSourceStale] = useState(false);
  const [uncertain, setUncertain] = useState<Submission>();
  const [error, setError] = useState<string>();
  const [confirmPreviewOpen, setConfirmPreviewOpen] = useState(false);
  const [pendingFormValues, setPendingFormValues] = useState<DraftForm | null>(null);
  const [showSourceDetails, setShowSourceDetails] = useState(false);
  const inFlight = useRef(false);
  const afterCreateActionRef = useRef<'draft' | 'ready'>('ready');
  const changed = useRef(new Set<string>());
  const lifetime = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  async function refreshSource(signal: AbortSignal) {
    try {
      const updated = await campaignHistoryService.preview(campaignId, contextId, signal);
      if (signal.aborted) return;
      const fields = formValues(updated.draft);
      form.setFields(editableFields.filter(key => !changed.current.has(key)).map(name => ({ name, value: fields[name] })));
      setPreview(updated);
      setSourceStale(false);
      setNeedsReview(true);
      setError(undefined);
    } catch (cause) {
      if (!signal.aborted) setError(getErrorMessage(cause, 'Không tải được brief nguồn. Vui lòng thử lại.'));
    }
  }

  async function run(action: (signal: AbortSignal) => Promise<void>) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await action(signal);
    } finally {
      inFlight.current = false;
      if (!signal.aborted) setBusy(false);
    }
  }

  async function send(submission: Submission) {
    await run(async signal => {
      setError(undefined);
      try {
        const created = await campaignHistoryService.duplicate(campaignId, submission.payload, submission.key);
        if (signal.aborted) return;
        if (afterCreateActionRef.current === 'ready') {
          try {
            await campaignService.updateStatus(
              created.campaign.id,
              'READY_FOR_DISCOVERY',
              (created.campaign as { campaignRevision?: number }).campaignRevision
            );
            if (signal.aborted) return;
            rememberCampaign(created.campaign.id);
            setConfirmPreviewOpen(false);
            message.success('Đã tạo chiến dịch và sẵn sàng tìm kênh.');
            onClose();
            navigate('/discovery', { state: { campaignId: created.campaign.id } });
          } catch {
            if (signal.aborted) return;
            setConfirmPreviewOpen(false);
            message.warning('Đã tạo bản nháp. Vui lòng bổ sung thông tin còn thiếu để xác nhận.');
            onClose();
            navigate(`/campaigns/${created.campaign.id}/edit`);
          }
          return;
        }
        message.success('Đã tạo bản nháp chiến dịch.');
        navigate(`/campaigns/${created.campaign.id}`);
      } catch (cause) {
        if (signal.aborted) return;
        setConfirmPreviewOpen(false);
        const response = problem(cause);
        if (response.status === 409 && response.data?.code === 'CAMPAIGN_REVISION_CONFLICT') {
          setUncertain(undefined);
          setSourceStale(true);
          await refreshSource(signal);
        } else if (!response.status || response.status >= 500 || response.status === 408) {
          setUncertain(submission);
          setError('Chưa xác nhận được kết quả tạo bản nháp. Hãy thử lại yêu cầu vừa gửi.');
        } else {
          setUncertain(undefined);
          const details = response.data?.fieldErrors ?? response.data?.errors;
          const fieldErrors = Object.entries(details ?? {}).flatMap(([path, messages]) => {
            const name = editableFields.find(field => field === path.replace(/^draft\./, ''));
            return name && Array.isArray(messages) ? [{ name, errors: messages }] : [];
          });
          if (fieldErrors.length) form.setFields(fieldErrors);
          setError(response.data?.code === 'QUOTA_EXCEEDED' ? 'Gói hiện tại đã hết lượt tạo chiến dịch.'
            : getErrorMessage(cause, response.status === 403 ? 'Bạn không có quyền tạo bản nháp từ brief này.'
              : 'Không tạo được bản nháp. Kiểm tra dữ liệu và thử lại.'));
        }
      }
    });
  }

  function executeSubmission(values: DraftForm) {
    if (sourceStale || uncertain || inFlight.current) return;
    const { source, draft } = preview;
    void send({
      key: crypto.randomUUID(),
      payload: {
        expectedSourceRevision: source.sourceRevision, sourceKind: source.sourceKind,
        sourceContextId: source.sourceContextId ?? undefined, draft: buildDraft(draft, values),
      },
    });
  }

  function submit(values: DraftForm) {
    if (sourceStale || uncertain || inFlight.current) return;
    if (afterCreateActionRef.current === 'ready') {
      setPendingFormValues(values);
      setConfirmPreviewOpen(true);
      return;
    }
    executeSubmission(values);
  }

  const confirmDraft = pendingFormValues ? buildDraft(preview.draft, pendingFormValues) : preview.draft;
  const fMin = confirmDraft.followerMin ?? 0;
  const inferredTier = fMin >= 1_000_000 ? 'mega' : fMin >= 100_000 ? 'macro' : fMin >= 10_000 ? 'micro' : 'nano';

  return <>
  <Modal open={!confirmPreviewOpen} centered title="Tạo chiến dịch từ brief cũ" width="min(780px, calc(100vw - 32px))" onCancel={busy ? undefined : onClose}
    styles={{
      body: { maxHeight: 'calc(100dvh - 210px)', overflowY: 'auto', overflowX: 'hidden', padding: '12px 20px' },
    }}
    closable={!busy} mask={{ closable: false }} keyboard={!busy} footer={[
      <Button key="close" onClick={onClose} disabled={busy}>Đóng</Button>,
      ...(!uncertain && !sourceStale ? [
        <Button key="draft" loading={busy} onClick={() => {
          afterCreateActionRef.current = 'draft';
          form.submit();
        }}>{needsReview ? 'Xác nhận và lưu nháp' : 'Lưu bản nháp'}</Button>,
      ] : []),
      <Button key="create" type="primary" loading={busy} onClick={() => {
        if (uncertain) void send(uncertain);
        else if (sourceStale) void run(refreshSource);
        else {
          afterCreateActionRef.current = 'ready';
          form.submit();
        }
      }}>{uncertain ? 'Thử lại yêu cầu' : sourceStale ? 'Tải lại brief nguồn'
        : 'Tạo & Sẵn sàng tìm kênh'}</Button>,
    ]}>
    <div className="history-brief-editor">
      {error && <Alert showIcon type="error" title={error} />}
      {sourceStale && <Alert showIcon type="warning" title="Brief nguồn đã thay đổi." description="Tải lại nguồn để xem các thay đổi trước khi tạo." />}
      {needsReview && <Alert showIcon type="warning" title="Đã tải brief nguồn mới để đối chiếu."
        description="Các trường bạn đã sửa được giữ lại. Kiểm tra dữ liệu từ nguồn mới trước khi xác nhận." />}
      <div className="history-stack">
        <div
          style={{
            background: '#F5F3FF',
            border: '1px solid #DDD6FE',
            borderRadius: 12,
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#6D28D9', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Brief gốc · {preview.source.sourceKind === 'CONTEXT_SNAPSHOT'
                  ? contextVersion != null ? `Phiên bản ${contextVersion}` : contextId ? 'Bản lưu đã chọn' : 'Bản lưu mới nhất'
                  : provenanceLabel(preview.source.sourceKind)}
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: '#0F172A', marginTop: 2 }}>
                {preview.draft.productService || preview.draft.name}
              </div>
            </div>
            <Button
              size="small"
              type="link"
              style={{ paddingInline: 4, fontWeight: 600, color: '#6D28D9' }}
              onClick={() => setShowSourceDetails(prev => !prev)}
            >
              {(showSourceDetails || needsReview) ? 'Thu gọn brief gốc' : 'Xem chi tiết brief gốc'}
            </Button>
          </div>
          {preview.warnings.length > 0 && (
            <div style={{ fontSize: 12, color: '#475569' }}>
              {preview.warnings.map(item => warnings[item] ?? item).join(' · ')}
            </div>
          )}
          {(showSourceDetails || needsReview) && (
            <div style={{ marginTop: 4, paddingTop: 10, borderTop: '1px solid #E9D5FF' }}>
              <BriefFacts brief={preview.draft} fields={needsReview ? undefined : readOnlyFields} />
            </div>
          )}
        </div>
        <Form form={form} layout="vertical" initialValues={formValues(initial.draft)} onFinish={submit}
          disabled={busy || sourceStale || !!uncertain}
          onValuesChange={(values: Partial<DraftForm>) => Object.keys(values).forEach(key => changed.current.add(key))}>
          <div className="history-facts">
            <Form.Item className="history-wide" name="name" label="Tên chiến dịch" rules={validName}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item
              name="startDate"
              label="Ngày bắt đầu"
              rules={[{
                validator: (_, value: Dayjs | null) =>
                  value && value.isBefore(dayjs().startOf('day'), 'day')
                    ? Promise.reject(new Error('Ngày bắt đầu không được chọn ngày trong quá khứ.'))
                    : Promise.resolve(),
              }]}
            >
              <DatePicker
                style={{ width: '100%' }}
                format="DD/MM/YYYY"
                placeholder="Chọn ngày bắt đầu"
                disabledDate={disablePastDate}
                presets={FUTURE_DATE_PRESETS}
                onChange={next => {
                  const currentEnd = form.getFieldValue('endDate') as Dayjs | null | undefined;
                  if (next && currentEnd && currentEnd.isBefore(next, 'day')) {
                    form.setFieldValue('endDate', null);
                  }
                }}
              />
            </Form.Item>
            <Form.Item name="endDate" label="Ngày kết thúc" dependencies={['startDate']} rules={[({ getFieldValue }) => ({
              validator: (_, value: Dayjs | null) => {
                if (!value) return Promise.resolve();
                if (value.isBefore(dayjs().startOf('day'), 'day')) {
                  return Promise.reject(new Error('Ngày kết thúc không được chọn ngày trong quá khứ.'));
                }
                if (getFieldValue('startDate')?.isAfter(value, 'day')) {
                  return Promise.reject(new Error('Ngày kết thúc phải từ ngày bắt đầu trở đi.'));
                }
                return Promise.resolve();
              },
            })]}>
              <DatePicker
                style={{ width: '100%' }}
                format="DD/MM/YYYY"
                placeholder="Chọn ngày kết thúc"
                disabledDate={disableDateBeforeTodayOrStart(watchedStartDate)}
              />
            </Form.Item>
            <Form.Item className="history-wide" name="totalBudget" label="Tổng ngân sách (VND)" rules={[{
              validator: (_, value: number | null) => value == null || value > 0
                ? Promise.resolve() : Promise.reject(new Error('Tổng ngân sách phải lớn hơn 0.')),
            }]}><InputNumber {...vndInputProps} /></Form.Item>
            <Form.Item name="creatorFeeMin" label="Phí tối thiểu mỗi nhà sáng tạo (VND)" rules={[{ type: 'number', min: 0 }]}>
              <InputNumber {...vndInputProps} />
            </Form.Item>
            <Form.Item name="creatorFeeMax" label="Phí tối đa mỗi nhà sáng tạo (VND)" dependencies={['creatorFeeMin']} rules={[
              { type: 'number', min: 0 }, ({ getFieldValue }) => ({
                validator: (_, value: number | null) => value == null || getFieldValue('creatorFeeMin') == null || value >= getFieldValue('creatorFeeMin')
                  ? Promise.resolve() : Promise.reject(new Error('Phí tối đa phải từ phí tối thiểu trở lên.')),
              }),
            ]}><InputNumber {...vndInputProps} /></Form.Item>
            <Form.Item name="creatorMode" label="Chế độ hợp tác">
              <Select allowClear options={[{ value: 'SINGLE', label: 'Một nhà sáng tạo' }, { value: 'MULTI', label: 'Nhiều nhà sáng tạo' }]} />
            </Form.Item>
            <Form.Item name="targetCreatorCount" label="Số nhà sáng tạo dự kiến" dependencies={['creatorMode']} rules={[
              { type: 'integer', min: 1, max: maxCount }, ({ getFieldValue }) => ({
                validator: (_, value: number | null) => {
                  const mode = getFieldValue('creatorMode');
                  if (value != null && ((mode === 'SINGLE' && value !== 1) || (mode === 'MULTI' && value < 2))) {
                    return Promise.reject(new Error(mode === 'SINGLE' ? 'Chế độ này yêu cầu một nhà sáng tạo.' : 'Nhập ít nhất hai nhà sáng tạo.'));
                  }
                  return Promise.resolve();
                },
              }),
            ]}><InputNumber min={1} max={maxCount} precision={0} /></Form.Item>
          </div>
          <Form.List name="deliverables">{(fields, { add, remove }) => <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <strong>Ấn phẩm cấp chiến dịch</strong>
            {!preview.draft.platforms?.length && <p className="history-muted">
              Brief nguồn chưa có nền tảng. Có thể bổ sung nền tảng và ấn phẩm sau khi tạo bản nháp.
            </p>}
            {fields.map(field => <div className="history-deliverable-fields" key={field.key}>
              <Form.Item name={[field.name, 'platform']} label="Nền tảng" rules={[{ required: true, message: 'Chọn nền tảng.' }, {
                validator: (_, value) => !value || preview.draft.platforms?.includes(value) ? Promise.resolve()
                  : Promise.reject(new Error('Nền tảng phải thuộc brief nguồn.')),
              }]}>
                <Select options={(preview.draft.platforms ?? []).filter(platform => historyPlatforms.includes(platform))
                  .map(value => ({ value, label: value }))} />
              </Form.Item>
              <Form.Item name={[field.name, 'contentType']} label="Loại nội dung"
                rules={[{ required: true, whitespace: true, message: 'Nhập loại nội dung.' }, { max: 100 }]}>
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name={[field.name, 'quantity']} label="Số lượng"
                rules={[{ required: true, type: 'integer', min: 1, max: maxCount, message: 'Nhập số nguyên dương.' }]}>
                <InputNumber min={1} max={maxCount} precision={0} />
              </Form.Item>
              <Button icon={<DeleteOutlined />} aria-label={`Xóa ấn phẩm ${field.name + 1}`} onClick={() => remove(field.name)} />
            </div>)}
            <Button icon={<PlusOutlined />} disabled={!preview.draft.platforms?.length || fields.length >= 100}
              onClick={() => add({ quantity: 1 })}>Thêm ấn phẩm</Button>
          </div>}</Form.List>
        </Form>
      </div>
    </div>
  </Modal>
  <CreateCampaignPreviewModal
    open={confirmPreviewOpen}
    mode="confirm"
    isSubmitting={busy}
    onClose={() => { if (!busy) setConfirmPreviewOpen(false); }}
    onConfirm={() => { if (pendingFormValues) executeSubmission(pendingFormValues); }}
    campaignName={confirmDraft.name ?? ''}
    product={confirmDraft.productService ?? ''}
    budgetTotal={confirmDraft.totalBudget ?? 0}
    startDate={confirmDraft.startDate ?? ''}
    endDate={confirmDraft.endDate ?? ''}
    selectedPlatforms={(confirmDraft.platforms ?? []).map(p => p.toLowerCase())}
    creatorQuantity={confirmDraft.targetCreatorCount ?? 1}
    creatorTier={inferredTier}
    selectedAges={confirmDraft.targetAudiences ?? []}
    selectedGender="all"
    locationState={(confirmDraft.locations ?? []).join(', ') || 'Vietnam'}
    brief={confirmDraft.brief ?? ''}
    deliverables={confirmDraft.deliverables ?? []}
  />
  </>;
}

export default function DuplicateBriefModal({ campaignId, contextId, contextVersion, onClose }: {
  campaignId: string; contextId?: string; contextVersion?: number | null; onClose: () => void;
}) {
  const load = useCallback((signal: AbortSignal) => campaignHistoryService.preview(campaignId, contextId, signal),
    [campaignId, contextId]);
  const { result, retry } = useHistoryRead(load);
  if (result.status !== 'ready') return <Modal open centered title="Dùng lại brief" onCancel={onClose} footer={null}>
    <HistoryReadState result={result} retry={retry} missing="Không tìm thấy brief nguồn." />
  </Modal>;
  return <Editor initial={result.data} campaignId={campaignId} contextId={contextId} contextVersion={contextVersion} onClose={onClose} />;
}
