import { createPortal } from 'react-dom';
import { presentCopilotText } from '../renderers/copilotPresentation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Alert, App, Button, Checkbox, Drawer, Grid, Input, Select, Tabs, Tag, Tooltip } from 'antd';
import {
  ArrowsAltOutlined,
  BulbOutlined,
  CloseOutlined,
  CommentOutlined,
  CustomerServiceOutlined,
  LockOutlined,
  PlusOutlined,
  SendOutlined,
  ShrinkOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../../contexts/languageHooks';
import { getAccessToken, getAuthSessionId, subscribeAuthSession } from '../../../services/authSession';
import { activeCampaignId } from '../../../services/campaignContext';
import { CopilotContextProvider } from '../context/CopilotContext';
import {
  COPILOT_DOMAIN_METADATA,
  resolveFallbackPageContext,
  type CopilotDomainDescriptor,
} from '../domains/domainMetadata';
import { useCopilotContext } from '../hooks/useCopilotHooks';
import { CopilotResponseRenderer, sanitizeFriendlyText } from '../renderers/CopilotResponseRenderer';
import { askCopilot } from '../services/copilotService';
import { supportService, type SupportRequestItem } from '../services/supportService';
import {
  contextIdentity,
  type CopilotChatMessage,
  type CopilotDomain,
  type CopilotPageContext,
} from '../types/contracts';
import '../copilot.css';

const PUBLIC_OR_AUTH_PATHS = new Set([
  '/',
  '/landing',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/terms-of-service',
  '/privacy-policy',
  '/cooperation-invitations',
  '/auth/creator/register',
  '/contracts/sign',
]);

function isCopilotEntryAllowed(pathname: string, hasToken: boolean): boolean {
  if (!hasToken) return false;
  return !PUBLIC_OR_AUTH_PATHS.has(pathname);
}

interface DrawerInnerProps {
  context: CopilotPageContext;
  descriptor: CopilotDomainDescriptor;
  en: boolean;
  language: string;
  open: boolean;
  expanded: boolean;
  isMobile: boolean;
  onClose: () => void;
  onToggleExpand: () => void;
  onNavigate: (path: string) => void;
}

function CopilotDrawerSession({
  context,
  descriptor,
  en,
  language,
  open,
  expanded,
  isMobile,
  onClose,
  onToggleExpand,
  onNavigate,
}: DrawerInnerProps) {
  const { message } = App.useApp();
  const controllerRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  const [messages, setMessages] = useState<CopilotChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const host = useCopilotContext();
  const inputRef = useRef<import('antd/es/input/TextArea').TextAreaRef>(null);
  const [error, setError] = useState('');
  const [retryText, setRetryText] = useState('');
  const [activeTab, setActiveTab] = useState<'assistant' | 'support'>('assistant');
  const [supportCategory, setSupportCategory] = useState('CAMPAIGN_RECOMMENDATION');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportDescription, setSupportDescription] = useState('');
  const [supportConfirmed, setSupportConfirmed] = useState(false);
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportError, setSupportError] = useState('');
  const [supportSuccess, setSupportSuccess] = useState<SupportRequestItem | null>(null);
  const [expandedSupportId, setExpandedSupportId] = useState<string | null>(null);
  const [myRequests, setMyRequests] = useState<SupportRequestItem[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sequenceRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy, error]);

  const stopPending = useCallback(() => {
    sequenceRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    setBusy(false);
  }, []);

  const clearConversation = useCallback(() => {
    stopPending();
    setMessages([]);
    setInput('');
    setError('');
    setRetryText('');
  }, [stopPending]);

  async function sendQuestion(rawQuestion: string, isRetry = false) {
    const text = rawQuestion.trim();
    if (!text || text.length > 2000 || busy) return;

    if (context.domain === 'COMMERCIAL' && !context.campaignId &&
        (!context.entityType || ['CAMPAIGN', 'DEAL'].includes(context.entityType))) {
      setError(en ? 'Select a campaign to ask about outreach.' : 'Hãy chọn chiến dịch trước khi hỏi về tiếp cận và thỏa thuận.');
      return;
    }
    const reqSeq = ++sequenceRef.current;
    const abort = new AbortController();
    controllerRef.current = abort;

const GREETING_RE = /^(hi|hello|hey|alo|chào|xin chào|chao|xin chao)[!.\s]*$/i;

function getLocalGuardReply(text: string, en: boolean): string | null {
  const trimmed = text.trim();
  if (GREETING_RE.test(trimmed)) {
    return en
      ? 'Hi! I am Match Assistant. Ask me about your campaign, creator recommendations, shortlist, or budget.'
      : 'Chào bạn! Mình là Trợ lý Match. Bạn cần xem thông tin về chiến dịch, gợi ý Creator, danh sách chọn lọc hay ngân sách?';
  }
  return null;
}
    const historySnapshot = messages.map(m => ({ role: m.role, content: m.text }));
    if (!isRetry) {
      setMessages(old => [...old, { id: crypto.randomUUID(), role: 'user', text }]);
    }
    setInput('');

    const guardReply = getLocalGuardReply(text, en);
    if (guardReply) {
      setMessages(old => [...old, { id: crypto.randomUUID(), role: 'assistant', text: guardReply }]);
      return;
    }

    setBusy(true);
    setError('');
    setRetryText('');

    try {
      const result = await askCopilot(
        context,
        text,
        language,
        crypto.randomUUID(),
        historySnapshot,
        abort.signal,
      );
      if (!mountedRef.current || abort.signal.aborted || reqSeq !== sequenceRef.current) {
        return;
      }
      setMessages(old => [
        ...old,
        { id: crypto.randomUUID(), role: 'assistant', text: result.answer, result },
      ]);
    } catch {
      if (!mountedRef.current || abort.signal.aborted || reqSeq !== sequenceRef.current) {
        return;
      }
      setError(
        en
          ? 'Unable to retrieve a validated answer. Retry explicitly or continue your workflow.'
          : 'Chưa nhận được câu trả lời hợp lệ. Bạn có thể thử lại hoặc tiếp tục công việc.',
      );
      setRetryText(text);
    } finally {
      if (mountedRef.current && reqSeq === sequenceRef.current) {
        setBusy(false);
        controllerRef.current = null;
      }
    }
  }

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : undefined;
  const isUnsupported = context.domain === 'UNSUPPORTED' || context.workflow === 'UNSUPPORTED';
  const domainLabel = context.label || (en ? descriptor.labelEn : descriptor.labelVi);
  const welcomeText = context.welcome || (en ? descriptor.welcomeEn : descriptor.welcomeVi);
  const contextLimitations =
    context.limitations ?? (en ? descriptor.limitationsEn : descriptor.limitationsVi);
  const suggestions =
    lastMessage?.result?.suggestedQuestions?.length
      ? lastMessage.result.suggestedQuestions
      : context.suggestedQuestions ??
        (en ? descriptor.suggestedQuestionsEn : descriptor.suggestedQuestionsVi);

  const brandTitle = en ? 'Match Assistant' : 'Trợ lý Match';
  const brandTagline = en ? 'Here to help you.' : 'Luôn sẵn sàng hỗ trợ bạn.';
  const supportCategories = en
    ? [
        { value: 'CAMPAIGN_RECOMMENDATION', label: 'Campaign & Recommendation' },
        { value: 'CREATOR_DATA', label: 'Creator Data' },
        { value: 'CRM_CONTRACT', label: 'CRM & Contract' },
        { value: 'COLLAB_PERFORMANCE', label: 'Collaboration & Performance' },
        { value: 'ACCOUNT_SUBSCRIPTION', label: 'Account & Subscription' },
        { value: 'TECHNICAL_ISSUE', label: 'Technical Issue' },
        { value: 'OTHER', label: 'Other' },
      ]
    : [
        { value: 'CAMPAIGN_RECOMMENDATION', label: 'Chiến dịch & Gợi ý AI' },
        { value: 'CREATOR_DATA', label: 'Dữ liệu Creator' },
        { value: 'CRM_CONTRACT', label: 'CRM & Hợp đồng' },
        { value: 'COLLAB_PERFORMANCE', label: 'Hợp tác & Hiệu suất' },
        { value: 'ACCOUNT_SUBSCRIPTION', label: 'Tài khoản & Gói dịch vụ' },
        { value: 'TECHNICAL_ISSUE', label: 'Sự cố kỹ thuật' },
        { value: 'OTHER', label: 'Khác' },
      ];

  const loadMyRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const list = await supportService.listMine();
      if (mountedRef.current) {
        setMyRequests(Array.isArray(list) ? list : []);
      }
    } catch {
      // Ignore silent load errors
    } finally {
      if (mountedRef.current) setLoadingRequests(false);
    }
  }, []);

  useEffect(() => {
    if (open && activeTab === 'support') {
      void loadMyRequests();
    }
  }, [open, activeTab, loadMyRequests]);

  const handleSubmitSupport = async () => {
    if (!supportSubject.trim() || !supportDescription.trim() || !supportConfirmed || supportBusy) {
      return;
    }
    setSupportBusy(true);
    setSupportError('');
    setSupportSuccess(null);
    try {
      const created = await supportService.submit({
        category: supportCategory,
        subject: supportSubject.trim(),
        description: supportDescription.trim(),
        campaignId: context.campaignId ?? null,
        entityType: context.entityType ?? null,
        entityId: context.entityId ?? null,
        idempotencyKey: crypto.randomUUID(),
      });
      if (!mountedRef.current) return;
      setSupportSuccess(created);
      setSupportSubject('');
      setSupportDescription('');
      setSupportConfirmed(false);
      void loadMyRequests();
    } catch {
      if (!mountedRef.current) return;
      setSupportError(
        en
          ? 'Could not submit your support request. Please try again.'
          : 'Không thể gửi yêu cầu hỗ trợ. Vui lòng thử lại.',
      );
    } finally {
      if (mountedRef.current) setSupportBusy(false);
    }
  };

  return (
    <Drawer
      zIndex={1600}
      closable={false}
      afterOpenChange={visible => {
        if (visible) inputRef.current?.focus({ preventScroll: true });
        else host?.restoreFocus();
      }}
      title={
        <div className="im-copilot-title">
          <span className="im-copilot-title-icon">
            <CommentOutlined />
            <span className="im-copilot-online-dot" />
          </span>
          <span>
            <span className="im-copilot-title-row">
              <strong>{brandTitle}</strong>
              <span className="im-copilot-badge">{en ? 'Assistant' : 'Trợ lý'}</span>
            </span>
            <small>{brandTagline}</small>
          </span>
        </div>
      }
      open={open}
      onClose={onClose}
      size={isMobile ? '100%' : expanded ? 720 : 440}
      className={`im-copilot-drawer${isUnsupported && !messages.length ? ' im-copilot-drawer--unsupported' : ''}`}
      extra={
        <div className="im-copilot-header-actions">
          <Tooltip title={en ? 'New conversation' : 'Cuộc trò chuyện mới'}>
            <Button
              size="small"
              icon={<PlusOutlined />}
              onClick={() => {
                clearConversation();
                setActiveTab('assistant');
              }}
              aria-label={en ? 'New conversation' : 'Cuộc trò chuyện mới'}
            />
          </Tooltip>
          <Tooltip title={expanded ? (en ? 'Minimize' : 'Thu gọn') : en ? 'Expand' : 'Mở rộng'}>
            <Button
              size="small"
              icon={expanded ? <ShrinkOutlined /> : <ArrowsAltOutlined />}
              onClick={onToggleExpand}
              aria-label={expanded ? (en ? 'Minimize' : 'Thu gọn') : en ? 'Expand' : 'Mở rộng'}
            />
          </Tooltip>
          <Button size="small" icon={<CloseOutlined />} onClick={onClose} aria-label={en ? 'Close' : 'Đóng'} />
        </div>
      }
      footer={
        activeTab === 'assistant' ? (
          <div className="im-copilot-composer-box">
            <Input.TextArea ref={inputRef}
              variant="borderless"
              value={input}
              maxLength={2000}
              autoSize={{ minRows: 1, maxRows: 4 }}
              placeholder={en ? 'Ask Match Assistant…' : 'Hỏi về chiến dịch, gợi ý AI, ngân sách…'}
              aria-label={en ? 'Match Assistant question input' : 'Nhập câu hỏi cho Trợ lý Match'}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void sendQuestion(input);
                }
              }}
            />
            <div className="im-copilot-tools">
              <small>
                <LockOutlined /> {en ? 'Session only · Read-only' : 'Lưu theo phiên · Chỉ đọc'}
              </small>
              {busy ? (
                <Button size="small" onClick={stopPending}>{en ? 'Stop' : 'Dừng'}</Button>
              ) : (
                <Button
                  size="small"
                  type="primary"
                  icon={<SendOutlined />}
                  disabled={!input.trim()}
                  onClick={() => void sendQuestion(input)}
                >
                  {en ? 'Send' : 'Gửi'}
                </Button>
              )}
            </div>
          </div>
        ) : null
      }
    >
      <div className="im-copilot-context-bar">
        <span className="im-copilot-context-dot" />
        <span className="im-copilot-context-text">
          {en ? 'Supporting:' : 'Đang hỗ trợ:'} <strong>{domainLabel}</strong>
          {context.contextTitle && <strong className="im-copilot-record">{context.contextTitle}</strong>}
          {context.campaignId ? ` · ${en ? 'Campaign selected' : 'Đã chọn chiến dịch'}` : ''}
        </span>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={key => setActiveTab(key as 'assistant' | 'support')}
        size="small"
        items={[
          {
            key: 'assistant',
            label: en ? 'Assistant' : 'Trợ lý',
            children: (
              <div className="im-copilot-tab-body">
                {!messages.length && (
                  <div className="im-copilot-welcome">
                    <div className="im-copilot-welcome-heading">
                      <span><BulbOutlined /></span>
                      <div>
                        <h2>{en ? 'How can I help?' : 'Mình có thể giúp gì cho bạn?'}</h2>
                        <p>{welcomeText}</p>
                      </div>
                    </div>
                    {contextLimitations.length > 0 && (
                      <ul className="im-copilot-limitations">
                        {contextLimitations.slice(0, 2).map((lim, idx) => (
                          <li key={idx}>{lim}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div
                  className="im-copilot-messages"
                  role="log"
                  aria-live="polite"
                  aria-label={en ? 'Conversation' : 'Cuộc trò chuyện'}
                >
                  {messages.map(m => (
                    <article key={m.id} className={`im-copilot-message is-${m.role}`}>
                      <small>{m.role === 'user' ? (en ? 'You' : 'Bạn') : brandTitle}</small>
                      <p>{m.role !== 'assistant' ? m.text : m.result?.domain === 'COMMERCIAL'
                        ? presentCopilotText(m.text, en)
                            .split(/(₫[\d,.-]+|[\d.-]+ ₫|[+-]?[\d.,]+%|Đủ ngân sách|Bạn còn thiếu|Insufficient budget|short by)/g)
                            .map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part)
                        : sanitizeFriendlyText(m.text, en)}</p>
                      {m.result && (
                        <CopilotResponseRenderer
                          result={m.result}
                          en={en}
                          onNavigate={path => {
                            onClose();
                            onNavigate(path);
                          }}
                          onCopy={() => {
                            const copyText = [
                              m.text,
                              ...m.result!.facts.map(
                                f =>
                                  `${f.label}: ${f.value ?? (en ? 'Not available' : 'Chưa có dữ liệu')} ${f.unit ?? ''} (${f.sourceRef})`,
                              ),
                              ...m.result!.limitations,
                            ].join('\n');
                            void navigator.clipboard
                              .writeText(copyText)
                              .then(() => message.success(en ? 'Copied' : 'Đã sao chép'))
                              .catch(() => message.error(en ? 'Copy unavailable' : 'Không thể sao chép'));
                          }}
                        />
                      )}
                    </article>
                  ))}
                  {busy && (
                    <p role="status" className="im-copilot-loading">
                      {en ? 'Checking authorized data…' : 'Đang kiểm tra dữ liệu được phép truy cập…'}
                    </p>
                  )}
                  {error && (
                    <Alert
                      type="error"
                      title={error}
                      action={
                        <Button size="small" onClick={() => void sendQuestion(retryText, true)}>
                          {en ? 'Retry' : 'Thử lại'}
                        </Button>
                      }
                    />
                  )}
                  <div ref={scrollRef} />
                </div>

                {!busy && suggestions.length > 0 && (
                  <div className="im-copilot-suggestions">
                    <strong>{en ? 'Suggested questions' : 'Câu hỏi gợi ý'}</strong>
                    {suggestions.slice(0, 3).map((q: string) => (
                      <Button key={q} size="small" icon={<CommentOutlined />} onClick={() => void sendQuestion(q)}>
                        {q}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            ),
          },
          {
            key: 'support',
            label: (
              <span>
                <CustomerServiceOutlined /> {en ? 'Support' : 'Hỗ trợ'}
              </span>
            ),
            children: (
              <div className="im-copilot-support-tab">
                {supportSuccess && (
                  <Alert
                    type="success"
                    showIcon
                    closable
                    style={{ padding: '8px 12px', fontSize: 12 }}
                    title={
                      en
                        ? `Submitted (#${supportSuccess.id.slice(0, 8)}). Replies will be sent to your email.`
                        : `Đã gửi (#${supportSuccess.id.slice(0, 8)}). Phản hồi sẽ được gửi qua email của bạn.`
                    }
                  />
                )}
                {supportError && <Alert type="error" showIcon title={supportError} />}
                <div className="im-copilot-support-form">
                  <label>{en ? 'Category' : 'Danh mục'}</label>
                  <Select
                    size="small"
                    value={supportCategory}
                    onChange={setSupportCategory}
                    options={supportCategories}
                    style={{ width: '100%' }}
                  />
                  <label>{en ? 'Subject' : 'Tiêu đề'}</label>
                  <Input
                    size="small"
                    maxLength={200}
                    value={supportSubject}
                    onChange={e => setSupportSubject(e.target.value)}
                    placeholder={en ? 'Short summary of your issue' : 'Tóm tắt ngắn gọn vấn đề'}
                  />
                  <label>{en ? 'Description' : 'Mô tả chi tiết'}</label>
                  <Input.TextArea
                    rows={2}
                    maxLength={4000}
                    value={supportDescription}
                    onChange={e => setSupportDescription(e.target.value)}
                    placeholder={
                      en
                        ? 'Describe what happened and what you expected…'
                        : 'Mô tả sự cố bạn gặp phải và kết quả mong muốn…'
                    }
                  />
                  <Checkbox
                    checked={supportConfirmed}
                    onChange={e => setSupportConfirmed(e.target.checked)}
                  >
                    <small>
                      {en
                        ? 'I confirm submitting this support request with my current page context.'
                        : 'Tôi xác nhận gửi yêu cầu hỗ trợ kèm thông tin trang đang xem.'}
                    </small>
                  </Checkbox>
                  <Button
                    type="primary"
                    size="small"
                    icon={<SendOutlined />}
                    loading={supportBusy}
                    disabled={!supportSubject.trim() || !supportDescription.trim() || !supportConfirmed}
                    onClick={() => void handleSubmitSupport()}
                  >
                    {en ? 'Submit support request' : 'Gửi yêu cầu hỗ trợ'}
                  </Button>
                </div>

                <div className="im-copilot-support-history">
                  <strong>{en ? 'Your recent requests' : 'Yêu cầu gần đây của bạn'}</strong>
                  {loadingRequests && <small>{en ? 'Loading…' : 'Đang tải…'}</small>}
                  {!loadingRequests && myRequests.length === 0 && (
                    <small>{en ? 'No support requests yet.' : 'Chưa có yêu cầu hỗ trợ nào.'}</small>
                  )}
                  {myRequests.slice(0, 5).map(item => (
                    <div
                      key={item.id}
                      className="im-copilot-support-item"
                      role="button"
                      tabIndex={0}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setExpandedSupportId(prev => (prev === item.id ? null : item.id))}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedSupportId(prev => (prev === item.id ? null : item.id));
                        }
                      }}
                    >
                      <div className="im-copilot-support-item-head">
                        <span>{item.subject}</span>
                        <Tag color={item.status === 'RESOLVED' ? 'green' : item.status === 'IN_REVIEW' ? 'blue' : 'orange'}>
                          {item.status === 'RESOLVED'
                            ? en ? 'Resolved' : 'Đã giải quyết'
                            : item.status === 'IN_REVIEW'
                              ? en ? 'In review' : 'Đang xem xét'
                              : en ? 'Pending' : 'Đang chờ xử lý'}
                        </Tag>
                      </div>
                      {expandedSupportId === item.id && (
                        <div style={{ marginTop: 6, fontSize: 12, color: '#475569', whiteSpace: 'pre-wrap' }}>
                          {item.description}
                        </div>
                      )}
                      {item.adminResponse && (
                        <small className="im-copilot-support-reply">
                          {en ? 'Admin:' : 'Phản hồi Admin:'} {item.adminResponse}
                        </small>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ),
          },
        ]}
      />
    </Drawer>
  );
}

function CopilotDrawer() {
  const { language } = useLanguage();
  const en = language === 'en';
  const location = useLocation();
  const navigate = useNavigate();
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionId);
  const host = useCopilotContext();
  const screens = Grid.useBreakpoint();
  const launchWrapRef = useRef<HTMLDivElement>(null);

  const open = Boolean(host?.open);
  const [expanded, setExpanded] = useState(false);
  const [launcherHidden, setLauncherHidden] = useState(false);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const route = location.pathname + location.search;
  const matchingRegistrations = host?.registrations.filter(r => r.route === route) ?? [];
  const registration =
    matchingRegistrations.length > 0
      ? matchingRegistrations[matchingRegistrations.length - 1]
      : undefined;

  const fallbackCampaignId =
    new URLSearchParams(location.search).get('campaignId') ||
    (location.state && typeof location.state === 'object' && 'campaignId' in location.state
      ? String((location.state as { campaignId?: string }).campaignId ?? '')
      : '') ||
    activeCampaignId() ||
    undefined;

  const fallbackContext: CopilotPageContext = resolveFallbackPageContext(
    location.pathname,
    fallbackCampaignId,
  );
  const context = registration?.context ?? fallbackContext;
  const domainKey: CopilotDomain =
    (context.domain as CopilotDomain) in COPILOT_DOMAIN_METADATA
      ? (context.domain as CopilotDomain)
      : 'UNSUPPORTED';
  const descriptor = COPILOT_DOMAIN_METADATA[domainKey];
  const key = contextIdentity(context, session, language, route);

  // Nested invitation and contract dialogs also listen for Escape.
  const close = host?.close;
  useEffect(() => {
    if (!open || !close || context.domain !== 'COMMERCIAL') return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      if (document.querySelector('.im-copilot-drawer [aria-expanded="true"][role="combobox"]')) return;
      event.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [open, close, context.domain]);

  const hasToken = Boolean(getAccessToken());
  if (!host || !isCopilotEntryAllowed(location.pathname, hasToken)) {
    return null;
  }

  return (
    <>
      {host.launcherSlot ? createPortal(
        <Button className="im-copilot-launch im-copilot-launch--compose" type="primary"
          icon={<CommentOutlined />} onClick={event => host.launch(event.currentTarget)}
          aria-label={en ? 'Open Match Assistant' : 'Mở Trợ lý Match'}>
          <span className="im-copilot-launch-label">{en ? 'Match Assistant' : 'Trợ lý Match'}</span>
        </Button>, host.launcherSlot
      ) : launcherHidden ? (
        <Tooltip title={en ? 'Show Match Assistant' : 'Hiện Trợ lý Match'} placement="left">
          <Button
            className="im-copilot-launch-mini"
            type="primary"
            size="small"
            icon={<CommentOutlined />}
            onClick={() => setLauncherHidden(false)}
            aria-label={en ? 'Show Match Assistant' : 'Hiện Trợ lý Match'}
          />
        </Tooltip>
      ) : (
        <div
          ref={launchWrapRef}
          className="im-copilot-launch-wrap"
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
            cursor: 'grab',
            touchAction: 'none',
            willChange: 'transform',
          }}
          onPointerDown={e => {
            if ((e.target as HTMLElement).closest('.im-copilot-launch-close')) return;
            const d = {
              startX: e.clientX,
              startY: e.clientY,
              origX: offset.x,
              origY: offset.y,
              curX: offset.x,
              curY: offset.y,
              moved: false,
            };
            dragRef.current = d;

            const onMove = (ev: PointerEvent) => {
              const dx = ev.clientX - d.startX;
              const dy = ev.clientY - d.startY;
              if (!d.moved && Math.hypot(dx, dy) > 5) {
                d.moved = true;
              }
              if (d.moved && launchWrapRef.current) {
                d.curX = d.origX + dx;
                d.curY = d.origY + dy;
                launchWrapRef.current.style.transform = `translate3d(${d.curX}px, ${d.curY}px, 0)`;
              }
            };

            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              if (d.moved) {
                setOffset({ x: d.curX, y: d.curY });
              }
              window.setTimeout(() => {
                dragRef.current = null;
              }, 0);
            };

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          }}
        >
          <Button
            className="im-copilot-launch"
            type="primary"
            icon={<CommentOutlined />}
            style={{ position: 'relative', right: 'auto', bottom: 'auto' }}
            onClick={event => {
              if (dragRef.current?.moved) return;
              host.launch(event.currentTarget);
            }}
            aria-label={en ? 'Open Match Assistant' : 'Mở Trợ lý Match'}
          >
            {en ? 'Match Assistant' : 'Trợ lý Match'}
          </Button>
          <button
            type="button"
            className="im-copilot-launch-close"
            style={{ top: -6, right: -4, bottom: 'auto', transform: 'none' }}
            onClick={e => {
              e.stopPropagation();
              setLauncherHidden(true);
            }}
            aria-label={en ? 'Hide Match Assistant' : 'Thu gọn Trợ lý Match'}
            title={en ? 'Hide' : 'Thu gọn'}
          >
            <CloseOutlined />
          </button>
        </div>
      )}

      <CopilotDrawerSession
        key={key}
        context={context}
        descriptor={descriptor}
        en={en}
        language={language}
        open={open}
        expanded={expanded}
        isMobile={!screens.md}
        onClose={host.close}
        onToggleExpand={() => setExpanded(v => !v)}
        onNavigate={path => {
          const url = new URL(path, window.location.origin);
          if (context.domain === 'COMMERCIAL' && url.pathname === '/crm' &&
            url.searchParams.get('campaignId') === context.campaignId) {
            window.dispatchEvent(new CustomEvent('crm:inspect', { detail: url.searchParams }));
            return;
          }
          navigate(path);
        }}
      />
    </>
  );
}

export function CopilotWorkspace({ children }: { children: ReactNode }) {
  return (
    <CopilotContextProvider>
      {children}
      <CopilotDrawer />
    </CopilotContextProvider>
  );
}
