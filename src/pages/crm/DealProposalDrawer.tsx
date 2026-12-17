import HandSignedContract from './HandSignedContract';
import { writeKey } from './cooperationWriteKey';
import CounterofferAdvisor from './CounterofferAdvisor';
import ProposalFields from './ProposalFields';
import { dealLabel } from './cooperationDisplay';
import { invitationTemplates, invitationTemplateValues, proposalPayload, localDate } from './proposalForm';
import type { InvitationTemplateId, ProposalForm } from './proposalForm';
import { useCallback, useEffect, useRef, useState } from 'react';
import { creatorPortalService, type CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import { Alert, App, Button, Form, Input, Modal, Select, Skeleton, Tag } from 'antd';
import { AppstoreOutlined, FileTextOutlined, MailOutlined, SaveOutlined, SendOutlined, WalletOutlined } from '@ant-design/icons';
import { isAxiosError } from 'axios';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { budgetExpirationMessage, dealService } from '../../services/api/dealService';
import type { Deal, Delivery } from '../../services/api/dealService';
import { getAuthSessionId, getStoredUser } from '../../services/authSession';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../services/apiClient';
import ProposalHistory from './ProposalHistory';
import { deliveryMethodLabels, emailResendState } from './invitationDisplay';
import type { DealHistory } from '../../services/api/dealService';
import dayjs from 'dayjs';
import { FormDateTimePicker } from '../../components/common/FormDatePickers';


const deliveryLabel = (status: string) => ({ QUEUED: 'Email đang chờ gửi', PROCESSING: 'Đang gửi email', SENT: 'Email đã gửi', FAILED: 'Gửi email chưa thành công', MANUAL_REQUIRED: 'Cần chia sẻ lời mời trực tiếp', CANCELLED: 'Email đã hủy' }[status] ?? 'Chưa xác định trạng thái gửi');

type BudgetProps = {
  availableToInvite: number | null;
  budgetLoading: boolean;
  budgetExpiredRevision?: number;
  onBudgetRefresh: () => void;
};

export default function DealProposalDrawer({ campaignId, dealId, readOnly, onSaved, contactChannel, ...budget }: {
  campaignId: string; dealId: string; readOnly: boolean; onSaved: () => void; onSent: (manualId?: string) => void; contactChannel?: string;
} & BudgetProps) {
  const query = useCallback(async () => {
    const [deal, history] = await Promise.all([dealService.detail(campaignId, dealId), dealService.history(campaignId, dealId)]);
    const invitation = history.events.filter(event => event.action === 'INVITATION_CREATED' && event.revision === deal.proposal?.revision && event.metadata?.invitationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const delivery = invitation?.metadata.invitationId ? await dealService.delivery(invitation.metadata.invitationId) : null;
    return { deal, delivery, history };
  }, [campaignId, dealId]);
  const resource = useAsyncResource(query, true, 'Chưa tải được đề xuất và lịch sử thỏa thuận. Hãy thử lại.');
  return resource.status === 'loading' ? <Skeleton active /> : resource.status === 'error' || !resource.data ? <Alert type="error" title="Không tải được thỏa thuận" description={resource.error} action={<Button onClick={() => void resource.reload()}>Thử lại</Button>} /> : <ProposalEditor key={[campaignId, dealId, resource.data.deal.revision].join(':')} campaignId={campaignId} deal={resource.data.deal} initialDelivery={resource.data.delivery} history={resource.data.history} readOnly={readOnly} contactChannel={contactChannel} {...budget} onSaved={() => { onSaved(); void resource.reload(); }} />;
}

function ProposalEditor({ campaignId, deal, initialDelivery, history, readOnly, onSaved, onSent, availableToInvite,
  budgetLoading, budgetExpiredRevision, onBudgetRefresh }: {
  campaignId: string; deal: Deal; initialDelivery: Delivery | null; history: DealHistory; readOnly: boolean;
  onSaved: () => void; onSent: (manualId?: string) => void; contactChannel?: string;
} & BudgetProps) {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm<ProposalForm>();
  const [confirmForm] = Form.useForm();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelForm] = Form.useForm<{ reason: string }>();
  const agreementSource = Form.useWatch('agreementSource', confirmForm);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [delivery, setDelivery] = useState(initialDelivery);
  const fee = Form.useWatch('fee', form);
  const budgetExpired = deal.invitationExpirationReason === 'BUDGET_EXCEEDED'
    || delivery?.expirationReason === 'BUDGET_EXCEEDED'
    || (budgetExpiredRevision !== undefined && budgetExpiredRevision === deal.proposal?.revision);
  const overBudget = availableToInvite !== null && typeof fee === 'number' && fee > availableToInvite;
  const sendBlocked = availableToInvite === null || overBudget || (budgetExpired && !dirty);
  const availableMethods = (deal.availableDeliveryMethods ?? []).filter(method => Object.prototype.hasOwnProperty.call(deliveryMethodLabels, method));
  const [deliveryMethod, setDeliveryMethod] = useState<string | undefined>(initialDelivery?.deliveryMethod ?? availableMethods[0]);
  const [manualLink, setManualLink] = useState('');
  const [error, setError] = useState('');
  const [rateCards, setRateCards] = useState<CreatorRateCardPackage[]>([]);
  const primaryCreatorId = deal.channels[0]?.creatorId;
  useEffect(() => {
    if (!primaryCreatorId) return;
    const controller = new AbortController();
    void creatorPortalService.fetchCreatorRateCards(primaryCreatorId, controller.signal).then((items) => {
      if (!controller.signal.aborted) setRateCards(items);
    });
    return () => controller.abort();
  }, [primaryCreatorId]);
  const applyRateCard = (pkgId: string) => {
    const pkg = rateCards.find((item) => item.id === pkgId);
    if (!pkg) return;
    const due = new Date(Date.now() + Math.max(1, pkg.turnaroundDays) * 86400000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const dueStr = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}T18:00`;
    const currentTerms = form.getFieldValue('terms') as string | undefined;
    form.setFieldsValue({
      fee: pkg.priceVnd,
      terms: currentTerms?.trim()
        ? currentTerms
        : `Theo gói "${pkg.name}": thời gian bàn giao ${pkg.turnaroundDays} ngày, bản quyền hình ảnh ${pkg.usageRightsDays} ngày.`,
      units: deal.channels.map((ch) => ({
        creatorId: ch.creatorId,
        contentType: pkg.format,
        quantity: 1,
        dueAt: dueStr,
        checklist: (pkg.deliverables || []).join('\n'),
        maxRevisionRounds: 1,
      })),
    });
    setDirty(true);
    message.success(`Đã áp dụng gói "${pkg.name}" từ bảng giá của Nhà sáng tạo.`);
  };
  const lock = useRef(false);
  const sessionId = getAuthSessionId();
  const mutable = !readOnly && ['CONTACTED', 'NEGOTIATING'].includes(deal.status);
  const accepted = !budgetExpired && !!deal.proposal && deal.acceptedRevision === deal.proposal.revision;
  const counteroffer = deal.proposal?.kind === 'COUNTEROFFER' ? deal.proposal : null;
  const previousOffer = counteroffer && history.proposals.reduce<Deal['proposal']>((latest, proposal) => {
    if (proposal.kind !== 'OFFER' || proposal.revision >= counteroffer.revision) return latest;
    return !latest || proposal.revision > latest.revision ? proposal : latest;
  }, null);
  const canConfirm = (getStoredUser()?.permissions ?? []).includes('MANAGE_OWN_COLLABORATION');
  const canCancel = !readOnly && canConfirm && !deal.hasFinalContract && deal.contractStatus !== 'SIGNED' && (mutable || (deal.status === 'CONFIRMED' && deal.collaborationStatus === 'PLANNED'));
  const cancelLabel = deal.collaborationId ? 'Hủy hợp tác trước khi bắt đầu' : delivery ? 'Rút lời mời' : 'Hủy hồ sơ tiếp cận';
  const resendState = emailResendState(deal, delivery, readOnly || budgetExpired);
  const manual = deliveryMethod === 'MANUAL_LINK';
  const channelDescription = manual ? 'Bạn tự chia sẻ liên kết lời mời. Hệ thống không gửi email hoặc thông báo trong tài khoản InfluencerMatch.'
    : deliveryMethod === 'PORTAL_ONLY' ? 'Chỉ tạo thông báo trong tài khoản InfluencerMatch của Nhà sáng tạo, không gửi email.'
    : deliveryMethod === 'PORTAL_EMAIL' ? 'Tạo thông báo trong tài khoản InfluencerMatch và gửi email chứa liên kết lời mời.'
    : deliveryMethod === 'EMAIL_ONLY' ? 'Chỉ gửi email chứa liên kết lời mời, không tạo thông báo trong tài khoản InfluencerMatch.'
    : 'Chưa tải được các cách gửi khả dụng cho người nhận này.';
  const initialValues: Partial<ProposalForm> = {
    fee: deal.proposal?.fee, terms: deal.proposal?.terms ?? '',
    kpiType: deal.proposal?.kpiType ?? undefined, kpiTarget: deal.proposal?.kpiTarget ?? null,
    units: deal.proposal?.deliverables.map(unit => ({ ...unit, dueAt: localDate(unit.dueAt), checklist: unit.acceptanceChecklist?.join('\n') ?? '' }))
      ?? deal.channels.map(channel => ({ creatorId: channel.creatorId, contentType: '', quantity: 1, dueAt: '', checklist: '', maxRevisionRounds: 1 })),
  };
  const perform = async (action: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await action(); }
    catch (error) {
      if (getAuthSessionId() === sessionId) {
        setError(getErrorMessage(error, 'Chưa thực hiện được. Kiểm tra trạng thái trước khi thử lại.'));
        if (isAxiosError(error) && ['DEAL_BUDGET_EXCEEDED', 'DEAL_BUDGET_UNAVAILABLE'].includes(error.response?.data?.code)) {
          onBudgetRefresh();
        }
      }
    }
    finally { lock.current = false; if (getAuthSessionId() === sessionId) setBusy(false); }
  };
  const save = (values: ProposalForm) => perform(async () => {
    const body = proposalPayload(values, deal);
    await dealService.write(campaignId, deal.id, 'proposals', body, await writeKey(deal.id + ':proposals', body));
    if (getAuthSessionId() !== sessionId) return;
    message.success('Đã lưu đề xuất. Chưa gửi lời mời.'); onSaved();
  });
  const applyTemplate = (templateId: InvitationTemplateId) => {
    const apply = () => {
      if (lock.current || getAuthSessionId() !== sessionId) return;
      form.setFieldsValue(invitationTemplateValues(templateId, deal.channels));
      setDirty(true);
    };
    if (dirty || deal.proposal) {
      modal.confirm({
        title: 'Áp dụng mẫu lời mời?',
        content: 'Mẫu sẽ thay thế phí, KPI, điều khoản và các hạng mục bàn giao hiện tại.',
        okText: 'Áp dụng', cancelText: 'Hủy', onOk: apply,
      });
    } else apply();
  };
  const reviewAndSend = async (signedDocumentId?: string) => {
    try {
      if (!deliveryMethod || !availableMethods.includes(deliveryMethod)) { setError('Chọn một cách gửi khả dụng trước khi tiếp tục.'); return; }
      const values = await form.validateFields();
      const proposal = proposalPayload(values, deal);
      if (availableToInvite == null || proposal.fee > availableToInvite || (budgetExpired && !dirty)) return;
      modal.confirm({ title: manual ? 'Tạo liên kết lời mời hợp tác?' : 'Gửi lời mời hợp tác?', content: <><p>{deal.channels.map(channel => '@' + channel.username).join(', ')}</p><p>{proposal.fee.toLocaleString('vi-VN')} ₫ · {proposal.deliverables.reduce((sum, item) => sum + item.quantity, 0)} ấn phẩm</p><p>{channelDescription}</p><p>Phí, điều khoản và ấn phẩm được xem trên trang lời mời. Chưa ghi nhận Nhà sáng tạo đồng ý ở bước này.</p></>, okText: manual ? 'Tạo lời mời' : 'Xác nhận gửi', cancelText: 'Kiểm tra lại', onOk: () => perform(async () => {
        let current = deal;
        if (dirty || current.proposal?.kind !== 'OFFER') {
          if (signedDocumentId) throw new Error('Lưu và ký bản đề xuất hiện tại trước khi gửi.');
          current = await dealService.write(campaignId, deal.id, 'proposals', proposal, await writeKey(deal.id + ':proposals', proposal)) as Deal;
        }
        const body = { expectedRevision: current.revision, deliveryMethod, signedDocumentId };
        const result = await dealService.write(campaignId, deal.id, 'invitations', body, await writeKey(deal.id + ':invitations:' + (delivery?.invitationId ?? 'first'), body)) as Delivery;
        if (getAuthSessionId() !== sessionId) return;
        onSent(manual ? result.invitationId : undefined);
      }) });
    } catch (error) { if (!(error as { errorFields?: unknown }).errorFields) setError(getErrorMessage(error)); }
  };
  const confirm = (values: { agreementSource: string; agreedAt?: string; evidenceSource?: string; evidenceUrl?: string; evidenceDescription?: string }) => perform(async () => {
    const body = { ...values, expectedRevision: deal.revision, agreedAt: values.agreementSource === 'EXTERNAL' && values.agreedAt ? new Date(values.agreedAt + ':00+07:00').toISOString() : undefined };
    const result = await dealService.write(campaignId, deal.id, 'confirm', body, await writeKey(deal.id + ':confirm', body)) as Deal;
    if (result.status !== 'CONFIRMED' || !result.collaborationId) throw new Error('Chưa nhận được xác nhận hợp tác hợp lệ.');
    if (getAuthSessionId() !== sessionId) return;
    setConfirmOpen(false); message.success('Đã xác nhận hợp tác. Có thể tiếp tục quản lý bàn giao.'); onSaved();
  });

  const cancel = (values: { reason: string }) => perform(async () => {
    const body = { expectedRevision: deal.revision, reason: values.reason.trim() };
    const result = await dealService.write(campaignId, deal.id, 'cancel', body, await writeKey(deal.id + ':cancel', body)) as Deal;
    if (result.status !== 'CANCELLED') throw new Error('Chưa xác nhận hồ sơ đã được hủy.');
    if (getAuthSessionId() !== sessionId) return;
    setCancelOpen(false); message.success('Đã hủy hồ sơ và vô hiệu hóa lời mời liên quan.'); onSaved();
  });

  return <div className="contact-proposal">
    <div className="contact-compose-overview">
      <section className="contact-compose-recipients" aria-label="Kênh nhận lời mời">
        <div className="contact-compose-recipient-heading">
          <span>Kênh nhận lời mời</span>
          <Tag>{dealLabel(deal.status)}</Tag>
        </div>
        <ul className="contact-compose-channels">
          {deal.channels.map(channel => <li key={channel.creatorId}>
            <span>{channel.platform}</span>
            <strong>@{channel.username.replace(/^@+/, '')}</strong>
          </li>)}
        </ul>
      </section>
      {mutable && <div className={`contact-compose-budget${overBudget ? ' contact-compose-budget--over' : ''}`} aria-live="polite">
        <div className="contact-compose-budget-title"><WalletOutlined aria-hidden="true" /> Ngân sách còn để mời</div>
        {availableToInvite !== null
          ? <strong>{Math.max(0, availableToInvite).toLocaleString('vi-VN')} ₫</strong>
          : <span>{budgetLoading ? 'Đang tải ngân sách…' : 'Chưa có ngân sách khả dụng.'}</span>}
        {overBudget && <p>Phí đề xuất vượt ngân sách còn lại. Bạn vẫn có thể lưu bản nháp.</p>}
        {availableToInvite === null && !budgetLoading && <Button type="link" size="small" onClick={onBudgetRefresh}>Tải lại ngân sách</Button>}
      </div>}
    </div>
    {budgetExpired && <Alert type="warning" showIcon title={budgetExpirationMessage}
      description={mutable ? 'Cập nhật phí và gửi một bản đề xuất mới khi ngân sách cho phép.' : undefined} />}
    {deal.proposal && <div className="contact-section-heading">
      <span className="contact-source">Bản đề xuất {deal.proposal.revision}{accepted ? ' · Nhà sáng tạo đã đồng ý bản này' : counteroffer ? ' · Đang chờ Thương hiệu phản hồi' : ' · Chưa ghi nhận đồng ý bản này'}</span>
      <Button size="small" disabled={busy || dirty || confirmOpen || cancelOpen} onClick={onSaved}>Cập nhật đề xuất</Button>
    </div>}
    {counteroffer && <Alert
      type="info"
      showIcon
      title="Nhà sáng tạo có đề xuất thay đổi"
      description={<dl className="contact-counteroffer-fees">
        {previousOffer && <div>
          <dt>Phí Thương hiệu đề xuất · Bản {previousOffer.revision}</dt>
          <dd>{previousOffer.fee.toLocaleString('vi-VN')} ₫</dd>
        </div>}
        <div>
          <dt>Phí Nhà sáng tạo đề xuất · Bản {counteroffer.revision}</dt>
          <dd>{counteroffer.fee.toLocaleString('vi-VN')} ₫</dd>
        </div>
      </dl>}
    />}
    {counteroffer && <CounterofferAdvisor campaignId={campaignId} channels={deal.channels} proposal={counteroffer} previous={previousOffer} cards={rateCards} />}
    {error && <Alert type="error" title={error} action={<Button onClick={onSaved}>Tải lại trạng thái</Button>} />}
    <section className="contact-compose-settings" aria-label="Thiết lập lời mời">
      <div className="contact-compose-option">
        <strong><MailOutlined aria-hidden="true" /> Cách gửi lời mời</strong>
        {mutable && <Select
          aria-label="Cách gửi lời mời" size="large" value={deliveryMethod} placeholder="Chọn cách gửi"
          disabled={busy || (!!delivery && delivery.active !== false && !dirty)} onChange={setDeliveryMethod}
          options={availableMethods.map(value => ({ value, label: deliveryMethodLabels[value] }))}
        />}
        <p>{channelDescription}</p>
      </div>
      {mutable && <div className="contact-compose-option contact-compose-option--template">
        <strong><FileTextOutlined aria-hidden="true" /> Mẫu lời mời</strong>
        <Select<InvitationTemplateId>
          aria-label="Mẫu lời mời" size="large" placeholder="Chọn mẫu có sẵn" virtual={false} value={null}
          disabled={busy} onChange={applyTemplate}
          options={Object.entries(invitationTemplates).map(([value, template]) => ({ value, label: template.label }))}
        />
        <p>Số liệu trong mẫu chỉ để tham khảo. Bạn có thể chỉnh trước khi gửi.</p>
      </div>}
      {mutable && rateCards.length > 0 && <div className="contact-compose-option contact-compose-option--rate">
        <strong><AppstoreOutlined aria-hidden="true" /> Áp dụng bảng giá</strong>
        <Select
          aria-label="Áp dụng gói từ bảng giá của Nhà sáng tạo" size="large"
          placeholder="Chọn gói báo giá của Nhà sáng tạo" value={undefined} disabled={busy} onChange={applyRateCard}
          options={rateCards.map(pkg => ({ value: pkg.id, label: `${pkg.name} · ${pkg.priceVnd.toLocaleString('vi-VN')} ₫` }))}
        />
      </div>}
    </section>
    <ProposalFields compose form={form} deal={deal} initialValues={initialValues} mutable={mutable} busy={busy} onDirty={() => setDirty(true)} onFinish={values => void save(values)} />

    {delivery && <section className="contact-delivery"><strong>{delivery.emailStatus === 'NOT_REQUESTED' ? 'Đã tạo thông báo trong tài khoản InfluencerMatch · Không gửi email' : deliveryLabel(delivery.emailStatus)}</strong>{delivery.portalNotificationCreated && <p>Đã tạo thông báo lời mời trong hệ thống.</p>}{delivery.sentAt && <p>Đã gửi lúc: {new Date(delivery.sentAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} (giờ Việt Nam)</p>}
      {delivery.emailStatus === 'SENT' && <p>Email đã được gửi; chưa xác nhận người nhận đã đọc hoặc đồng ý.</p>}
      {delivery.active === false && <p>Lời mời này không còn hiệu lực. Trạng thái email không phải trạng thái đồng thuận của Nhà sáng tạo.</p>}
      <div className="contact-actions">
        {!budgetExpired && ['QUEUED', 'PROCESSING'].includes(delivery.emailStatus) && (
          <Button disabled={busy} onClick={() => void perform(async () => { const next = await dealService.delivery(delivery.invitationId); if (getAuthSessionId() === sessionId) setDelivery(next); })}>Kiểm tra trạng thái gửi</Button>
        )}
        {!budgetExpired && delivery.emailStatus === 'MANUAL_REQUIRED' && delivery.active !== false && <Button disabled={busy} onClick={() => void perform(async () => { const result = await dealService.manualLink(delivery.invitationId); if (getAuthSessionId() !== sessionId) return; setManualLink(result.link); })}>Lấy liên kết lời mời</Button>}
        {!budgetExpired && delivery.emailStatus === 'FAILED' && delivery.canRetry && <Button disabled={busy} onClick={() => void perform(async () => { const result = await dealService.retryEmail(delivery.invitationId); if (getAuthSessionId() === sessionId) setDelivery(result); })}>Thử gửi lại email</Button>}
        {delivery.emailStatus !== 'FAILED' && resendState.visible && (
          <Button disabled={busy || !resendState.enabled} onClick={() => modal.confirm({ title: 'Gửi lại email lời mời?', content: 'Giữ nguyên liên kết và thời hạn của lời mời, không tạo thỏa thuận mới. Tối đa 5 lần/giờ.', okText: 'Gửi lại email', cancelText: 'Hủy', onOk: () => perform(async () => { await dealService.resendEmail(delivery.invitationId); const next = await dealService.delivery(delivery.invitationId); if (getAuthSessionId() === sessionId) { setDelivery(next); message.success('Đã xếp hàng gửi lại email.'); } }) })}>Gửi lại email</Button>
        )}
      </div>
      {delivery.emailStatus !== 'FAILED' && resendState.visible && resendState.reason && (
        <small className="contact-resend-note">
          {resendState.reason}
          {delivery.resendAvailableAt && !resendState.enabled ? ` (Có thể gửi lại lúc ${new Date(delivery.resendAvailableAt).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit' })})` : ''}
        </small>
      )}
      {!budgetExpired && manualLink && delivery.active !== false && <Input.TextArea readOnly value={manualLink} aria-label="Liên kết lời mời để chia sẻ trực tiếp" autoSize onFocus={event => event.target.select()} />}
      {delivery.emailStatus === 'MANUAL_REQUIRED' && <p>Chia sẻ liên kết qua kênh liên hệ công khai. Chưa xác nhận Nhà sáng tạo đã nhận hoặc đồng ý.</p>}
    </section>}
    <ProposalHistory history={history} />
    {canCancel && <Button danger disabled={busy} onClick={() => setCancelOpen(true)}>{cancelLabel}</Button>}
    <Modal title={cancelLabel} open={cancelOpen} onCancel={() => { if (!busy) setCancelOpen(false); }} okText="Xác nhận hủy" cancelText="Giữ lại" okButtonProps={{ danger: true }} confirmLoading={busy} onOk={() => cancelForm.submit()} destroyOnHidden>
      <p>Lời mời liên quan sẽ mất hiệu lực. Lịch sử được giữ lại; thao tác này không thực hiện thanh toán hoặc hoàn tiền.</p>
      {dirty && <Alert type="warning" title="Nội dung đang chỉnh chưa được lưu sẽ không được gửi." />}
      {error && <Alert type="error" title={error} />}
      <Form form={cancelForm} layout="vertical" disabled={busy} onFinish={values => void cancel(values)}><Form.Item name="reason" label="Lý do dừng hợp tác" rules={[{ required: true, whitespace: true, message: 'Nhập lý do hủy.' }]}><Input.TextArea rows={3} maxLength={1000} showCount /></Form.Item></Form>
    </Modal>
    {deal.collaborationId && (!deal.econtractInvitation || deal.contractStatus === 'SIGNED') &&
      <Button onClick={() => navigate('/collaboration')}>Đi đến quản lý bàn giao</Button>}
    {deal.contractStatus === 'DECLINED' && <Alert type="warning" title="Hợp đồng bị từ chối" />}
    {mutable && <div className="contact-proposal-footer"><Button icon={<SaveOutlined aria-hidden="true" />} loading={busy} disabled={busy || (!dirty && !!deal.proposal && deal.proposal.kind === 'OFFER')} onClick={() => form.submit()}>Lưu bản nháp</Button>
      {deal.econtractAvailable && <Button type="primary" icon={<SendOutlined aria-hidden="true" />} loading={busy}
        disabled={sendBlocked || !deliveryMethod || !availableMethods.includes(deliveryMethod) || (!!delivery && delivery.active !== false && !dirty && deal.proposal?.kind === 'OFFER')}
        onClick={() => void reviewAndSend()}>Gửi lời mời</Button>}
      {canConfirm && accepted && !deal.econtractInvitation && !deal.handSignatureRequired && deal.proposal && <Button type={accepted ? 'primary' : 'default'} disabled={busy || dirty} onClick={() => setConfirmOpen(true)}>Xác nhận hợp tác</Button>}
    </div>}
    {!deal.econtractAvailable && deal.proposal?.kind === 'OFFER' && (mutable || !!deal.collaborationId) &&
      <HandSignedContract deal={deal} brand disabled={!mutable || busy || dirty}
        canSend={!sendBlocked && !!deliveryMethod && availableMethods.includes(deliveryMethod)}
        activeInvitation={!budgetExpired && !!delivery && delivery.active !== false}
        send={reviewAndSend} />}
    <Modal title="Xác nhận hợp tác" open={confirmOpen} onCancel={() => { if (!busy) setConfirmOpen(false); }} okText="Xác nhận hợp tác" cancelText="Để sau" confirmLoading={busy} onOk={() => confirmForm.submit()} destroyOnHidden>
      <Form form={confirmForm} layout="vertical" onFinish={values => void confirm(values)} disabled={busy}>
        <Form.Item name="contractPolicy" label="Yêu cầu hợp đồng trước khi bắt đầu" initialValue="NONE"><Select options={[
          { value: "NONE", label: "Không yêu cầu hợp đồng" },
          { value: "DOCUMENT_REQUIRED", label: "Yêu cầu có hợp đồng" },
        ]} /></Form.Item>
        <Form.Item name="agreementSource" label="Hai bên đã đồng ý bằng cách nào?" rules={[{ required: true }]}><Select options={[{ value: 'PORTAL', label: 'Nhà sáng tạo đã đồng ý trên InfluencerMatch', disabled: !accepted }, { value: 'EXTERNAL', label: 'Đã thỏa thuận ngoài hệ thống' }]} /></Form.Item>
        {agreementSource === 'PORTAL' && <p>Xác nhận bản {deal.proposal?.revision} đã được Nhà sáng tạo đồng ý. Chưa bắt đầu công việc hoặc thực hiện thanh toán.</p>}
        {agreementSource === 'EXTERNAL' && <><Form.Item
          name="agreedAt"
          label="Thời điểm đồng ý (giờ Việt Nam)"
          rules={[
            { required: true, message: 'Chọn thời điểm hai bên đồng ý.' },
            {
              validator: (_, value: string | undefined) => {
                if (!value) return Promise.resolve();
                const parsed = dayjs(value);
                if (!parsed.isValid()) return Promise.reject(new Error('Thời điểm không hợp lệ.'));
                if (parsed.isAfter(dayjs())) {
                  return Promise.reject(new Error('Thời điểm đồng ý không được ở tương lai.'));
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <FormDateTimePicker
            mode="past"
            floorIso={history.events.reduce((min, ev) => (!min || ev.createdAt < min ? ev.createdAt : min), '') || undefined}
            placeholder="Chọn ngày & giờ đồng ý"
          />
        </Form.Item>
          <Form.Item name="evidenceSource" label="Nguồn thỏa thuận" rules={[{ required: true, whitespace: true }]}><Input maxLength={100} placeholder="Email, tin nhắn, hợp đồng…" /></Form.Item>
          <Form.Item name="evidenceUrl" label="Đường dẫn bằng chứng HTTPS" rules={[{ required: true }, { validator: (_, value) => { try { const url = new URL(value); return url.protocol === 'https:' && !url.username ? Promise.resolve() : Promise.reject(new Error('Nhập đường dẫn HTTPS hợp lệ.')); } catch { return Promise.reject(new Error('Nhập đường dẫn HTTPS hợp lệ.')); } } }]}><Input maxLength={2000} /></Form.Item>
          <Form.Item name="evidenceDescription" label="Nội dung đã được hai bên thống nhất" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={3} maxLength={2000} /></Form.Item></>}
      </Form>
    </Modal>
  </div>;
}
