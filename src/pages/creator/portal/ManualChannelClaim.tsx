import { wf } from '../../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Empty, Form, Input, Modal, Radio, Select, Space } from 'antd';
import { LinkOutlined, MinusCircleOutlined, PlusOutlined, SafetyCertificateOutlined, UploadOutlined } from '@ant-design/icons';
import { claimService, type ClaimChannel } from '../../../services/api/claimService';
import { getErrorMessage } from '../../../i18n/workflowErrors';
import type { CooperationTarget } from '../../../services/cooperationContinuation';
import './CreatorPortalPage.css';

export function httpUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
}

const platforms = ['FACEBOOK', 'INSTAGRAM', 'TIKTOK'];
const megabyte = 1024 * 1024;

interface Props {
  initialPlatform?: string;
  initialQuery?: string;
  invitation?: { token: string; target: CooperationTarget };
  onClose: () => void;
  onSubmitted: () => void;
}

interface Evidence {
  evidenceUrls: string[];
  note: string;
}

function ImagePreview({ file, index }: { file: File; index: number }) {
  useTranslation('outreach');
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const previewUrl = URL.createObjectURL(file);
    setUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [file]);
  return <img src={url} alt={wf('evidenceImage', { v0: index + 1 })} title={file.name} width={88} height={68}
    style={{ display: 'block', objectFit: 'contain', border: '1px solid #e2e8f0', borderRadius: 6 }} />;
}

export default function ManualChannelClaim({ initialPlatform, initialQuery, invitation, onClose, onSubmitted }: Props) {
  useTranslation('outreach');
  const [form] = Form.useForm<Evidence>();
  const [platform, setPlatform] = useState(initialPlatform ?? 'FACEBOOK');
  const [query, setQuery] = useState(initialQuery ?? '');
  const [results, setResults] = useState<ClaimChannel[] | null>(null);
  const [selected, setSelected] = useState<string>();
  const [lookingUp, setLookingUp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const lookup = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const creatorId = invitation?.target.creatorId ?? selected;
  useEffect(() => () => lookup.current?.abort(), []);

  function addImages(files: FileList | null) {
    if (!files?.length || saving.current) return;
    const next = [...images, ...files];
    const linkCount = (form.getFieldValue('evidenceUrls') ?? []).filter((url: string) => url?.trim()).length;
    if (next.length + linkCount > 5) {
      setError(wf('upToLinksAndImagesCombined'));
    } else if (next.some(file => !['image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > 5 * megabyte)) {
      setError(wf('choosePNGOrJPGUpToMB'));
    } else if (next.reduce((size, file) => size + file.size, 0) > 10 * megabyte) {
      setError(wf('imagesMustTotalMBOrLess'));
    } else {
      setImages(next);
      setError('');
    }
  }

  function resetSearch() {
    lookup.current?.abort();
    setLookingUp(false);
    setResults(null);
    setSelected(undefined);
    setError('');
  }

  async function findChannel(value: string) {
    resetSearch();
    if (!value.trim()) {
      setError(wf('enterUsernameOrChannelID'));
      return;
    }
    const controller = new AbortController();
    lookup.current = controller;
    setLookingUp(true);
    try {
      const items = await claimService.lookupChannels(platform, value.trim(), controller.signal);
      if (!controller.signal.aborted) setResults(items);
    } catch (cause) {
      if (!controller.signal.aborted) setError(getErrorMessage(cause, wf('checkUsernameOrChannelIDAndRetry')));
    } finally {
      if (!controller.signal.aborted) setLookingUp(false);
    }
  }

  async function submit(values: Evidence) {
    if (!creatorId || saving.current) return;
    const evidenceUrls = (values.evidenceUrls ?? []).map(url => url?.trim()).filter(Boolean);
    const evidenceCount = evidenceUrls.length + images.length;
    if (evidenceCount < 1 || evidenceCount > 5) {
      setError(wf('submitLinksOrImages'));
      return;
    }
    saving.current = true;
    setSubmitting(true);
    setError('');
    try {
      const claim = await claimService.submitClaim(creatorId, {
        evidenceUrls,
        note: values.note.trim(),
        cooperationInvitationToken: invitation?.token,
      }, images);
      if (claim.status !== 'PENDING') throw new Error(wf('pendingClaimUnconfirmed'));
      onSubmitted();
    } catch (cause) {
      setError(getErrorMessage(cause, wf('checkChannelClaimsBeforeRetrying')));
    } finally {
      saving.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      centered
      width={580}
      className="manual-claim-modal"
      onCancel={onClose}
      footer={null}
      closable={!submitting}
      mask={{ closable: !submitting }}
      keyboard={!submitting}
      title={
        <div className="manual-claim-modal-header">
          <div className="manual-claim-modal-icon">
            <SafetyCertificateOutlined />
          </div>
          <div>
            <div className="manual-claim-modal-title">{wf('submitEvidenceManually')}</div>
            <div className="manual-claim-modal-subtitle">
              {wf('findYourChannelAndSubmitLinksOr')}
            </div>
          </div>
        </div>
      }
    >
      <div className="manual-claim-body">
        {error && <Alert showIcon type="error" title={error} />}

        <div className="manual-claim-section">
          <div className="manual-claim-step-header">
            <span className="manual-claim-step-badge">1</span>
            <span>{wf('choosePlatformFindChannel')}</span>
          </div>

          {invitation ? (
            <div className="manual-claim-invite-box">
              <div className="manual-claim-invite-label">{wf('invitedChannel')}</div>
              <div className="manual-claim-invite-value">
                {invitation.target.platform} · {invitation.target.username || invitation.target.creatorId}
              </div>
            </div>
          ) : (
            <div className="manual-claim-lookup-stack">
              <div className="manual-claim-lookup-grid">
                <div>
                  <label className="manual-claim-field-label">{wf('platform')}</label>
                  <Select
                    aria-label={wf('platform')}
                    value={platform}
                    disabled={submitting}
                    style={{ width: '100%' }}
                    options={platforms.map(value => ({ value, label: value }))}
                    onChange={value => { setPlatform(value); resetSearch(); }}
                  />
                </div>
                <div>
                  <label className="manual-claim-field-label">{wf('usernameOrChannelID')}</label>
                  <Input.Search
                    aria-label={wf('usernameOrChannelID')}
                    placeholder={wf('exampleUsernameOrChannelID')}
                    enterButton={wf('search')}
                    maxLength={255}
                    loading={lookingUp}
                    disabled={submitting}
                    value={query}
                    onChange={event => { setQuery(event.target.value); resetSearch(); }}
                    onSearch={findChannel}
                  />
                </div>
              </div>

              {results?.length === 0 && (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={wf('noEligibleChannelFoundCheckUsernameOr')}
                />
              )}

              {!!results?.length && (
                <Radio.Group
                  name="claim-channel"
                  aria-label={wf('selectChannelForEvidence')}
                  value={selected}
                  disabled={submitting}
                  style={{ width: '100%' }}
                  onChange={event => setSelected(event.target.value)}
                >
                  <div className="manual-claim-results-list">
                    {results.map(channel => {
                      const profile = httpUrl(channel.profileUrl);
                      const isSelected = selected === channel.id;
                      return (
                        <label
                          key={channel.id}
                          className={`manual-claim-channel-card${isSelected ? ' is-selected' : ''}`}
                        >
                          <Radio value={channel.id}>
                            <span className="manual-claim-channel-name">
                              {channel.displayName || channel.userName}
                            </span>
                            <span className="manual-claim-channel-meta">
                              @{channel.userName} · {channel.externalId}
                            </span>
                          </Radio>
                          {profile && (
                            <a
                              className="manual-claim-channel-link"
                              href={profile}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {wf('openChannel')}
                            </a>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </Radio.Group>
              )}
            </div>
          )}
        </div>

        <Form<Evidence>
          form={form}
          layout="vertical"
          disabled={submitting}
          initialValues={{ evidenceUrls: [''] }}
          onFinish={submit}
          className="manual-claim-form"
        >
          <div className="manual-claim-section manual-claim-section--white">
            <div className="manual-claim-step-header">
              <span className="manual-claim-step-badge">2</span>
              <span>{wf('ownershipEvidence')}</span>
            </div>

            <Form.List name="evidenceUrls">
              {(fields, { add, remove }) => (
                <>
                  {fields.map(field => (
                    <Form.Item
                      key={field.key}
                      label={wf('evidenceLink', { v0: field.name + 1 })}
                      style={{ marginBottom: 12 }}
                    >
                      <Space.Compact block>
                        <Form.Item
                          name={field.name}
                          noStyle
                          rules={[{
                            validator: (_, value?: string) => !value?.trim() || (value.trim().length <= 1000 && httpUrl(value.trim()))
                              ? Promise.resolve() : Promise.reject(new Error(wf('enterAValidHTTPOrHTTPSLink'))),
                          }]}
                        >
                          <Input
                            prefix={<LinkOutlined style={{ color: '#64748B' }} />}
                            placeholder="https://drive.google.com/..."
                            maxLength={1000}
                          />
                        </Form.Item>
                        {fields.length > 1 && (
                          <Button
                            aria-label={wf('removeLink')}
                            icon={<MinusCircleOutlined />}
                            onClick={() => remove(field.name)}
                          />
                        )}
                      </Space.Compact>
                    </Form.Item>
                  ))}
                  {fields.length < 5 && (
                    <Button
                      type="dashed"
                      icon={<PlusOutlined />}
                      onClick={() => add('')}
                      className="manual-claim-add-link-btn"
                    >
                      {wf('addEvidenceLink')}
                    </Button>
                  )}
                </>
              )}
            </Form.List>

            <div style={{ marginTop: 12 }}>
              <input ref={fileInput} type="file" accept="image/png,image/jpeg" multiple hidden
                disabled={submitting}
                onChange={event => {
                  addImages(event.currentTarget.files);
                  event.currentTarget.value = '';
                }} />
              <Button icon={<UploadOutlined />} disabled={submitting || images.length >= 5}
                onClick={() => fileInput.current?.click()}>
                {wf('uploadScreenshot')}
              </Button>
              <div style={{ color: '#64748b', margin: '6px 0' }}>
                {wf('pngOrJPGMBEachMBTotal')}
              </div>
              <Space wrap>
                {images.map((file, index) => (
                  <div key={`${index}:${file.name}:${file.lastModified}`}>
                    <ImagePreview file={file} index={index} />
                    <Button type="text" size="small" disabled={submitting} aria-label={wf('removeImage', { v0: index + 1 })}
                      onClick={() => { setImages(images.filter((_, position) => position !== index)); setError(''); }}>
                      {wf('removeImageLabel943')}
                    </Button>
                  </div>
                ))}
              </Space>
            </div>

            <Form.Item
              name="note"
              label={wf('verificationNotes')}
              style={{ marginTop: 12, marginBottom: 0 }}
              rules={[{ required: true, whitespace: true, message: wf('describeYourAccessToThisChannel') }]}
            >
              <Input.TextArea
                rows={2}
                maxLength={2000}
                showCount
                placeholder={wf('exampleThisScreenshotShowsMyChannelManagement')}
              />
            </Form.Item>
          </div>

          <div className="manual-claim-footer">
            <Button onClick={onClose} className="manual-claim-cancel-btn">
              {wf('close')}
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              disabled={!creatorId}
              loading={submitting}
              className="manual-claim-submit-btn"
            >
              {wf('submitEvidence')}
            </Button>
          </div>
        </Form>
      </div>
    </Modal>
  );
}
