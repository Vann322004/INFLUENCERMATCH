import { CaretRightOutlined, ClockCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Input, Progress, Space, Tag } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../services/apiClient';
import type { SubmissionComment, VideoPlayback } from '../../types/api/collaboration.types';
import { formatVideoTimestamp, mergeSubmissionComments, sortSubmissionComments } from './videoFeedbackUtils';

const MAX_DRAFT_VIDEO_BYTES = 100_000_000;

function formatSize(bytes: number) {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(bytes / 1_000_000) + ' MB';
}

function formatCommentTime(iso: string) {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(parsed);
}

function isPlaybackFresh(expiresAt: string) {
  return Date.parse(expiresAt) > Date.now();
}

export function DraftVideoField({ file, disabled, percent, onChange }: {
  file?: File;
  disabled: boolean;
  percent?: number;
  onChange: (file?: File) => void;
}) {
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return <div className="execution-draft-video">
    <label htmlFor="collaboration-draft-file"><strong>Video bản nháp</strong></label>
    <input id="collaboration-draft-file" type="file" accept=".mp4,video/mp4" disabled={disabled}
      aria-describedby="collaboration-draft-format" onChange={event => {
        const selected = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!selected) return;
        const invalid = !selected.name.toLowerCase().endsWith('.mp4') || selected.size === 0
          ? 'Hãy chọn tệp video MP4.' : selected.size > MAX_DRAFT_VIDEO_BYTES
            ? 'Video vượt quá 100 MB.' : '';
        setError(invalid);
        onChange(invalid ? undefined : selected);
      }} />
    <small id="collaboration-draft-format">Tệp MP4 tối đa 100 MB. Khuyến nghị H.264/AAC để phát trên trình duyệt.</small>
    {error && <Alert type="error" title={error} showIcon />}
    {file && <Space wrap>
      <span>{file.name} · {formatSize(file.size)}</span>
      <Button type="link" disabled={disabled} onClick={() => { onChange(undefined); setError(''); }}>Bỏ video</Button>
    </Space>}
    {preview && <video key={preview} src={preview} controls playsInline preload="metadata" aria-label="Xem trước video đã chọn" />}
    {percent != null && <>
      <Progress percent={percent} status="active" />
      <small>{percent === 100 ? 'Đang xác nhận bản nộp…' : 'Đang tải video…'}</small>
    </>}
  </div>;
}

export function DraftVideoPlayer({
  name,
  size,
  request,
  initialComments,
  loadComments,
  addComment,
  canComment = false,
  onCommentsChange,
}: {
  name: string;
  size?: number | null;
  request: (signal: AbortSignal) => Promise<VideoPlayback>;
  initialComments?: SubmissionComment[];
  loadComments?: (signal: AbortSignal) => Promise<SubmissionComment[]>;
  addComment?: (body: { timestampSeconds: number; content: string }, key: string) => Promise<SubmissionComment>;
  canComment?: boolean;
  onCommentsChange?: (comments: SubmissionComment[]) => void;
}) {
  const [playback, setPlayback] = useState<VideoPlayback>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [currentSeconds, setCurrentSeconds] = useState(0);
  const [localComments, setLocalComments] = useState<SubmissionComment[]>([]);
  const [composing, setComposing] = useState(false);
  const [pinnedSeconds, setPinnedSeconds] = useState(0);
  const [focusSeed, setFocusSeed] = useState(0);
  const [draftText, setDraftText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [activeCommentId, setActiveCommentId] = useState<string>();

  const videoRef = useRef<HTMLVideoElement>(null);
  const load = useRef<AbortController>(null);
  const resume = useRef<{ time: number | null; play: boolean }>({ time: null, play: false });
  const position = useRef(0);
  const commentsRef = useRef<SubmissionComment[]>([]);
  const onCommentsChangeRef = useRef(onCommentsChange);
  const loadCommentsRef = useRef(loadComments);
  const attemptKey = useRef<{ fingerprint: string; key: string } | null>(null);

  const comments = initialComments?.length
    ? mergeSubmissionComments(sortSubmissionComments(initialComments), localComments)
    : sortSubmissionComments(localComments);

  useEffect(() => {
    commentsRef.current = comments;
    onCommentsChangeRef.current = onCommentsChange;
    loadCommentsRef.current = loadComments;
  }, [comments, onCommentsChange, loadComments]);

  useEffect(() => () => load.current?.abort(), []);

  useEffect(() => {
    const fetcher = loadCommentsRef.current;
    if (!fetcher) return;
    const controller = new AbortController();
    void fetcher(controller.signal)
      .then(loaded => {
        if (controller.signal.aborted) return;
        const merged = mergeSubmissionComments(commentsRef.current, loaded);
        setLocalComments(merged);
        onCommentsChangeRef.current?.(merged);
      })
      .catch(() => {
        // Keep initialComments from execution snapshot if standalone refresh fails
      });
    return () => controller.abort();
  }, []);

  async function open(video?: HTMLVideoElement, play?: boolean) {
    if (load.current) return;
    const controller = new AbortController();
    load.current = controller;
    setBusy(true);
    setError('');
    if (video) {
      resume.current = {
        time: video.currentTime || position.current,
        play: play ?? !video.paused,
      };
    }
    try {
      const response = await request(controller.signal);
      if (!controller.signal.aborted) setPlayback(response);
    } catch (cause) {
      if (!controller.signal.aborted) setError(getErrorMessage(cause, 'Không mở được video. Vui lòng thử lại.'));
    } finally {
      load.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function pinAtCurrentTime() {
    const raw = videoRef.current?.currentTime ?? position.current ?? currentSeconds;
    const sec = Math.max(0, Math.floor(Number.isFinite(raw) ? raw : 0));
    videoRef.current?.pause();
    position.current = sec;
    setCurrentSeconds(sec);
    setPinnedSeconds(sec);
    setComposing(true);
    setFocusSeed(seed => seed + 1);
    setCommentError('');
  }

  function seekToTimestamp(seconds: number, commentId?: string) {
    const target = Math.max(0, Math.floor(seconds));
    setActiveCommentId(commentId);
    position.current = target;
    setCurrentSeconds(target);
    const el = videoRef.current;
    if (el && playback && !error && isPlaybackFresh(playback.expiresAt)) {
      if (el.readyState >= 1) {
        const maxTime = Number.isFinite(el.duration) && el.duration > 0
          ? Math.max(0, el.duration - 0.05)
          : target;
        el.currentTime = Math.min(target, maxTime);
        void el.play().catch(() => {});
      } else {
        resume.current = { time: target, play: true };
        el.load();
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    resume.current = { time: target, play: true };
    void open(undefined, true);
  }

  async function submitComment() {
    const trimmed = draftText.trim();
    if (!trimmed || !addComment || submitting) return;
    setSubmitting(true);
    setCommentError('');
    try {
      const fingerprint = `${pinnedSeconds}:${trimmed}`;
      if (attemptKey.current?.fingerprint !== fingerprint) {
        attemptKey.current = { fingerprint, key: crypto.randomUUID() };
      }
      const created = await addComment({ timestampSeconds: pinnedSeconds, content: trimmed }, attemptKey.current.key);
      attemptKey.current = null;
      const merged = mergeSubmissionComments(commentsRef.current, [created]);
      setLocalComments(merged);
      onCommentsChangeRef.current?.(merged);
      setActiveCommentId(created.id);
      setDraftText('');
      setComposing(false);
    } catch (cause) {
      setCommentError(getErrorMessage(cause, 'Không lưu được góp ý theo mốc giờ. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  }

  const showFeedbackPanel = comments.length > 0 || (!!playback && !error && canComment && !!addComment);

  return <div className="execution-draft-video">
    <span className="execution-draft-video-meta">{name}{size != null && <> · {formatSize(size)}</>}</span>
    {error && <Alert type="error" showIcon title={error} />}
    {(!playback || error) && <div><Button size="small" loading={busy} onClick={() => void open()}>
      {error ? 'Thử mở lại video' : 'Xem video bản nháp'}
    </Button></div>}
    {playback && !error && <div className="video-player-stage">
      <video
        ref={videoRef}
        key={playback.url}
        src={playback.url}
        controls
        playsInline
        preload="metadata"
        aria-label={name}
        onLoadedMetadata={event => {
          const video = event.currentTarget;
          if (resume.current.time != null) {
            const maxTime = Number.isFinite(video.duration) && video.duration > 0
              ? Math.max(0, video.duration - 0.05)
              : resume.current.time;
            video.currentTime = Math.min(resume.current.time, maxTime);
            const sec = Math.max(0, Math.floor(video.currentTime));
            position.current = sec;
            setCurrentSeconds(sec);
          }
          if (resume.current.play) void video.play().catch(() => {});
          resume.current = { time: null, play: false };
        }}
        onTimeUpdate={event => {
          const raw = event.currentTarget.currentTime;
          position.current = raw;
          const sec = Math.max(0, Math.floor(raw || 0));
          setCurrentSeconds(prev => (prev === sec ? prev : sec));
        }}
        onSeeked={event => {
          const sec = Math.max(0, Math.floor(event.currentTarget.currentTime || 0));
          position.current = event.currentTarget.currentTime;
          setCurrentSeconds(sec);
        }}
        onPlay={event => {
          if (!isPlaybackFresh(playback.expiresAt)) void open(event.currentTarget, true);
        }}
        onSeeking={event => {
          if (!isPlaybackFresh(playback.expiresAt)) void open(event.currentTarget);
        }}
        onError={event => {
          if (!isPlaybackFresh(playback.expiresAt)) void open(event.currentTarget);
          else setError('Không phát được video. Hãy thử lại hoặc đề nghị Creator gửi video MP4 với H.264/AAC.');
        }}
      />
      {canComment && addComment && <div className="video-player-toolbar">
        <span className="video-playhead-indicator" aria-live="off">
          <ClockCircleOutlined />
          <span>Mốc đang xem: <strong>{formatVideoTimestamp(currentSeconds)}</strong></span>
        </span>
        <Button
          size="small"
          type={composing ? 'default' : 'primary'}
          icon={<PlusOutlined />}
          onClick={pinAtCurrentTime}
        >
          Gắn góp ý tại giây hiện tại ({formatVideoTimestamp(currentSeconds)})
        </Button>
      </div>}
    </div>}

    {showFeedbackPanel && <div className="video-feedback-panel">
      {composing && canComment && addComment && <div className="video-feedback-composer">
        <div className="video-feedback-composer-head">
          <span className="video-feedback-pin-badge">{formatVideoTimestamp(pinnedSeconds)}</span>
          <span className="video-feedback-dash" aria-hidden="true">—</span>
          <span className="video-feedback-composer-label">Góp ý tại cảnh {formatVideoTimestamp(pinnedSeconds)}</span>
          <div className="video-feedback-nudge">
            <button
              type="button"
              className="video-feedback-nudge-btn"
              disabled={submitting || pinnedSeconds <= 0}
              onClick={() => setPinnedSeconds(sec => Math.max(0, sec - 1))}
              aria-label="Lùi 1 giây"
            >
              -1s
            </button>
            <button
              type="button"
              className="video-feedback-nudge-btn"
              disabled={submitting || pinnedSeconds >= 86400}
              onClick={() => setPinnedSeconds(sec => Math.min(86400, sec + 1))}
              aria-label="Tiến 1 giây"
            >
              +1s
            </button>
          </div>
        </div>
        {commentError && <Alert type="error" showIcon title={commentError} />}
        <Input.TextArea
          key={focusSeed}
          autoFocus
          value={draftText}
          disabled={submitting}
          maxLength={2000}
          autoSize={{ minRows: 2, maxRows: 4 }}
          placeholder={`${formatVideoTimestamp(pinnedSeconds)} — Mô tả chi tiết cảnh cần chỉnh sửa (Enter để lưu, Shift+Enter xuống dòng)…`}
          onChange={event => setDraftText(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void submitComment();
            } else if (event.key === 'Escape' && !submitting) {
              setComposing(false);
              setCommentError('');
            }
          }}
        />
        <div className="video-feedback-composer-actions">
          <Button
            size="small"
            disabled={submitting}
            onClick={() => {
              setComposing(false);
              setCommentError('');
            }}
          >
            Hủy
          </Button>
          <Button
            size="small"
            type="primary"
            loading={submitting}
            disabled={!draftText.trim()}
            onClick={() => void submitComment()}
          >
            Lưu góp ý ({formatVideoTimestamp(pinnedSeconds)})
          </Button>
        </div>
      </div>}

      <div className="video-feedback-header">
        <div className="video-feedback-title-wrap">
          <strong>Góp ý theo mốc thời gian</strong>
          <span className="collab-tab-count">{comments.length}</span>
        </div>
        {comments.length > 0 && (
          <span className="video-feedback-hint">Bấm mốc giờ để nhảy tới đúng cảnh trên video</span>
        )}
      </div>

      {comments.length > 0 ? (
        <ul className="video-feedback-list" aria-label="Danh sách góp ý theo mốc thời gian">
          {comments.map(item => {
            const formatted = formatVideoTimestamp(item.timestampSeconds);
            const isNear = !!playback && Math.abs(currentSeconds - item.timestampSeconds) <= 1;
            const isSelected = activeCommentId === item.id;
            return (
              <li
                key={item.id}
                className={'video-feedback-item' + (isNear || isSelected ? ' is-active' : '')}
              >
                <button
                  type="button"
                  className="video-feedback-timestamp"
                  disabled={busy}
                  onClick={() => seekToTimestamp(item.timestampSeconds, item.id)}
                  aria-label={`Phát video tại ${formatted}`}
                  title={`Phát đúng đoạn ${formatted}`}
                >
                  <CaretRightOutlined aria-hidden="true" />
                  <span>{formatted}</span>
                </button>
                <div className="video-feedback-content-wrap">
                  <div className="video-feedback-body">
                    <span className="video-feedback-dash" aria-hidden="true">—</span>
                    <span className="video-feedback-text">{item.content}</span>
                  </div>
                  <div className="video-feedback-meta">
                    <Tag className="video-feedback-role-tag" color={item.actorRole === 'BRAND' ? 'purple' : 'blue'}>
                      {item.actorRole === 'BRAND' ? 'Thương hiệu' : 'Creator'}
                    </Tag>
                    {item.authorName && <span>{item.authorName}</span>}
                    {item.createdAt && <span>{formatCommentTime(item.createdAt)}</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="video-feedback-empty">
          Chưa có góp ý theo giây. Dừng tại cảnh cần lưu ý và bấm <strong>Gắn góp ý tại giây hiện tại</strong> để đánh dấu chính xác cho Creator.
        </p>
      )}
    </div>}
  </div>;
}
