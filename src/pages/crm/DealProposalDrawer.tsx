import NegotiationSummary from './NegotiationSummary';
import HandSignedContract from './HandSignedContract';
import { writeKey } from './cooperationWriteKey';
import ProposalFields from './ProposalFields';
import { dealLabel } from './cooperationDisplay';
import { invitationTemplates, invitationTemplateValues, proposalPayload, localDate } from './proposalForm';
import type { InvitationTemplateId, ProposalForm } from './proposalForm';
import { useCallback, useEffect, useRef, useState } from 'react';
import { creatorPortalService, type CreatorRateCardPackage } from '../../services/api/creatorPortalService';
import { Alert, App, Button, Form, Input, Modal, Segmented, Select, Skeleton, Tag } from 'antd';
import { isAxiosError } from 'axios';
import { useAsyncResource } from '../../hooks/useAsyncResource';
import { budgetExpirationMessage, dealService } from '../../services/api/dealService';
import type { Deal, Delivery } from '../../services/api/dealService';
import { getAuthSessionId, getStoredUser } from '../../services/authSession';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../services/apiClient';
import ProposalHistory from './ProposalHistory';
import ProposalComparison from './ProposalComparison';
import { proposalEditState, useUnsavedProposal } from './proposalEditing';
import ContractPolicyNotice from './ContractPolicyNotice';
import { deliveryMethodLabels, emailResendState } from './invitationDisplay';
import type { DealHistory } from '../../services/api/dealService';
import dayjs from 'dayjs';
import { FormDateTimePicker } from '../../components/common/FormDatePickers';


const deliveryLabel = (status: string) => ({ QUEUED: 'Email đang chờ gửi', PROCESSING: 'Đang gửi email', SENT: 'Email đã gửi', FAILED: 'Gửi email chưa thành công', MANUAL_REQUIRED: 'Cần chia sẻ lời mời trực tiếp', CANCELLED: 'Email đã hủy' }[status] ?? 'Chưa xác định trạng thái gửi');

type BudgetProps = {
  remainingBudget?: number | null;
  availableToInvite: number | null;
  budgetLoading: boolean;
  budgetExpiredRevision?: number;
  onBudgetRefresh: () => void;
};

export default function DealProposalDrawer({ campaignId, dealId, readOnly, onSaved, contactChannel, ...budget }: {
  campaignId: string; dealId: string; readOnly: boolean; onSaved: () => void; onSent: (manualId?: string, feedback?: string) => void; onResolved: () => void; contactChannel?: string;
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

function ProposalEditor({ campaignId, deal, initialDelivery, history, readOnly, onSaved, onSent, onResolved, availableToInvite,
  remainingBudget, budgetLoading, budgetExpiredRevision, onBudgetRefresh }: {
  campaignId: string; deal: Deal; initialDelivery: Delivery | null; history: DealHistory; readOnly: boolean;
  onSaved: () => void; onSent: (manualId?: string, feedback?: string) => void; onResolved: () => void; contactChannel?: string;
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
  const [newer, setNewer] = useState<Deal>();
  useEffect(() => {
    let live = true;
    const check = async () => {
      if (document.hidden) return;
      try {
        const latest = await dealService.detail(campaignId, deal.id);
        if (live && (latest.revision > deal.revision || latest.proposalDraft !== deal.proposalDraft || latest.invitationExpirationReason !== deal.invitationExpirationReason)) setNewer(latest);
      } catch { /* The server still checks expectedRevision on submit. */ }
    };
    const timer = window.setInterval(check, 30000);
    window.addEventListener('focus', check);
    return () => { live = false; clearInterval(timer); window.removeEventListener('focus', check); };
  }, [campaignId, deal.id, deal.revision, deal.proposalDraft, deal.invitationExpirationReason]);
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
  const connectStatus = deal.connectRequest?.status ?? 'NONE';
  const showConnectChoice = mutable && !deal.proposal && deal.status === 'CONTACTED';
  const [outreachMode, setOutreachMode] = useState<'connect' | 'offer'>(
    connectStatus === 'INTERESTED' ? 'offer' : 'connect',
  );
  const [connectMessage, setConnectMessage] = useState(deal.connectRequest?.message ?? '');
  const published = !!deal.lastSentProposal || deal.proposal?.kind === 'COUNTEROFFER' || (!!deal.proposal && !deal.proposalDraft);
  const [editing, setEditing] = useState(false);
  const editable = mutable && (!published || editing);
  const values = Form.useWatch([], form) as ProposalForm | undefined;
  const changes = published && editing ? proposalEditState(deal, values, deal.lastSentProposal ?? deal.proposal) : { changed: false, valid: false };
  const changed = published ? changes.changed : dirty;
  const preparing = published && !deal.econtractAvailable;
  const connectMode = showConnectChoice && outreachMode === 'connect';
  useUnsavedProposal((dirty && (!published || proposalEditState(deal, values).changed))
    || (connectMode && connectMessage !== (deal.connectRequest?.message ?? '')));
  const cancelEdit = () => {
    form.resetFields();
    setDeliveryMethod(initialDelivery?.deliveryMethod ?? availableMethods[0]);
    setDirty(false);
    setEditing(false);
    setError('');
    message.info('Đã khôi phục nội dung đề xuất trước đó.');
  };
  const accepted = !budgetExpired && !!deal.proposal && deal.acceptedRevision === deal.proposal.revision;
  const counteroffer = deal.proposal?.kind === 'COUNTEROFFER' ? deal.proposal : null;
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
  const reportError = (reason: string) => {
    setError(reason);
    message.error(reason);
  };
  const deliveryFeedback = (result: Delivery, label: string) => {
    if (!result?.invitationId || (result.dealId && result.dealId !== deal.id)) {
      throw new Error('Chưa xác nhận được kết quả gửi. Hãy tải lại trạng thái trước khi thử lại.');
    }
    const portal = result.portalNotificationCreated ? ' Đã thông báo trong hệ thống.' : '';
    const email = result.emailStatus && result.emailStatus !== 'NOT_REQUESTED' ? ' ' + deliveryLabel(result.emailStatus) : '';
    return (result.portalNotificationCreated || result.emailStatus === 'SENT' ? 'Đã gửi ' : 'Đã tạo ') + label + '.' + portal + email;
  };
  const perform = async (action: () => Promise<void>, sending = false) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await action(); }
    catch (error) {
      if (getAuthSessionId() === sessionId) {
        const reason = getErrorMessage(error, 'Chưa thực hiện được. Kiểm tra trạng thái trước khi thử lại.');
        reportError(sending ? 'Chưa xác nhận được kết quả gửi. ' + reason : reason);
        if (isAxiosError(error) && ['DEAL_BUDGET_EXCEEDED', 'DEAL_BUDGET_UNAVAILABLE'].includes(error.response?.data?.code)) {
          onBudgetRefresh();
        }
      }
    }
    finally { lock.current = false; if (getAuthSessionId() === sessionId) setBusy(false); }
  };
  const save = (values: ProposalForm) => perform(async () => {
    if (!editable || newer || (published && (!preparing || !changes.changed))) return;
    const body = proposalPayload(values, deal);
    const action = preparing ? 'proposals/prepare-signature' : 'proposals';
    await dealService.write(campaignId, deal.id, action, body, await writeKey(deal.id + ':' + action, body));
    if (getAuthSessionId() !== sessionId) return;
    message.success(preparing ? 'Đã chuẩn bị đề xuất để ký tay.' : 'Đã lưu bản nháp. Nhà sáng tạo chưa nhận được lời mời.'); onSaved();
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
      if (newer || (published && !signedDocumentId && (!editing || !changes.changed || !changes.valid))) return;
      if (!deliveryMethod || !availableMethods.includes(deliveryMethod)) { setError('Chọn một cách gửi khả dụng trước khi tiếp tục.'); return; }
      const values = await form.validateFields();
      const proposal = proposalPayload(values, deal);
      if (availableToInvite == null || proposal.fee > availableToInvite || (budgetExpired && !dirty)) return;
      modal.confirm({ title: manual ? 'Tạo liên kết lời mời hợp tác?' : published ? 'Gửi đề xuất mới?' : 'Gửi lời mời hợp tác?', content: <><p>{deal.channels.map(channel => '@' + channel.username).join(', ')}</p><p>{proposal.fee.toLocaleString('vi-VN')} ₫ · {proposal.deliverables.reduce((sum, item) => sum + item.quantity, 0)} ấn phẩm</p><p>{channelDescription}</p><p>Phí, điều khoản và ấn phẩm được xem trên trang lời mời. Chưa ghi nhận Nhà sáng tạo đồng ý ở bước này.</p></>, okText: manual ? 'Tạo lời mời' : 'Xác nhận gửi', cancelText: 'Kiểm tra lại', onOk: () => perform(async () => {
        let result: Delivery;
        if (dirty || deal.proposal?.kind !== 'OFFER') {
          if (signedDocumentId || !deal.econtractAvailable) throw new Error('Lưu và ký bản đề xuất hiện tại trước khi gửi.');
          const payload = { proposal, deliveryMethod };
          result = (await dealService.proposeAndSend(campaignId, deal.id, payload,
            await writeKey(deal.id + ':propose-send:' + deal.revision, payload))).delivery;
        } else {
          const body = { expectedRevision: deal.revision, deliveryMethod, signedDocumentId };
          result = await dealService.write(campaignId, deal.id, 'invitations', body, await writeKey(deal.id + ':invitations:' + (delivery?.invitationId ?? 'first'), body)) as Delivery;
        }
        if (getAuthSessionId() !== sessionId) return;
        const feedback = deliveryFeedback(result, deal.lastSentProposal ? 'đề xuất điều chỉnh' : 'lời mời hợp tác');
        if (!published) onSent(manual ? result.invitationId : undefined, feedback);
        else {
          message.success(manual ? 'Đã tạo liên kết mới. Hãy sao chép và chia sẻ liên kết.' : feedback + ' Vui lòng chờ đối phương phản hồi.');
          onSaved();
        }
      }, true) });
    } catch (error) {
      const first = (error as { errorFields?: { name: (string | number)[]; errors: string[] }[] }).errorFields?.[0];
      if (first) {
        form.scrollToField(first.name, { block: 'center', focus: true });
        message.warning(first.errors[0] || 'Hãy kiểm tra các trường được đánh dấu.');
      } else reportError(getErrorMessage(error));
    }
  };
  const confirm = (values: { agreementSource: string; agreedAt?: string; evidenceSource?: string; evidenceUrl?: string; evidenceDescription?: string }) => perform(async () => {
    const body = { ...values, expectedRevision: deal.revision, agreedAt: values.agreementSource === 'EXTERNAL' && values.agreedAt ? new Date(values.agreedAt + ':00+07:00').toISOString() : undefined };
    const result = await dealService.write(campaignId, deal.id, 'confirm', body, await writeKey(deal.id + ':confirm', body)) as Deal;
    if (result.status !== 'CONFIRMED' || !result.collaborationId) throw new Error('Chưa nhận được xác nhận hợp tác hợp lệ.');
    if (getAuthSessionId() !== sessionId) return;
    setConfirmOpen(false); message.success('Đã xác nhận hợp tác. Có thể tiếp tục quản lý bàn giao.'); onResolved();
  });

  const acceptCounteroffer = () => perform(async () => {
    const body = { expectedRevision: deal.revision };
    const result = await dealService.write(
      campaignId,
      deal.id,
      'accept-counteroffer',
      body,
      await writeKey(`${deal.id}:accept-counteroffer:${deal.revision}`, body),
    ) as Deal;
    if (result.status !== 'CONFIRMED' || !result.collaborationId) {
      throw new Error('Chưa nhận được xác nhận chấp nhận đề xuất hợp lệ.');
    }
    if (getAuthSessionId() !== sessionId) return;
    message.success('Đã chấp nhận đề xuất thay đổi của Nhà sáng tạo.');
    onResolved();
  });

  const sendConnect = () => perform(async () => {
    const body = {
      expectedRevision: deal.revision,
      deliveryMethod: deliveryMethod || undefined,
      message: connectMessage.trim() || undefined,
    };
    const result = await dealService.sendConnectRequest(
      campaignId,
      deal.id,
      body,
      await writeKey(`${deal.id}:connect:${deal.revision}`, body),
    );
    if (getAuthSessionId() !== sessionId) return;
    onSent(manual ? result.invitationId : undefined, deliveryFeedback(result, 'lời mời kết nối'));
  }, true);

  const withdrawConnect = () => perform(async () => {
    const body = { expectedRevision: deal.revision };
    await dealService.withdrawConnectRequest(
      campaignId,
      deal.id,
      body,
      await writeKey(`${deal.id}:connect-withdraw:${deal.revision}`, body),
    );
    if (getAuthSessionId() !== sessionId) return;
    message.success('Đã thu hồi lời mời kết nối.');
    onSaved();
  });

  const cancel = (values: { reason: string }) => perform(async () => {
    const body = { expectedRevision: deal.revision, reason: values.reason.trim() };
    const result = await dealService.write(campaignId, deal.id, 'cancel', body, await writeKey(deal.id + ':cancel', body)) as Deal;
    if (result.status !== 'CANCELLED') throw new Error('Chưa xác nhận hồ sơ đã được hủy.');
    if (getAuthSessionId() !== sessionId) return;
    setCancelOpen(false); message.success('Đã hủy hồ sơ và vô hiệu hóa lời mời liên quan.'); onResolved();
  });

  return <div className="contact-proposal">
    <div className="contact-section-heading">
      <strong>{deal.channels.map(channel => `${channel.platform} · @${channel.username.replace(/^@+/, '')}`).join(' / ')}</strong>
      <div className="contact-section-heading-tags">
        {deal.proposal && (
          <span className="contact-source">
            Bản {deal.proposal.revision}
            {editing ? '' : deal.proposalDraft ? (published ? ' · Chưa gửi' : ' · Bản nháp') : accepted
              ? ' · Đã đồng ý'
              : counteroffer
                ? ' · Chờ bạn phản hồi'
                : deal.status === 'NEGOTIATING'
                  ? ' · Chờ Nhà sáng tạo phản hồi'
                  : ''}
          </span>
        )}
        <Tag color={editing ? 'purple' : deal.status === 'DECLINED' ? 'red' : deal.status === 'CONFIRMED' ? 'green' : accepted ? 'cyan' : published && !deal.invitationExpirationReason ? 'gold' : 'default'}>
          {editing ? 'Đang chỉnh sửa' : deal.invitationExpirationReason ? 'Hết hạn' : dealLabel(deal.status)}
        </Tag>
      </div>
    </div>
    {budgetExpired && <Alert type="warning" showIcon title={budgetExpirationMessage}
      description={mutable ? 'Cập nhật phí và gửi một bản đề xuất mới khi ngân sách cho phép.' : undefined} />}
    {deal.invitationExpirationReason === 'TIMEOUT' && <Alert type="warning" title="Đã hết hạn phản hồi. Hãy gửi lời mời mới nếu vẫn muốn hợp tác." />}
    {newer && <Alert type="warning" title="Đã có phiên bản mới. Nội dung đang nhập vẫn được giữ lại." description={<><NegotiationSummary deal={newer} />{newer.lastSentProposal && <ProposalComparison current={newer.lastSentProposal} previous={deal.lastSentProposal} />}</>} action={<Button onClick={onSaved}>Bỏ chỉnh sửa và tải lại</Button>} />}
    <NegotiationSummary deal={deal} />
    {deal.lastSentProposal && deal.previousSentProposal && <ProposalComparison current={deal.lastSentProposal} previous={deal.previousSentProposal} brandBudgetRemaining={availableToInvite} />}
    {deal.connectRequest?.status === 'INTERESTED' && !deal.proposal && (
      <Alert
        type="success"
        showIcon
        title="Nhà sáng tạo đã quan tâm lời mời kết nối!"
        description={deal.connectRequest.responseNote
          ? `Ghi chú từ Nhà sáng tạo: "${deal.connectRequest.responseNote}". Hãy soạn đề xuất hợp tác chính thức (OFFER) để bắt đầu thương lượng.`
          : 'Hãy soạn đề xuất hợp tác chính thức (OFFER) để gửi phí, hạng mục bàn giao và điều khoản.'}
      />
    )}
    {showConnectChoice && (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <Segmented
          value={outreachMode}
          disabled={busy}
          onChange={v => { setError(''); setOutreachMode(v as 'connect' | 'offer'); }}
          options={[
            { label: 'Gửi lời mời kết nối', value: 'connect' },
            { label: 'Gửi đề xuất hợp tác chính thức', value: 'offer' },
          ]}
        />
      </div>
    )}
    {error && <Alert showIcon type="error" title={error} action={<Button onClick={onSaved}>Tải lại trạng thái</Button>} />}
    {showConnectChoice && outreachMode === 'connect' ? (
      <>
      <div className="contact-proposal-grid">
        <div className="contact-proposal-left" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {connectStatus === 'SENT' && (
            <Alert
              type="info"
              showIcon
              title="Đã gửi lời mời kết nối · Đang chờ Nhà sáng tạo phản hồi"
              description="Lời mời kết nối không giữ ngân sách và chưa tạo hợp đồng. Bạn có thể thu hồi hoặc chuyển sang soạn đề xuất hợp tác chính thức."
              action={
                <Button size="small" danger loading={busy} onClick={() => void withdrawConnect()}>
                  Thu hồi lời mời
                </Button>
              }
            />
          )}
          {(connectStatus === 'WITHDRAWN' || connectStatus === 'EXPIRED') && (
            <Alert
              type="warning"
              showIcon
              title={connectStatus === 'EXPIRED' ? 'Lời mời kết nối trước đó đã hết hạn' : 'Lời mời kết nối trước đó đã thu hồi'}
              description="Bạn có thể gửi lại lời mời kết nối mới hoặc chuyển sang soạn đề xuất hợp tác chính thức."
            />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong>Lời nhắn kết nối ban đầu (tuỳ chọn)</strong>
            <Input.TextArea
              rows={4}
              maxLength={1000}
              aria-label="Lời nhắn kết nối"
              disabled={busy || connectStatus === 'SENT'}
              value={connectMessage}
              onChange={e => setConnectMessage(e.target.value)}
              placeholder="VD: Chào bạn, bên mình đang triển khai chiến dịch mới rất phù hợp với kênh của bạn. Nếu bạn quan tâm, mình sẽ gửi đề xuất hợp tác chi tiết."
            />
            <small className="contact-message-count">{connectMessage.length} / 1000</small>
          </div>
        </div>
        <aside className="contact-proposal-right">
          <div className="contact-delivery-section">
            <h3 className="contact-section-title">Cách gửi lời mời</h3>
            {availableMethods.length > 0 ? (
              <Select
                value={deliveryMethod}
                disabled={busy || connectStatus === 'SENT'}
                onChange={setDeliveryMethod}
                options={availableMethods.map(m => ({ value: m, label: deliveryMethodLabels[m] ?? m }))}
                style={{ width: '100%' }}
              />
            ) : <Alert type="warning" showIcon title="Chưa có kênh gửi khả dụng" />}
            <p className="contact-field-help">{channelDescription}</p>
          </div>
          <ProposalHistory history={history} />
        </aside>
      </div>
          {connectStatus !== 'SENT' && (
            <div className="contact-proposal-footer">
              {canCancel && <Button className="contact-proposal-footer-left" danger disabled={busy} onClick={() => setCancelOpen(true)}>{cancelLabel}</Button>}
              <Button
                type="primary"
                loading={busy}
                disabled={busy || !deliveryMethod || !availableMethods.includes(deliveryMethod)}
                onClick={() => void sendConnect()}
              >
                {busy ? 'Đang gửi…' : manual ? 'Tạo liên kết lời mời' : 'Gửi lời mời kết nối'}
              </Button>
            </div>
          )}
      </>
    ) : (
      <>

    <div className="contact-proposal-grid">
      <div className="contact-proposal-left">
        {editable && !published && (rateCards.length > 0 || !deal.proposal) && (
          <div className="contact-proposal-presets">
            {rateCards.length > 0 && (
              <div className="contact-reuse-proposal">
                <span>Áp dụng bảng giá</span>
                <Select
                  aria-label="Áp dụng gói từ bảng giá của Nhà sáng tạo"
                  placeholder="Chọn gói báo giá của Nhà sáng tạo"
                  value={undefined}
                  disabled={busy}
                  onChange={applyRateCard}
                  options={rateCards.map((pkg) => ({
                    value: pkg.id,
                    label: `${pkg.name} · ${pkg.priceVnd.toLocaleString('vi-VN')} ₫`,
                  }))}
                />
              </div>
            )}
            {!deal.proposal && (
              <div className="contact-reuse-proposal">
                <span>Mẫu lời mời</span>
                <Select<InvitationTemplateId>
                  aria-label="Mẫu lời mời"
                  placeholder="Chọn mẫu có sẵn"
                  virtual={false}
                  value={null}
                  disabled={busy}
                  onChange={applyTemplate}
                  options={Object.entries(invitationTemplates).map(([value, template]) => ({ value, label: template.label }))}
                />
                <small className="contact-template-note">Số liệu mẫu để demo. Có thể chỉnh trước khi gửi.</small>
              </div>
            )}
          </div>
        )}
        <ProposalFields form={form} deal={deal} initialValues={initialValues} mutable={editable} busy={busy} onDirty={() => setDirty(true)} onFinish={values => { if (editable && (!published || preparing)) void save(values); }} />
      </div>

      <aside className="contact-proposal-right">
        {deal.proposal && (
          <div className="contact-summary-card">
            <div className="contact-summary-head">
              <span>TÓM TẮT ĐỀ XUẤT</span>
              <span className="contact-summary-platform">{deal.channels.map(c => c.platform).join(', ')}</span>
            </div>
            <small>Lượt thương lượng · Thương hiệu {deal.brandResponseCount ?? '—'} · Nhà sáng tạo {deal.creatorResponseCount ?? '—'}</small>
            <div className="contact-summary-main">
              <strong>{(values?.units ?? deal.proposal.deliverables).reduce((sum, item) => sum + (item.quantity ?? 0), 0)} × Ấn phẩm</strong>
              <span className="contact-summary-fee">{(values ? values.fee : deal.proposal.fee)?.toLocaleString('vi-VN') ?? '—'} ₫</span>
            </div>
            <div className="contact-summary-divider" />
            <div className="contact-summary-meta">
              <span>KPI cam kết</span>
              <strong>{(values ? values.kpiTarget : deal.proposal.kpiTarget)?.toLocaleString('vi-VN') ?? 'Không áp dụng'}</strong>
            </div>
            {(values ? values.units?.[0]?.dueAt : deal.proposal.deliverables[0]?.dueAt) && (
              <div className="contact-summary-meta">
                <span>Hạn bàn giao</span>
                <strong>{new Date(values ? values.units[0].dueAt + ':00+07:00' : deal.proposal.deliverables[0].dueAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong>
              </div>
            )}
          </div>
        )}

        {mutable && <div className="contact-route-summary" aria-live="polite">
          <strong>{availableToInvite !== null ? `Ngân sách còn để mời · ${Math.max(0, availableToInvite).toLocaleString('vi-VN')} ₫`
            : budgetLoading ? 'Đang tải ngân sách chiến dịch…' : 'Chưa có ngân sách khả dụng để gửi lời mời.'}</strong>
          {remainingBudget != null && typeof fee === 'number' && <p>Sau khi chốt dự kiến · {(remainingBudget - fee).toLocaleString('vi-VN')} ₫</p>}
          {overBudget && <p role="alert">Phí đề xuất vượt ngân sách còn lại của chiến dịch. Hãy điều chỉnh mức phí.</p>}
          {availableToInvite === null && !budgetLoading && <Button type="link" size="small" onClick={onBudgetRefresh}>Tải lại ngân sách</Button>}
        </div>}

        <div className="contact-route-summary">
          <strong>Cách gửi lời mời</strong>
          {mutable && <Select aria-label="Cách gửi lời mời" value={deliveryMethod} placeholder="Chọn cách gửi" disabled={busy || !editable} onChange={setDeliveryMethod} options={availableMethods.map(value => ({ value, label: deliveryMethodLabels[value] }))} style={{ width: '100%', marginTop: 8 }} />}
          <p>{channelDescription}</p>
        </div>

        {!editing && delivery && <section className="contact-delivery"><strong>{delivery.emailStatus === 'NOT_REQUESTED' ? 'Đã tạo thông báo trong tài khoản InfluencerMatch · Không gửi email' : deliveryLabel(delivery.emailStatus)}</strong>{delivery.portalNotificationCreated && <p>Đã tạo thông báo lời mời trong hệ thống.</p>}{delivery.sentAt && <p>Đã gửi lúc: {new Date(delivery.sentAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} (giờ Việt Nam)</p>}
          {delivery.emailStatus === 'SENT' && <p>Email đã được gửi; chưa xác nhận người nhận đã đọc hoặc đồng ý.</p>}
          {delivery.active === false && <p>Lời mời này không còn hiệu lực. Trạng thái email không phải trạng thái đồng thuận của Nhà sáng tạo.</p>}
          <div className="contact-actions">
            {!budgetExpired && ['QUEUED', 'PROCESSING'].includes(delivery.emailStatus) && (
              <Button disabled={busy} onClick={() => void perform(async () => { const next = await dealService.delivery(delivery.invitationId); if (getAuthSessionId() === sessionId) setDelivery(next); })}>Kiểm tra trạng thái gửi</Button>
            )}
            {!budgetExpired && delivery.emailStatus === 'MANUAL_REQUIRED' && delivery.active !== false && <Button disabled={busy} onClick={() => void perform(async () => { const result = await dealService.manualLink(delivery.invitationId); if (getAuthSessionId() !== sessionId) return; setManualLink(result.link); })}>Lấy liên kết lời mời</Button>}
            {!budgetExpired && delivery.emailStatus === 'FAILED' && delivery.canRetry && <Button disabled={busy} onClick={() => void perform(async () => { const result = await dealService.retryEmail(delivery.invitationId); if (getAuthSessionId() === sessionId) setDelivery(result); })}>Thử gửi lại email</Button>}
            {delivery.emailStatus !== 'FAILED' && resendState.visible && (
              <Button title={resendState.reason} disabled={busy || !resendState.enabled} onClick={() => Modal.confirm({ title: 'Gửi lại email lời mời?', content: 'Giữ nguyên liên kết và thời hạn của lời mời, không tạo thỏa thuận mới. Tối đa 5 lần/giờ.', okText: 'Gửi lại email', cancelText: 'Hủy', onOk: () => perform(async () => { await dealService.resendEmail(delivery.invitationId); const next = await dealService.delivery(delivery.invitationId); if (getAuthSessionId() === sessionId) { setDelivery(next); message.success('Đã xếp hàng gửi lại email.'); } }) })}>Gửi lại email</Button>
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
        <ContractPolicyNotice />
        <ProposalHistory history={history} />
        {deal.collaborationId && (!deal.econtractInvitation || deal.contractStatus === 'SIGNED') && (
          <button type="button" className="contact-handover-link-btn" onClick={() => navigate('/collaboration')}>
            <span className="contact-handover-link-left">
              <span className="contact-handover-icon">✓</span>
              <span>Đi đến quản lý bàn giao</span>
            </span>
            <span aria-hidden="true">↗</span>
          </button>
        )}
      </aside>
    </div>
    {deal.contractStatus === 'DECLINED' && <Alert type="warning" title="Hợp đồng bị từ chối" />}
    {(mutable || canCancel) && <div className="contact-proposal-footer">
      {!editing && canCancel && <span className="contact-proposal-footer-left"><Button danger disabled={busy} onClick={() => setCancelOpen(true)}>{cancelLabel}</Button></span>}
      {editing && <Button disabled={busy} onClick={cancelEdit}>Hủy chỉnh sửa</Button>}
      {editable && !published && <Button loading={busy} disabled={!!newer || (!dirty && !!deal.proposal)} onClick={() => form.submit()}>Lưu bản nháp</Button>}
      {editing && !changed && <small>Bạn chưa thay đổi nội dung đề xuất.</small>}
      {editing && changed && !changes.valid && <small role="status">Hãy kiểm tra phí, KPI, điều khoản và ấn phẩm trước khi gửi.</small>}
      {editable && (deal.econtractAvailable || preparing) && <Button type="primary" loading={busy}
        disabled={!!newer || sendBlocked || !deliveryMethod || !availableMethods.includes(deliveryMethod) || (published && (!changed || !changes.valid))}
        onClick={() => preparing ? form.submit() : void reviewAndSend()}>
        {preparing ? 'Chuẩn bị hợp đồng ký tay' : published ? 'Gửi đề xuất mới' : 'Gửi lời mời'}
      </Button>}
      {mutable && published && !editing && !accepted && <Button type={counteroffer ? 'default' : 'primary'}
        disabled={busy || !!newer} onClick={() => { setEditing(true); setError(''); }}>Chỉnh sửa đề xuất</Button>}
      {!editing && mutable && counteroffer && canConfirm && deal.econtractAvailable && !deal.handSignatureRequired && !deal.invitationExpirationReason &&
        <Button type="primary" loading={busy} disabled={!!newer} onClick={() => void acceptCounteroffer()}>Chấp nhận đề xuất</Button>}
      {!editing && mutable && canConfirm && accepted && !deal.econtractInvitation && !deal.handSignatureRequired && deal.proposal && <Button type="primary" disabled={busy || !!newer} onClick={() => setConfirmOpen(true)}>Xác nhận hợp tác</Button>}
    </div>}
    {!editing && !deal.econtractAvailable && deal.proposal?.kind === 'OFFER' && (mutable || !!deal.collaborationId) &&
      <HandSignedContract deal={deal} brand disabled={!mutable || busy || dirty || !!newer}
        canSend={!sendBlocked && !!deliveryMethod && availableMethods.includes(deliveryMethod)}
        activeInvitation={!budgetExpired && !!delivery && delivery.active !== false}
        send={reviewAndSend} />}
    <Modal title="Xác nhận hợp tác" open={confirmOpen} onCancel={() => { if (!busy) setConfirmOpen(false); }} okText="Xác nhận hợp tác" cancelText="Để sau" confirmLoading={busy} onOk={() => confirmForm.submit()} destroyOnHidden>
      <Form form={confirmForm} layout="vertical" onFinish={values => void confirm(values)} disabled={busy}>
        <Form.Item name="contractPolicy" hidden initialValue="NONE"><Input /></Form.Item>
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
    </>)}
    <Modal title={cancelLabel} open={cancelOpen} onCancel={() => { if (!busy) setCancelOpen(false); }} okText="Xác nhận hủy" cancelText="Giữ lại" okButtonProps={{ danger: true }} confirmLoading={busy} onOk={() => cancelForm.submit()} destroyOnHidden>
      <p>Lời mời liên quan sẽ mất hiệu lực. Lịch sử được giữ lại; thao tác này không thực hiện thanh toán hoặc hoàn tiền.</p>
      {dirty && <Alert type="warning" title="Nội dung đang chỉnh chưa được lưu sẽ không được gửi." />}
      {error && <Alert type="error" title={error} />}
      <Form form={cancelForm} layout="vertical" disabled={busy} onFinish={values => void cancel(values)}><Form.Item name="reason" label="Lý do dừng hợp tác" rules={[{ required: true, whitespace: true, message: 'Nhập lý do hủy.' }]}><Input.TextArea rows={3} maxLength={1000} showCount /></Form.Item></Form>
    </Modal>
  </div>;
}
