import { wf, workflowLocale } from '../../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Card, Table, Tag, Avatar, Button, Input, Select, Space,
  Drawer, Descriptions, Modal, Form, Badge, message,
  Typography, Tooltip, Tabs, Spin, Alert, Divider, Grid, Pagination, Empty, Image,
} from "antd";
import type { TableColumnsType } from "antd";
import {
  SearchOutlined, CheckCircleOutlined, CloseCircleOutlined,
  EyeOutlined, StopOutlined, IdcardOutlined, LinkOutlined,
  ClockCircleOutlined, FileSearchOutlined,
  UserOutlined, ReloadOutlined,
} from "@ant-design/icons";
import { claimService } from "../../../services/api/claimService";
import { useRealtimePageSync } from "../../../hooks/useRealtimePageSync";
import type { ClaimResponse, ClaimStatus, ReviewRequest, ReviewEvidenceType } from "../../../types/api/claim.types";
import { getErrorMessage } from '../../../i18n/workflowErrors';
import "./CreatorClaimReviewPage.css";

const { Text, Title } = Typography;
const { TextArea } = Input;
const reviewEvidenceLabels: Record<ReviewEvidenceType, string> = {
  get ACCOUNT_SETTINGS() { return wf('managementSettingsPage'); },
  get SCREEN_SHARE() { return wf('screenSharing'); },
  get OTHER() { return wf('other'); },
  get NO_VALID_EVIDENCE() { return wf('noValidEvidence'); },
};
type ReviewFields = Omit<ReviewRequest, 'approved'>;

function ReviewEvidenceFields({ approving }: { approving: boolean }) {
  useTranslation('outreach');
  const types = Object.keys(reviewEvidenceLabels) as ReviewEvidenceType[];
  return <>
    <Form.Item name="reviewEvidenceType" label={wf('evidenceReviewed')}
      rules={[{ required: true, message: wf('selectEvidenceType') }]}>
      <Select options={types.filter(value => !approving || value !== 'NO_VALID_EVIDENCE')
        .map(value => ({ value, label: reviewEvidenceLabels[value] }))} />
    </Form.Item>
    <Form.Item name="reviewVerificationNote" label={wf('verificationMethod')}
      rules={[{ required: true, whitespace: true, message: wf('describeHowYouVerifiedTheEvidence') }]}>
      <TextArea rows={3} maxLength={2000}
        placeholder={wf('exampleCheckedIDAndAccessInSettings')} />
    </Form.Item>
    <Form.Item name="reason" label={approving ? wf('approvalReason') : wf('rejectionReason')}
      rules={[{ required: true, whitespace: true, message: wf('enterAReason') }]}>
      <TextArea rows={3} maxLength={2000} showCount />
    </Form.Item>
  </>;
}

function ownershipResult(claim: ClaimResponse) {
  if (claim.linkedToClaimant === undefined) return null;
  return claim.linkedToClaimant
    ? claim.verification?.status === 'VERIFIED'
      ? wf('channelStillLinkedWithValidVerification')
      : wf('channelStillLinkedWithoutValidVerification')
    : wf('channelNotLinkedToClaimant');
}

const STATUS_CFG: Record<ClaimStatus, { label: string; color: string; icon: React.ReactNode }> = {
  PENDING:  { get label() { return wf('pendingReview'); },  color: "#F59E0B", icon: <ClockCircleOutlined /> },
  APPROVED: { get label() { return wf('approved'); },   color: "#10B981", icon: <CheckCircleOutlined /> },
  REJECTED: { get label() { return wf('decline'); },    color: "#EF4444", icon: <CloseCircleOutlined /> },
  REVOKED:  { get label() { return wf('revoke'); },    color: "#64748B", icon: <StopOutlined /> },
};

function ClaimEvidencePreview({ claimId, imageId, index }: { claimId: string; imageId: string; index: number }) {
  useTranslation('outreach');
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let previewUrl: string | undefined;
    claimService.getEvidenceImage(claimId, imageId, controller.signal).then(image => {
      if (controller.signal.aborted) return;
      if (!['image/png', 'image/jpeg'].includes(image.type)) throw new Error(wf('invalidImage'));
      previewUrl = URL.createObjectURL(image);
      setUrl(previewUrl);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [claimId, imageId, retry]);

  if (failed) return <Button onClick={() => { setFailed(false); setRetry(retry + 1); }}>{wf('reloadImage')} {index + 1}</Button>;
  if (!url) return <Spin size="small" />;
  return <Image src={url} alt={wf('evidenceImage', { v0: index + 1 })} width={120} height={90}
    style={{ objectFit: 'contain', background: '#f8fafc', borderRadius: 6 }} />;
}

function ClaimDetailDrawer({
  claim, open, onClose, onApprove, onReject, onRevoke,
}: {
  claim: ClaimResponse | null; open: boolean; onClose: () => void;
  onApprove: (c: ClaimResponse) => void;
  onReject: (c: ClaimResponse) => void;
  onRevoke: (c: ClaimResponse) => void;
}) {
  useTranslation('outreach');
  const [detail, setDetail] = useState<ClaimResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setDetail(null);
    setDetailError('');
    if (open && claim?.id) {
      setLoading(true);
      claimService.getClaimById(claim.id)
        .then(value => { if (active) setDetail(value); })
        .catch(error => {
          if (active) setDetailError(getErrorMessage(error, wf('reloadBeforeDeciding')));
        })
        .finally(() => { if (active) setLoading(false); });
    } else {
      setDetail(null);
    }
    return () => { active = false; };
  }, [open, claim, retry]);

  const d = detail || claim;
  const screens = Grid.useBreakpoint();
  const isMobile = screens.md === false;
  if (!d) return null;
  const st = STATUS_CFG[d.status];

  return (
    <Drawer
      open={open} onClose={onClose} width={isMobile ? "100vw" : 600}
      title={
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <FileSearchOutlined style={{ color: "#7C3AED", fontSize: 18 }} />
          <span style={{ fontWeight: 700 }}>{wf('claimDetails')}</span>
          <Tag icon={st.icon} style={{ background: st.color + "18", border: `1px solid ${st.color}40`, color: st.color, borderRadius: 20, fontWeight: 700, fontSize: 11 }}>
            {st.label}
          </Tag>
        </div>
      }
      destroyOnClose
      footer={
        !detail || loading || detailError ? null : d.status === "PENDING" ? (
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button icon={<CloseCircleOutlined />} onClick={() => { onClose(); onReject(d); }}
              style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#EF4444", fontWeight: 700 }}>
              {wf('decline')}
            </Button>
            <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => { onClose(); onApprove(d); }}
              style={{ background: "linear-gradient(135deg,#10B981,#059669)", border: "none", fontWeight: 700 }}>
              {wf('approveClaim')}
            </Button>
          </Space>
        ) : d.status === "APPROVED" ? (
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button icon={<StopOutlined />} onClick={() => { onClose(); onRevoke(d); }}
              style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#EF4444", fontWeight: 700 }}>
              {wf('revokeEvidence')}
            </Button>
          </Space>
        ) : null
      }
    >
      {loading ? (
        <div style={{ textAlign: "center", padding: 60 }}><Spin size="large" /></div>
      ) : detailError ? <Alert type="error" title={wf('couldNotLoadEvidence')} description={detailError} action={<Button onClick={() => setRetry(value => value + 1)}>{wf('retry')}</Button>} /> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <Card size="small" bordered={false}
            style={{ background: "linear-gradient(135deg,#F3E8FF,#F0FDF4)", border: "1px solid #DDD6FE", borderRadius: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <Avatar src={d.creatorAvatar} size={48} icon={<UserOutlined />}
                style={{ border: "2px solid #8B5CF6", flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 15, color: "#0F172A" }}>
                  {d.creatorName || d.creatorHandle || "Creator"}
                </div>
                <div style={{ color: "#7C3AED", fontSize: 12, fontWeight: 600 }}>{d.creatorHandle}</div>
                {d.creatorFollowers && (
                  <div style={{ color: "#64748B", fontSize: 11 }}>{d.creatorFollowers.toLocaleString()} followers</div>
                )}
              </div>
            </div>
          </Card>

          <div>
            <Title level={5} style={{ color: "#334155", marginBottom: 10, fontSize: 13 }}>{wf('claimant')}</Title>
            <Descriptions column={isMobile ? 1 : 2} size="small" bordered
              labelStyle={{ color: "#64748B", fontSize: 12 }}
              contentStyle={{ color: "#0F172A", fontWeight: 600, fontSize: 12 }}>
              <Descriptions.Item label={wf('fullName')}>{d.claimantName || "—"}</Descriptions.Item>
              <Descriptions.Item label="Email">{d.claimantEmail || "—"}</Descriptions.Item>
              <Descriptions.Item label={wf('submitted')} span={2}>
                {d.submittedAt ? new Date(d.submittedAt).toLocaleString(workflowLocale()) : "—"}
              </Descriptions.Item>
            </Descriptions>
          </div>

          <Divider style={{ margin: "4px 0" }} />

          <div>
            <Title level={5} style={{ color: "#334155", marginBottom: 10, fontSize: 13 }}>{wf('verificationEvidence')}</Title>
            {d.evidenceType || d.evidenceUrl || d.evidenceNote || !!d.evidenceImages?.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {d.evidenceType && (
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <IdcardOutlined style={{ color: "#7C3AED" }} />
                    <Text style={{ fontSize: 13 }}>{wf('type')} <strong>{d.evidenceType}</strong></Text>
                  </div>
                )}
                {(d.evidenceUrls?.length ? d.evidenceUrls : d.evidenceUrl ? [d.evidenceUrl] : []).map(url => (
                  <div key={url} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <LinkOutlined style={{ color: "#7C3AED" }} />
                    <a key={url} href={url} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: "#7C3AED", overflowWrap: "anywhere" }}>
                      {url}
                    </a>
                  </div>
                ))}
                {!!(open && detail?.evidenceImages?.length) && (
                  <Space wrap>
                    {detail.evidenceImages.map((image, index) => (
                      <ClaimEvidencePreview key={`${detail.id}:${image.id}`} claimId={detail.id} imageId={image.id} index={index} />
                    ))}
                  </Space>
                )}
                {d.evidenceNote && (
                  <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, padding: "10px 12px", fontSize: 13, color: "#334155", lineHeight: 1.6 }}>
                    {d.evidenceNote}
                  </div>
                )}
              </div>
            ) : (
              <Alert message={wf('noAttachments')} type="warning" showIcon />
            )}
          </div>

          {d.cooperationInvitationId && <Text type="secondary">{wf('invitationID')} {d.cooperationInvitationId}</Text>}
          {d.reviewedAt && <Descriptions title={wf('decision')} size="small" column={1}>
            <Descriptions.Item label={wf('reviewer')}>{d.reviewedBy || wf('notRecorded')}</Descriptions.Item>
            <Descriptions.Item label={wf('time')}>{new Date(d.reviewedAt).toLocaleString(workflowLocale())}</Descriptions.Item>
            <Descriptions.Item label={wf('evidenceType')}>
              {d.reviewEvidenceType ? reviewEvidenceLabels[d.reviewEvidenceType] : wf('notRecorded')}
            </Descriptions.Item>
            <Descriptions.Item label={wf('verificationMethod')}>{d.reviewVerificationNote || wf('notRecorded')}</Descriptions.Item>
            <Descriptions.Item label={wf('decisionReason')}>{d.reason || wf('notRecorded')}</Descriptions.Item>
          </Descriptions>}
          {d.status === "REVOKED" && d.revokeReason &&
            <Alert type="error" showIcon title={wf('revocationReason')} description={d.revokeReason} />}
          {ownershipResult(d) && <Alert type="info" showIcon title={wf('currentChannelLink')}
            description={ownershipResult(d)} />}
        </div>
      )}
    </Drawer>
  );
}

function ApproveModal({ claim, open, onClose, onDone }: { claim: ClaimResponse | null; open: boolean; onClose: () => void; onDone: (u: ClaimResponse) => void }) {
  useTranslation('outreach');
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm<ReviewFields>();
  useEffect(() => { if (open) form.resetFields(); }, [open, claim?.id, form]);
  const handleConfirm = async (values: ReviewFields) => {
    if (!claim) return;
    try {
      setLoading(true);
      const updated = await claimService.reviewClaim(claim.id, {
        approved: true,
        ...values,
      });
      message.success(wf('ownershipDecisionRecorded'));
      onDone(updated); onClose();
    } catch (err: any) {
      message.error(getErrorMessage(err, wf('approvalUnconfirmedReloadBeforeRetrying')));
      if (err?.response?.status === 409) { onDone(claim); onClose(); }
    } finally { setLoading(false); }
  };
  return (
    <Modal open={open} onCancel={onClose} footer={null} width={440}
      title={<div style={{ display: "flex", alignItems: "center", gap: 8 }}><CheckCircleOutlined style={{ color: "#10B981", fontSize: 18 }} /><span style={{ fontWeight: 700 }}>{wf('approveClaimLabel987')}</span></div>}>
      <div style={{ padding: "8px 0" }}>
        <Alert type="success" showIcon message={wf('thisVerifiesTheCreatorSOwnership')} style={{ marginBottom: 16 }} />
        {claim && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#F0FDF4", border: "1px solid #A7F3D0", borderRadius: 10, marginBottom: 16 }}>
            <Avatar src={claim.creatorAvatar} icon={<UserOutlined />} size={40} />
            <div>
              <div style={{ fontWeight: 700, color: "#0F172A" }}>{claim.creatorName || claim.creatorHandle}</div>
              <div style={{ fontSize: 12, color: "#064E3B" }}>{claim.claimantEmail}</div>
            </div>
          </div>
        )}
        <Form form={form} layout="vertical" disabled={loading} onFinish={handleConfirm}>
        <ReviewEvidenceFields approving />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Button onClick={onClose}>{wf('cancel')}</Button>
          <Button loading={loading} htmlType="submit"
            style={{ background: "linear-gradient(135deg,#10B981,#059669)", border: "none", color: "#fff", fontWeight: 700 }}>
            {wf('confirmApproval')}
          </Button>
        </div>
        </Form>
      </div>
    </Modal>
  );
}

function RejectModal({ claim, open, onClose, onDone }: { claim: ClaimResponse | null; open: boolean; onClose: () => void; onDone: (u: ClaimResponse) => void }) {
  useTranslation('outreach');
  const [form] = Form.useForm<ReviewFields>();
  const [loading, setLoading] = useState(false);
  useEffect(() => { if (open) form.resetFields(); }, [open, claim?.id, form]);
  const handleConfirm = async (values: ReviewFields) => {
    if (!claim) return;
    try {
      setLoading(true);
      const updated = await claimService.reviewClaim(claim.id, { approved: false, ...values });
      message.success(wf('claimRejected'));
      onDone(updated); onClose(); form.resetFields();
    } catch (err: any) {
      message.error(getErrorMessage(err, wf('rejectionUnconfirmedReloadBeforeRetrying')));
      if (err?.response?.status === 409) { onDone(claim); onClose(); }
    } finally { setLoading(false); }
  };
  return (
    <Modal open={open} onCancel={onClose} footer={null} width={480}
      title={<div style={{ display: "flex", alignItems: "center", gap: 8 }}><CloseCircleOutlined style={{ color: "#EF4444", fontSize: 18 }} /><span style={{ fontWeight: 700 }}>{wf('rejectClaim')}</span></div>}>
      <Alert type="error" showIcon message={wf('theCreatorWillNotReceiveOwnership')} style={{ margin: "12px 0 16px" }} />
      <Form form={form} layout="vertical" disabled={loading} onFinish={handleConfirm}>
        <ReviewEvidenceFields approving={false} />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Button onClick={onClose}>{wf('cancel')}</Button>
          <Button loading={loading} htmlType="submit"
            style={{ background: "#EF4444", border: "none", color: "#fff", fontWeight: 700 }}>
            {wf('confirmRejection')}
          </Button>
        </div>
      </Form>
    </Modal>
  );
}

function RevokeModal({ claim, open, onClose, onDone }: { claim: ClaimResponse | null; open: boolean; onClose: () => void; onDone: (u: ClaimResponse) => void }) {
  useTranslation('outreach');
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const handleConfirm = async () => {
    if (!claim) return;
    try {
      const values = await form.validateFields();
      setLoading(true);
      const updated = await claimService.revokeClaim(claim.id, { reason: values.reason });
      message.success(updated.linkedToClaimant === true
        ? wf('evidenceRevokedChannelStillLinked')
        : updated.linkedToClaimant === false ? wf('evidenceRevokedAndChannelUnlinked')
        : wf('evidenceRevokedCheckChannelLink'));
      onDone(updated); onClose(); form.resetFields();
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(getErrorMessage(err, wf('revocationUnconfirmedReloadBeforeRetrying')));
      if (err?.response?.status === 409) { onDone(claim); onClose(); }
    } finally { setLoading(false); }
  };
  return (
    <Modal open={open} onCancel={onClose} footer={null} width={480}
      title={<div style={{ display: "flex", alignItems: "center", gap: 8 }}><StopOutlined style={{ color: "#EF4444", fontSize: 18 }} /><span style={{ fontWeight: 700 }}>{wf('revokeManualEvidence')}</span></div>}>
      <Alert type="warning" showIcon message={wf('ownershipWillRemainIfIndependentValidEvidence')} style={{ margin: "12px 0 16px" }} />
      <Form form={form} layout="vertical">
        <Form.Item name="reason" label={wf('revocationReasonLabel1001')} rules={[{ required: true, message: wf('enterAReasonForRevocation') }]}>
          <TextArea rows={4} placeholder={wf('fraudLostOwnership')} style={{ resize: "none" }} />
        </Form.Item>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Button onClick={onClose}>{wf('cancel')}</Button>
          <Button loading={loading} onClick={handleConfirm}
            style={{ background: "#EF4444", border: "none", color: "#fff", fontWeight: 700 }}>
            {wf('confirmRevocation')}
          </Button>
        </div>
      </Form>
    </Modal>
  );
}

export default function CreatorClaimReviewPage() {
  useTranslation('outreach');
  const screens = Grid.useBreakpoint();
  const isMobile = screens.md === false;
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [claims, setClaims] = useState<ClaimResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [serverSearch, setServerSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setServerSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const [statusFilter, setStatusFilter] = useState<ClaimStatus | "ALL">("ALL");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedClaim, setSelectedClaim] = useState<ClaimResponse | null>(null);
  const [approveTarget, setApproveTarget] = useState<ClaimResponse | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ClaimResponse | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ClaimResponse | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const loadVersion = useRef(0);

  const fetchClaims = useCallback(async (p = 1) => {
    const version = ++loadVersion.current;
    try {
      setLoading(true);
      setLoadError(null);
      const statusParam = tab === "pending" ? "PENDING" : statusFilter !== "ALL" ? statusFilter : undefined;
      const res = await claimService.getClaims({ status: statusParam as any, page: p - 1, size: 10, q: serverSearch || undefined });
      if (version !== loadVersion.current) return;
      const list = res.items ?? res.content ?? (Array.isArray(res) ? res : []);
      setClaims(list);
      setTotal(res.totalElements ?? list.length);
    } catch (err) {
      if (version !== loadVersion.current) return;
      setClaims([]);
      setTotal(0);
      setLoadError(getErrorMessage(err, wf('unableToLoadClaimsRetry')));
    } finally { if (version === loadVersion.current) setLoading(false); }
  }, [tab, statusFilter, serverSearch]);

  useEffect(() => { setPage(1); void fetchClaims(1); }, [fetchClaims]);

  useRealtimePageSync(() => { void fetchClaims(page); });

  const handleActionDone = (updated: ClaimResponse) => {
    void fetchClaims(page);
  };

  const filtered = claims;

  const pendingCount = claims.filter(c => c.status === "PENDING").length;

  const columns: TableColumnsType<ClaimResponse> = [
    {
      title: "Creator", key: "creator", ellipsis: true,
      render: (_, r) => (
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <Avatar src={r.creatorAvatar} icon={<UserOutlined />} size={36} style={{ border: "1.5px solid rgba(124, 58, 237,0.3)", flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: "#0F172A", lineHeight: 1.25, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {r.creatorName || r.creatorHandle || wf('unnamedChannel')}
            </div>
            {!r.creatorName && !r.creatorHandle && <code style={{ overflowWrap: 'anywhere', fontSize: 11 }}>{r.creatorId}</code>}
            <div style={{ fontSize: 11, color: "#7C3AED", fontWeight: 600 }}>{r.creatorHandle}</div>
          </div>
        </div>
      ),
    },
    {
      title: wf('claimantLabel1006'), key: "claimant", ellipsis: true,
      render: (_, r) => (
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 12, color: "#334155", overflowWrap: 'anywhere' }}>{r.claimantName || r.claimantId || "—"}</div>
          <div style={{ fontSize: 11, color: "#64748B", overflowWrap: 'anywhere' }}>{r.claimantEmail || "—"}</div>
        </div>
      ),
    },
    {
      title: wf('platform'), dataIndex: "creatorPlatform", key: "platform", width: 100,
      render: (v: string) => v ? <Tag color="geekblue" style={{ borderRadius: 6, fontWeight: 700, marginInlineEnd: 0 }}>{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: wf('submitted'), dataIndex: "submittedAt", key: "submittedAt", width: 110,
      render: (v: string) => <Text style={{ fontSize: 12, color: "#64748B", whiteSpace: "nowrap" }}>{v ? new Date(v).toLocaleDateString(workflowLocale()) : "—"}</Text>,
    },
    {
      title: wf('status'), dataIndex: "status", key: "status", width: 115,
      render: (status: ClaimStatus) => {
        const cfg = STATUS_CFG[status];
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
            <Badge color={cfg.color} />
            <span style={{ color: cfg.color, fontWeight: 600, fontSize: 12 }}>{cfg.label}</span>
          </div>
        );
      },
    },
    {
      title: wf('actions'), key: "actions", width: 124,
      render: (_, record) => (
        <Space size={6}>
          <Tooltip title={wf('viewEvidence')}>
            <Button size="small" icon={<EyeOutlined />}
              onClick={e => { e.stopPropagation(); setSelectedClaim(record); setDrawerOpen(true); }}
              style={{ background: "#F3E8FF", border: "1px solid #DDD6FE", color: "#7C3AED" }} />
          </Tooltip>
          {record.status === "PENDING" && (
            <>
              <Tooltip title={wf('approve')}>
                <Button size="small" icon={<CheckCircleOutlined />}
                  onClick={e => { e.stopPropagation(); setApproveTarget(record); }}
                  style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.25)", color: "#10B981" }} />
              </Tooltip>
              <Tooltip title={wf('decline')}>
                <Button size="small" icon={<CloseCircleOutlined />}
                  onClick={e => { e.stopPropagation(); setRejectTarget(record); }}
                  style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", color: "#EF4444" }} />
              </Tooltip>
            </>
          )}
          {record.status === "APPROVED" && (
            <Tooltip title={wf('revoke')}>
              <Button size="small" icon={<StopOutlined />}
                onClick={e => { e.stopPropagation(); setRevokeTarget(record); }}
                style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", color: "#EF4444" }} />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  const tableContent = (
    <Spin spinning={loading}>
      {isMobile ? (
        filtered.length === 0 ? (
          <Empty description={wf('noClaims')} />
        ) : (
          <div className="claims-mobile-list">
            {filtered.map((record) => {
              const cfg = STATUS_CFG[record.status];
              return (
                <div
                  key={record.id}
                  className="claims-mobile-card"
                  onClick={() => { setSelectedClaim(record); setDrawerOpen(true); }}
                >
                  <div className="claims-mobile-top">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <Avatar src={record.creatorAvatar} icon={<UserOutlined />} size={36} style={{ border: "1.5px solid rgba(124, 58, 237,0.3)", flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: "#0F172A", wordBreak: "break-word" }}>
                          {record.creatorName || record.creatorHandle || wf('unnamedChannel')}
                        </div>
                        <div style={{ fontSize: 11.5, color: "#7C3AED", fontWeight: 600 }}>{record.creatorHandle}</div>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
                      <Badge color={cfg.color} />
                      <span style={{ color: cfg.color, fontWeight: 600, fontSize: 12 }}>{cfg.label}</span>
                    </div>
                  </div>
                  <div className="claims-mobile-meta">
                    {record.creatorPlatform && <Tag color="geekblue" style={{ borderRadius: 6, fontWeight: 700, marginInlineEnd: 0 }}>{record.creatorPlatform}</Tag>}
                    <span>{record.claimantName || record.claimantEmail || "—"}</span>
                    <span>· {record.submittedAt ? new Date(record.submittedAt).toLocaleDateString(workflowLocale()) : "—"}</span>
                  </div>
                  <div className="claims-mobile-actions" onClick={e => e.stopPropagation()}>
                    <Button size="small" icon={<EyeOutlined />}
                      onClick={() => { setSelectedClaim(record); setDrawerOpen(true); }}
                      style={{ background: "#F3E8FF", border: "1px solid #DDD6FE", color: "#7C3AED" }}>
                      Xem
                    </Button>
                    {record.status === "PENDING" && (
                      <>
                        <Button size="small" icon={<CheckCircleOutlined />}
                          onClick={() => setApproveTarget(record)}
                          style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.25)", color: "#10B981" }}>
                          {wf('approve')}
                        </Button>
                        <Button size="small" icon={<CloseCircleOutlined />}
                          onClick={() => setRejectTarget(record)}
                          style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", color: "#EF4444" }}>
                          {wf('decline')}
                        </Button>
                      </>
                    )}
                    {record.status === "APPROVED" && (
                      <Button size="small" icon={<StopOutlined />}
                        onClick={() => setRevokeTarget(record)}
                        style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", color: "#EF4444" }}>
                        {wf('revoke')}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
              <Pagination
                current={page}
                pageSize={10}
                total={total}
                size="small"
                onChange={value => { setPage(value); void fetchClaims(value); }}
                showTotal={t => wf('claims', { v0: t })}
              />
            </div>
          </div>
        )
      ) : (
        <Table
          columns={columns} dataSource={filtered} rowKey="id" size="middle"
          pagination={{ current: page, pageSize: 10, total, onChange: value => { setPage(value); void fetchClaims(value); }, showTotal: t => wf('claims', { v0: t }) }}
          onRow={record => ({ onClick: () => { setSelectedClaim(record); setDrawerOpen(true); }, style: { cursor: "pointer" } })}
        />
      )}
    </Spin>
  );

  const filterBar = (showStatus = false) => (
    <div className="claims-filter-bar">
      <Input prefix={<SearchOutlined style={{ color: "#94A3B8" }} />}
        placeholder={wf('searchThisPageByChannelOrClaimant')}
        value={search} onChange={e => setSearch(e.target.value)}
        style={{ width: isMobile ? "100%" : 340, borderRadius: 8 }} allowClear />
      {showStatus && (
        <Select value={statusFilter} onChange={setStatusFilter} style={{ width: isMobile ? "100%" : 180 }}>
          <Select.Option value="ALL">{wf('allStatuses')}</Select.Option>
          <Select.Option value="APPROVED">{wf('approved')}</Select.Option>
          <Select.Option value="REJECTED">{wf('decline')}</Select.Option>
          <Select.Option value="REVOKED">{wf('revoke')}</Select.Option>
        </Select>
      )}
    </div>
  );

  return (
    <div className="claims-review-page">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 16, marginBottom: 20 }}>
        <div>
          <div style={{ color: "#0F172A", fontWeight: 800, fontSize: 22 }}>
            {wf('channelOwnershipReview')}
          </div>
          <div style={{ color: "#64748B", fontSize: 13, marginTop: 4 }}>
            {wf('reviewEvidenceRecordDecisionsAndProtectOwnership')}
          </div>
        </div>
        <Button
          icon={<ReloadOutlined spin={loading} />}
          onClick={() => void fetchClaims(page)}
          style={{ borderRadius: 8, fontWeight: 600 }}
        >
          {wf('refreshList')}
        </Button>
      </div>

      <div className="dm-flow-highlights">
        <article><strong>{wf('twoVerificationMethods')}</strong><p>{wf('verifyPlatformAccessOrReviewCreatorEvidence')}</p></article>
        <article><strong>{wf('evidenceBasedDecisions')}</strong><p>{wf('explainApprovalRejectionOrRevocationThisDoes')}</p></article>
        <article><strong>{wf('reviewHistory')}</strong><p>{wf('independentValidEvidenceIsCheckedBeforeUnlinking')}</p></article>
      </div>
      {loadError && (
        <Alert
          type="error" showIcon style={{ marginBottom: 16, borderRadius: 10 }}
          title={wf('unableToLoadChannelClaims')}
          description={loadError}
          action={<Button size="small" onClick={() => fetchClaims(page)}>{wf('retry')}</Button>}
        />
      )}

      <Card variant="borderless" className="claims-review-card" styles={{ body: { padding: 0 } }}>
        <Tabs activeKey={tab} onChange={v => { setTab(v as "pending" | "history"); setSearch(""); }}
          size="middle"
          tabBarStyle={{ padding: "0 20px", marginBottom: 0, borderBottom: "1px solid #EEF0F6", background: "#FAFAFD" }}
          items={[
            {
              key: "pending",
              label: (
                <span style={{ fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}>
                  <ClockCircleOutlined />
                  {wf('pendingReview')}
                  {pendingCount > 0 && (
                    <span style={{ background: "#EF4444", color: "#fff", borderRadius: "50%", width: 18, height: 18, fontSize: 10, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                      {pendingCount}
                    </span>
                  )}
                </span>
              ),
              children: <div className="claims-tab-body">{filterBar(false)}{tableContent}</div>,
            },
            {
              key: "history",
              label: (
                <span style={{ fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}>
                  <FileSearchOutlined />
                  {wf('history')}
                </span>
              ),
              children: <div className="claims-tab-body">{filterBar(true)}{tableContent}</div>,
            },
          ]}
        />
      </Card>

      <ClaimDetailDrawer claim={selectedClaim} open={drawerOpen} onClose={() => setDrawerOpen(false)}
        onApprove={c => { setDrawerOpen(false); setApproveTarget(c); }}
        onReject={c => { setDrawerOpen(false); setRejectTarget(c); }}
        onRevoke={c => { setDrawerOpen(false); setRevokeTarget(c); }}
      />
      <ApproveModal claim={approveTarget} open={!!approveTarget} onClose={() => setApproveTarget(null)} onDone={handleActionDone} />
      <RejectModal claim={rejectTarget} open={!!rejectTarget} onClose={() => setRejectTarget(null)} onDone={handleActionDone} />
      <RevokeModal claim={revokeTarget} open={!!revokeTarget} onClose={() => setRevokeTarget(null)} onDone={handleActionDone} />
    </div>
  );
}
