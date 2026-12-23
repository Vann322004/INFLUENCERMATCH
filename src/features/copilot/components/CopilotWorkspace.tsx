import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Alert, App, Button, Checkbox, Grid, Input, Select, Tag, Tooltip } from 'antd';
import {
  ArrowsAltOutlined,
  CustomerServiceOutlined,
  ArrowLeftOutlined,
  BulbOutlined,
  CommentOutlined,
  LockOutlined,
  PlusOutlined,
  CloseOutlined,
  CalendarOutlined,
  TeamOutlined,
  ArrowRightOutlined,
  SendOutlined,
  ShrinkOutlined,
} from '@ant-design/icons';
import { createPortal } from 'react-dom';
import type { TextAreaRef } from 'antd/es/input/TextArea';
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
import { CopilotResponseRenderer, displayFact } from '../renderers/CopilotResponseRenderer';
import { presentCopilotText, presentFactLabel } from '../renderers/copilotPresentation';
import { supportService, type SupportRequestItem } from '../services/supportService';
import { askCopilot } from '../services/copilotService';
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
  const host = useCopilotContext();
  const controllerRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<TextAreaRef>(null);
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) (inputRef.current ?? panelRef.current)?.focus({ preventScroll: true });
    else host?.restoreFocus();
  }, [open, host?.restoreFocus]);

  // The new-conversation button unmounts after clearing the chat, leaving focus on the body.
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

  const mountedRef = useRef(true);

  const [activeTab, setActiveTab] = useState<'assistant' | 'support'>('assistant');
  const [supportCategory, setSupportCategory] = useState('CAMPAIGN_RECOMMENDATION');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportDescription, setSupportDescription] = useState('');
  const [supportConfirmed, setSupportConfirmed] = useState(false);
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportError, setSupportError] = useState('');
  const [supportSuccess, setSupportSuccess] = useState<SupportRequestItem | null>(null);
  const [myRequests, setMyRequests] = useState<SupportRequestItem[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const supportOpen = activeTab === 'support';
  const requestSequence = useRef(0);
  const [messages, setMessages] = useState<CopilotChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryText, setRetryText] = useState('');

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
    if (open) scrollRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, busy, error, open, supportOpen]);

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

    if (context.domain === 'COMMERCIAL' && !context.campaignId) {
      setError(en ? 'Select a campaign to ask about outreach.' : 'Hãy chọn chiến dịch trước khi hỏi về tiếp cận và thỏa thuận.');
      return;
    }
    if (context.domain === 'COMMERCIAL' && (/^[0-9 -]{6,}$/.test(text) && text.replace(/[^0-9]/g,'').length === 6 ||
        /otp|mã xác thực|verification code/i.test(text) && /[0-9]{6}/.test(text.replace(/[ -]/g,'')))) {
      setError(en ? 'Enter codes only in the contract dialog.' : 'Chỉ nhập mã xác thực trong cửa sổ hợp đồng.');
      setInput('');
      return;
    }
    const reqSeq = ++sequenceRef.current;
    const abort = new AbortController();
    controllerRef.current = abort;

    // The failed question is already visible in the chat. On retry it becomes
    // the new question, so do not also send it as a previous conversation turn.
    const lastMessage = messages[messages.length - 1];
    const previousMessages = isRetry && lastMessage?.role === 'user' && lastMessage.text === text
      ? messages.slice(0, -1)
      : messages;
    const historySnapshot = previousMessages.map(m => ({ role: m.role, content: m.text }));
    if (!isRetry) {
      setMessages(old => [...old, { id: crypto.randomUUID(), role: 'user', text }]);
    }
    setInput('');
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
      { value: 'CREATOR_DATA', label: 'Dữ liệu nhà sáng tạo' },
      { value: 'CRM_CONTRACT', label: 'CRM & Hợp đồng' },
      { value: 'COLLAB_PERFORMANCE', label: 'Hợp tác & Hiệu suất' },
      { value: 'ACCOUNT_SUBSCRIPTION', label: 'Tài khoản & Gói dịch vụ' },
      { value: 'TECHNICAL_ISSUE', label: 'Sự cố kỹ thuật' },
      { value: 'OTHER', label: 'Khác' },
    ];

  const loadMyRequests = useCallback(async () => {
    const seq = ++requestSequence.current;
    setHistoryError(false);
    setLoadingRequests(true);
    try {
      const list = await supportService.listMine();
      if (mountedRef.current && seq === requestSequence.current) {
        setMyRequests(Array.isArray(list) ? list : []);
      }
    } catch {
      if (mountedRef.current && seq === requestSequence.current) setHistoryError(true);
    } finally {
      if (mountedRef.current && seq === requestSequence.current) setLoadingRequests(false);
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
      setShowHistory(true);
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

  const statusLabels: Record<string, string> = en
    ? { PENDING: 'Received', IN_REVIEW: 'In review', RESOLVED: 'Resolved' }
    : { PENDING: 'Đã tiếp nhận', IN_REVIEW: 'Đang xử lý', RESOLVED: 'Đã giải quyết' };

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : undefined;
  const isUnsupported = context.domain === 'UNSUPPORTED' || context.workflow === 'UNSUPPORTED';
  const domainLabel = context.label || (en ? descriptor.labelEn : descriptor.labelVi);
  const welcomeText = context.welcome || (en ? descriptor.welcomeEn : descriptor.welcomeVi);

  const suggestions =
    lastMessage?.result?.suggestedQuestions?.length
      ? lastMessage.result.suggestedQuestions
      : context.suggestedQuestions ??
      (en ? descriptor.suggestedQuestionsEn : descriptor.suggestedQuestionsVi);

  const brandTitle = en ? 'Match Assistant' : 'Trợ lý Match';
  const starterQuestions = en
    ? [
      'What should I do first in this workspace?',
      'Help me plan an influencer campaign',
      'How do I find suitable creators?',
    ]
    : [
      'Tôi nên bắt đầu từ đâu?',
      'Giúp tôi lên kế hoạch chiến dịch',
      'Làm sao tìm nhà sáng tạo phù hợp?',
    ];
  const icons = [<BulbOutlined />, <CalendarOutlined />, <TeamOutlined />];
  if (!open) return null;
  return createPortal(
    <section
      ref={panelRef}
      role="dialog"
      tabIndex={-1}
      aria-label={supportOpen ? (en ? 'Support' : 'Hỗ trợ') : brandTitle}
      className={`im-match-chat im-copilot-drawer${expanded && !isMobile ? ' is-expanded' : ''}`}
    >
      <header>
        {supportOpen ? (
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => setActiveTab('assistant')}
            aria-label={en ? 'Back to chat' : 'Quay lại trò chuyện'} />
        ) : <CommentOutlined />}
        <strong>{supportOpen ? (en ? 'Support' : 'Hỗ trợ') : brandTitle}</strong>
        <div className="im-copilot-header-actions">
          {!supportOpen && (
            <Button type="text" className="im-open-support" icon={<CustomerServiceOutlined />}
              onClick={() => setActiveTab('support')}>
              {en ? 'Support' : 'Hỗ trợ'}
            </Button>
          )}
          {!supportOpen && messages.length > 0 && <Tooltip zIndex={1610} title={en ? 'New conversation' : 'Cuộc trò chuyện mới'}>
            <Button
              type="text"
              icon={<PlusOutlined />}
              onClick={clearConversation}
              aria-label={en ? 'New conversation' : 'Cuộc trò chuyện mới'}
            />
          </Tooltip>}
          {!isMobile && (
            <Tooltip zIndex={1610} title={expanded ? (en ? 'Minimize' : 'Thu gọn') : en ? 'Expand' : 'Mở rộng'}>
              <Button type="text" icon={expanded ? <ShrinkOutlined /> : <ArrowsAltOutlined />}
                aria-label={expanded ? (en ? 'Minimize' : 'Thu gọn') : en ? 'Expand' : 'Mở rộng'}
                onClick={onToggleExpand} />
            </Tooltip>
          )}
          <Button type="text" icon={<CloseOutlined />} aria-label={en ? 'Close' : 'Đóng'} onClick={onClose} />
        </div>
      </header>
      {supportOpen ? (
        <div className="im-support-view">
          <div className="im-support-switch">
            <Button type="text" aria-pressed={!showHistory} onClick={() => setShowHistory(false)}>
              {en ? 'New request' : 'Gửi yêu cầu'}
            </Button>
            <Button type="text" aria-pressed={showHistory} onClick={() => {
              setShowHistory(true);
              void loadMyRequests();
            }}>
              {en ? 'My requests' : 'Yêu cầu của tôi'}
            </Button>
          </div>
          {showHistory ? (
            <div className="im-support-list">
              {supportSuccess && <Alert type="success" showIcon
                title={en ? 'Request submitted' : 'Đã gửi yêu cầu hỗ trợ'}
                description={'#' + supportSuccess.id.slice(0, 8)}
                closable onClose={() => setSupportSuccess(null)} />}
              {loadingRequests ? <p>{en ? 'Loading…' : 'Đang tải…'}</p>
                : historyError ? <Alert type="error" title={en ? 'Could not load requests' : 'Chưa tải được yêu cầu'}
                  action={<Button onClick={() => void loadMyRequests()}>{en ? 'Retry' : 'Thử lại'}</Button>} />
                  : !myRequests.length ? <p>{en ? 'No requests yet.' : 'Bạn chưa gửi yêu cầu nào.'}</p>
                    : myRequests.map(item => (
                      <details key={item.id}>
                        <summary>
                          <Tag color={item.status === 'RESOLVED' ? 'green' : item.status === 'IN_REVIEW' ? 'blue' : 'orange'}>
                            {statusLabels[item.status] ?? item.status}
                          </Tag>
                          {item.subject}
                          {item.adminResponse && <small>{en ? 'View reply' : 'Xem phản hồi'}</small>}
                        </summary>
                        <p>{item.description}</p>
                        {item.adminResponse && <blockquote>{item.adminResponse}</blockquote>}
                      </details>
                    ))}
            </div>
          ) : (
            <div className="im-support-fields">
              {supportError && <Alert type="error" showIcon title={supportError} />}
              <label htmlFor="match-category">{en ? 'Category' : 'Danh mục'}</label>
              <Select getPopupContainer={trigger => trigger.parentElement ?? document.body} id="match-category" value={supportCategory} options={supportCategories}
                disabled={supportBusy} onChange={setSupportCategory} />
              <label htmlFor="match-subject">{en ? 'Subject' : 'Tiêu đề'}</label>
              <Input id="match-subject" maxLength={200} value={supportSubject} disabled={supportBusy}
                placeholder={en ? 'Briefly describe your issue' : 'Tóm tắt vấn đề bạn gặp phải'}
                onChange={e => setSupportSubject(e.target.value)} />
              <label htmlFor="match-description">{en ? 'Details' : 'Mô tả chi tiết'}</label>
              <Input.TextArea id="match-description" rows={4} maxLength={4000} value={supportDescription}
                disabled={supportBusy} onChange={e => setSupportDescription(e.target.value)}
                placeholder={en ? 'What happened and what did you expect?' : 'Bạn đã làm gì và gặp khó khăn ở bước nào?'} />
              <Checkbox checked={supportConfirmed} disabled={supportBusy} onChange={e => setSupportConfirmed(e.target.checked)}>
                {en ? 'Include the current page context with my request.' : 'Tôi đồng ý gửi kèm thông tin về trang đang mở.'}
              </Checkbox>
              <Button type="primary" size="large" loading={supportBusy} icon={<SendOutlined />}
                disabled={!supportSubject.trim() || !supportDescription.trim() || !supportConfirmed}
                onClick={() => void handleSubmitSupport()}>
                {en ? 'Submit request' : 'Gửi yêu cầu hỗ trợ'}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="im-copilot-tab-body">
            {!messages.length ? (
              <div className="im-copilot-empty-state">
                <img src="/logo.png" width="62" height="62" alt="" />
                {context.contextTitle && <strong className="im-copilot-record">{context.contextTitle}</strong>}
                <h2>{en ? 'How can I help?' : 'Mình có thể giúp gì cho bạn?'}</h2>
                <p>{isUnsupported
                  ? (en ? 'Open a campaign to ask about its details.' : 'Mở một chiến dịch để hỏi về số liệu và tiến độ cụ thể nhé.')
                  : welcomeText}</p>
                <div className="im-copilot-starter-list">
                  {Array.from(new Set([...(isUnsupported ? [] : suggestions), ...starterQuestions])).slice(0, 3).map((question, index) => (
                    <button key={question} type="button" onClick={() => {
                      setInput(question);
                      inputRef.current?.focus();
                    }}>
                      {icons[index]}
                      <span>{question}</span>
                      <ArrowRightOutlined />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {!isUnsupported && <small className="im-chat-topic">{domainLabel}{context.contextTitle && <strong className="im-copilot-record">{context.contextTitle}</strong>}</small>}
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
                        : presentCopilotText(m.text, en)}</p>
                      {m.result && (
                        <CopilotResponseRenderer
                          result={m.result}
                          en={en}
                          onNavigate={path => {
                            onClose();
                            onNavigate(path);
                          }}
                          onOpenSupport={() => {
                            const lastUserMsg = [...messages].reverse().find(item => item.role === 'user');
                            if (lastUserMsg && !supportDescription.trim()) {
                              setSupportDescription(lastUserMsg.text);
                            }
                            setShowHistory(false);
                            setActiveTab('support');
                          }}
                          onCopy={() => {
                            const copyText = [
                              presentCopilotText(m.text, en),
                              ...m.result!.facts.map(
                                f => `${presentFactLabel(f, en)}: ${displayFact(f, en)}`,
                              ),
                              ...m.result!.sections.flatMap(section => section.type === 'TABLE'
                                ? [section.title, section.columns?.join(' | '), ...(section.rows ?? []).map(row => row.join(' | '))]
                                : []),
                              ...m.result!.limitations.map(lim => presentCopilotText(lim, en)),
                            ].filter(Boolean).join('\n');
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
                    {suggestions.slice(0, 4).map((q: string) => (
                      <Button
                        key={q}
                        size="small"
                        icon={<CommentOutlined />}
                        onClick={() => {
                          setInput(q);
                          inputRef.current?.focus();
                        }}
                      >
                        {q}
                      </Button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <footer>
            <div className="im-copilot-composer-box">
              <Input.TextArea
                ref={inputRef}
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
                    shape="circle"
                    aria-label={en ? 'Send' : 'Gửi'}
                    type="primary"
                    icon={<SendOutlined />}
                    disabled={!input.trim()}
                    onClick={() => void sendQuestion(input)}
                  />
                )}
              </div>
            </div>
          </footer>
        </>
      )}
    </section>,
    document.body,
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
  const [expanded, setExpanded] = useState(false);
  const [launcherHidden, setLauncherHidden] = useState(true);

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

  const hasToken = Boolean(getAccessToken());
  if (!host || !isCopilotEntryAllowed(location.pathname, hasToken)) {
    return null;
  }

  const composing = host.launcherSlot !== null;
  const launcher = composing ? (
    <Button
      style={{ display: host.open ? 'none' : undefined }}
      className="im-copilot-launch im-copilot-launch--compose"
      type="primary"
      icon={<CommentOutlined />}
      onClick={event => host.launch(event.currentTarget)}
      aria-label={en ? 'Open Match Assistant' : 'Mở Trợ lý Match'}
    >
      <span className="im-copilot-launch-label">{en ? 'Match Assistant' : 'Trợ lý Match'}</span>
    </Button>
  ) : launcherHidden ? (
    <button
      type="button"
      className="im-copilot-reopen-tab"
      style={{ display: host.open ? 'none' : undefined }}
      onClick={event => host.launch(event.currentTarget)}
      title={en ? 'Open Match Assistant' : 'Mở Trợ lý Match'}
      aria-label={en ? 'Open Match Assistant' : 'Mở Trợ lý Match'}
    >
      <CommentOutlined />
    </button>
  ) : (
    <div
      className="im-copilot-launch-wrap"
      style={{ display: host.open ? 'none' : undefined }}
    >
      <Button
        style={{ position: 'relative', right: 'auto', bottom: 'auto' }}
        className="im-copilot-launch"
        type="primary"
        icon={<CommentOutlined />}
        onClick={event => host.launch(event.currentTarget)}
        aria-label={en ? 'Open Match Assistant' : 'Mở Trợ lý Match'}
      >
        <span className="im-copilot-launch-label">{en ? 'Match Assistant' : 'Trợ lý Match'}</span>
      </Button>
      <button
        type="button"
        className="im-copilot-launch-close"
        onClick={e => {
          e.stopPropagation();
          setLauncherHidden(true);
        }}
        title={en ? 'Hide Match Assistant' : 'Ẩn Trợ lý Match'}
        aria-label={en ? 'Hide Match Assistant' : 'Ẩn Trợ lý Match'}
      >
        <CloseOutlined />
      </button>
    </div>
  );

  return (
    <>
      {host.launcherSlot ? createPortal(launcher, host.launcherSlot) : launcher}
      <CopilotDrawerSession
        key={key}
        context={context}
        descriptor={descriptor}
        en={en}
        language={language}
        open={host.open}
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
