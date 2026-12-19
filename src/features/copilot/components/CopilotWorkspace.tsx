import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Alert, App, Button, Drawer, Grid, Input, Tag } from 'antd';
import {
  BulbOutlined,
  CommentOutlined,
  DeleteOutlined,
  RobotOutlined,
  SendOutlined,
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
import { CopilotResponseRenderer } from '../renderers/CopilotResponseRenderer';
import { presentCopilotText, presentFactLabel, presentFactValue } from '../renderers/copilotPresentation';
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
  const controllerRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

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

    const reqSeq = ++sequenceRef.current;
    const abort = new AbortController();
    controllerRef.current = abort;

    const historySnapshot = messages.map(m => ({ role: m.role, content: m.text }));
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

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : undefined;
  const domainLabel = context.label || (en ? descriptor.labelEn : descriptor.labelVi);
  const welcomeText = context.welcome || (en ? descriptor.welcomeEn : descriptor.welcomeVi);
  const contextLimitations =
    context.limitations ?? (en ? descriptor.limitationsEn : descriptor.limitationsVi);
  const suggestions =
    lastMessage?.result?.suggestedQuestions?.length
      ? lastMessage.result.suggestedQuestions
      : context.suggestedQuestions ??
        (en ? descriptor.suggestedQuestionsEn : descriptor.suggestedQuestionsVi);

  return (
    <Drawer
      title={
        <div className="im-copilot-title">
          <span className="im-copilot-title-icon"><RobotOutlined /></span>
          <span>
            <strong>{en ? 'AI Assistant' : 'Trợ lý AI'}</strong>
            <small>{en ? 'Your workspace assistant' : 'Trợ lý trong công việc của bạn'}</small>
          </span>
        </div>
      }
      open={open}
      onClose={onClose}
      width={isMobile ? '100%' : expanded ? 760 : 500}
      className="im-copilot-drawer"
      extra={
        <Button size="small" onClick={onToggleExpand}>
          {expanded ? (en ? 'Minimize' : 'Thu gọn') : en ? 'Expand' : 'Mở rộng'}
        </Button>
      }
      footer={
        <div className="im-copilot-composer">
          <Input.TextArea
            value={input}
            maxLength={2000}
            autoSize={{ minRows: 2, maxRows: 5 }}
            placeholder={en ? 'Ask about this workspace…' : 'Hỏi về không gian làm việc này…'}
            aria-label={en ? 'AI assistant question input' : 'Nhập câu hỏi cho trợ lý AI'}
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
              {en ? 'Read-only · History clears on reload' : 'Chỉ đọc · Lịch sử mất khi tải lại'}
            </small>
            {busy ? (
              <Button onClick={stopPending}>{en ? 'Stop' : 'Dừng'}</Button>
            ) : (
              <Button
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
      }
    >
      <div className="im-copilot-context">
        <div className="im-copilot-context-label">
          <span className="im-copilot-context-dot" />
          {en ? 'Helping with this page' : 'Đang hỗ trợ theo trang này'}
        </div>
        <div className="im-copilot-context-details">
          <Tag color={descriptor.implemented ? 'purple' : 'default'}>{context.workflow}</Tag>
          <strong>{domainLabel}</strong>
        </div>
        {context.campaignId && (
          <small>
            {en ? 'Campaign' : 'Chiến dịch'} · {context.campaignId}
          </small>
        )}
        {context.entityId && (
          <small>
            {context.entityType ?? 'Entity'} · {context.entityId}
          </small>
        )}
        <Button size="small" icon={<DeleteOutlined />} onClick={clearConversation}>
          {en ? 'New chat' : 'Tạo cuộc trò chuyện mới'}
        </Button>
      </div>

      {!messages.length && (
        <div className="im-copilot-welcome">
          <div className="im-copilot-welcome-heading">
            <span><BulbOutlined /></span>
            <div>
              <h2>{en ? 'What would you like to do?' : 'Bạn cần hỗ trợ việc gì?'}</h2>
              <p>
                {en
                  ? 'Ask a question or choose a suggestion to get started.'
                  : 'Đặt câu hỏi hoặc chọn một gợi ý để bắt đầu.'}
              </p>
            </div>
          </div>
          <p>{welcomeText}</p>
          {contextLimitations.length > 0 && (
            <ul className="im-copilot-limitations">
              {contextLimitations.map((lim, idx) => (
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
            <small>{m.role === 'user' ? (en ? 'You' : 'Bạn') : en ? 'AI Assistant' : 'Trợ lý AI'}</small>
            <p>{presentCopilotText(m.text, en)}</p>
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
                    ...m.result!.facts
                      .filter(f => f.id !== 'embedding_model')
                      .map(f => `${presentFactLabel(f, en)}: ${presentFactValue(f, en) ?? (en ? 'Not available' : 'Chưa có dữ liệu')} ${f.unit ?? ''}`),
                    ...m.result!.limitations.map(lim => presentCopilotText(lim, en)),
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
            {en
              ? 'Checking authorized evidence…'
              : 'Đang kiểm tra bằng chứng được phép truy cập…'}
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
            <Button key={q} icon={<CommentOutlined />} onClick={() => void sendQuestion(q)}>
              {q}
            </Button>
          ))}
        </div>
      )}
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
  const launchBtnRef = useRef<HTMLButtonElement>(null);

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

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
  if (!isCopilotEntryAllowed(location.pathname, hasToken)) {
    return null;
  }

  return (
    <>
      <Button
        ref={launchBtnRef}
        className="im-copilot-launch"
        type="primary"
        icon={<CommentOutlined />}
        onClick={() => setOpen(true)}
        aria-label={en ? 'Open AI assistant' : 'Mở trợ lý AI'}
      >
        {en ? 'AI Assistant' : 'Trợ lý AI'}
      </Button>

      <CopilotDrawerSession
        key={key}
        context={context}
        descriptor={descriptor}
        en={en}
        language={language}
        open={open}
        expanded={expanded}
        isMobile={!screens.md}
        onClose={() => {
          setOpen(false);
          window.setTimeout(() => launchBtnRef.current?.focus(), 0);
        }}
        onToggleExpand={() => setExpanded(v => !v)}
        onNavigate={path => navigate(path)}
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
