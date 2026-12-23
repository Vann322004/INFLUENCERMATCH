import { Alert, Button, Input, Progress, Space } from 'antd';
import {
  Film,
  MessageSquarePlus,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { getErrorMessage } from '../../services/apiClient';
import { emitRealtimeSync, useRealtimePageSync } from '../../hooks/useRealtimePageSync';
import type { Deliverable, SubmissionComment, VideoPlayback } from '../../types/api/collaboration.types';
import { formatVideoTimestamp, mergeSubmissionComments, sortSubmissionComments } from './videoFeedbackUtils';

const MAX_DRAFT_VIDEO_BYTES = 100_000_000;
const PLAYBACK_RATES = [1, 1.25, 1.5, 0.75] as const;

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
  const [preview, setPreview] = useState<{ forFile: File; url: string }>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview({ forFile: file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const activePreview = file && preview?.forFile === file ? preview.url : undefined;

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
    {activePreview && <video key={activePreview} src={activePreview} controls playsInline preload="metadata" aria-label="Xem trước video đã chọn" />}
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
  brand = false,
  unitStatus,
  inspectorTopNode,
  mediaFooterNode,
  onCommentsChange,
}: {
  name: string;
  size?: number | null;
  request: (signal: AbortSignal) => Promise<VideoPlayback>;
  initialComments?: SubmissionComment[];
  loadComments?: (signal: AbortSignal) => Promise<SubmissionComment[]>;
  addComment?: (body: { timestampSeconds: number; content: string }, key: string) => Promise<SubmissionComment>;
  canComment?: boolean;
  brand?: boolean;
  unitStatus?: Deliverable['status'];
  inspectorTopNode?: ReactNode;
  mediaFooterNode?: ReactNode;
  onCommentsChange?: (comments: SubmissionComment[]) => void;
}) {
  const [playback, setPlayback] = useState<VideoPlayback>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentSeconds, setCurrentSeconds] = useState(0);
  const [playheadProgress, setPlayheadProgress] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [localComments, setLocalComments] = useState<SubmissionComment[]>([]);
  const [composing, setComposing] = useState(false);
  const [pinnedSeconds, setPinnedSeconds] = useState(0);
  const [focusSeed, setFocusSeed] = useState(0);
  const [draftText, setDraftText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [activeCommentId, setActiveCommentId] = useState<string>();
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'BRAND' | 'CREATOR'>('ALL');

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

  const refreshComments = useCallback((signal?: AbortSignal) => {
    const fetcher = loadCommentsRef.current;
    if (!fetcher) return;
    void fetcher(signal ?? new AbortController().signal)
      .then(loaded => {
        if (signal?.aborted) return;
        const prev = commentsRef.current;
        const merged = mergeSubmissionComments(prev, loaded);
        const unchanged = merged.length === prev.length
          && merged.every((item, idx) => item.id === prev[idx]?.id);
        if (unchanged) return;
        setLocalComments(merged);
        onCommentsChangeRef.current?.(merged);
      })
      .catch(() => {
        // Keep initialComments from execution snapshot if standalone refresh fails
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshComments(controller.signal);
    return () => controller.abort();
  }, [refreshComments]);

  useRealtimePageSync(
    () => { if (!submitting) refreshComments(); },
    !!loadComments && !submitting,
    { pollIntervalMs: 4000, syncOnFocus: true },
  );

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
    if (!playback || error) {
      setPinnedSeconds(0);
      setComposing(true);
      setFocusSeed(seed => seed + 1);
      setCommentError('');
      void open(undefined, false);
      return;
    }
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

  function togglePlayPause() {
    const el = videoRef.current;
    if (!el || !playback) return;
    if (!isPlaybackFresh(playback.expiresAt)) {
      void open(el, true);
      return;
    }
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }

  function stepBySeconds(delta: number) {
    const el = videoRef.current;
    if (!el || !playback) return;
    const rawMax = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 86400;
    const next = Math.min(rawMax, Math.max(0, (el.currentTime || 0) + delta));
    el.currentTime = next;
    position.current = next;
    setCurrentSeconds(Math.floor(next));
    if (rawMax > 0 && Number.isFinite(el.duration)) {
      setPlayheadProgress(Math.min(100, Math.max(0, (next / el.duration) * 100)));
    }
  }

  function cyclePlaybackRate() {
    const idx = PLAYBACK_RATES.indexOf(playbackRate as typeof PLAYBACK_RATES[number]);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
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
        const clamped = Math.min(target, maxTime);
        el.currentTime = clamped;
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setPlayheadProgress(Math.min(100, Math.max(0, (clamped / el.duration) * 100)));
        }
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
      emitRealtimeSync();
      setActiveCommentId(created.id);
      setRoleFilter('ALL');
      setDraftText('');
      setComposing(false);
    } catch (cause) {
      setCommentError(getErrorMessage(cause, 'Không lưu được góp ý theo mốc giờ. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  }

  const hasMixedRoles = comments.some(c => c.actorRole === 'BRAND') && comments.some(c => c.actorRole === 'CREATOR');
  const visibleComments = roleFilter === 'ALL'
    ? comments
    : comments.filter(item => item.actorRole === roleFilter);
  const showFeedbackRail = comments.length > 0 || (canComment && !!addComment);
  const hasInspector = Boolean(inspectorTopNode) || showFeedbackRail;

  return <div
    className="execution-draft-video ux-video-studio-wrap"
    onKeyDown={event => {
      if (!canComment || !addComment) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if ((event.key === 'm' || event.key === 'M') && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        pinAtCurrentTime();
      }
    }}
  >
    {error && <Alert type="error" showIcon title={error} />}
    <div className={'ux-video-studio' + (hasInspector ? ' has-inspector-col' : '')}>
      {/* Left Column: Cinema Theater Stage */}
      <div className="ux-video-media-col">
        <div className="ux-cinema-shell">
          <div className="ux-cinema-topbar">
            <span className="ux-cinema-file" title={name}>
              <Film size={14} aria-hidden="true" />
              <span className="ux-cinema-file-name">{name}</span>
            </span>
            <span className="ux-cinema-badge">
              MP4{size != null ? ` · ${formatSize(size)}` : ''}
            </span>
          </div>

          {(!playback || error) ? (
            <div className="ux-cinema-launchpad">
              <button
                type="button"
                className="ux-launchpad-play-btn"
                disabled={busy}
                onClick={() => void open(undefined, true)}
              >
                <Play size={16} fill="currentColor" aria-hidden="true" />
                <span>{busy ? 'Đang mở trình phát…' : error ? 'Thử mở lại video' : 'Xem video bản nháp'}</span>
              </button>
              <p className="ux-launchpad-hint">
                {comments.length > 0
                  ? `Đã có ${comments.length} mốc góp ý trên bản nháp — bấm để phát và đối chiếu từng cảnh.`
                  : brand
                    ? 'Phát video để kiểm tra nội dung và gắn mốc góp ý theo từng giây.'
                    : 'Xem lại video bản nháp đã nộp trực tiếp trên trình duyệt.'}
              </p>
            </div>
          ) : (
          <>
            <div className="ux-cinema-viewport">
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
                  video.playbackRate = playbackRate;
                  const total = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
                  setDuration(total);
                  if (resume.current.time != null) {
                    const maxTime = total > 0 ? Math.max(0, total - 0.05) : resume.current.time;
                    video.currentTime = Math.min(resume.current.time, maxTime);
                    const sec = Math.max(0, Math.floor(video.currentTime));
                    position.current = sec;
                    setCurrentSeconds(sec);
                    if (total > 0) setPlayheadProgress(Math.min(100, Math.max(0, (video.currentTime / total) * 100)));
                  }
                  if (resume.current.play) void video.play().catch(() => {});
                  resume.current = { time: null, play: false };
                }}
                onDurationChange={event => {
                  const total = event.currentTarget.duration;
                  if (Number.isFinite(total) && total > 0) setDuration(total);
                }}
                onTimeUpdate={event => {
                  const raw = event.currentTarget.currentTime || 0;
                  const total = event.currentTarget.duration;
                  position.current = raw;
                  const sec = Math.max(0, Math.floor(raw));
                  setCurrentSeconds(prev => (prev === sec ? prev : sec));
                  if (Number.isFinite(total) && total > 0) {
                    setPlayheadProgress(Math.min(100, Math.max(0, (raw / total) * 100)));
                  }
                }}
                onSeeked={event => {
                  const raw = event.currentTarget.currentTime || 0;
                  const total = event.currentTarget.duration;
                  position.current = raw;
                  setCurrentSeconds(Math.max(0, Math.floor(raw)));
                  if (Number.isFinite(total) && total > 0) {
                    setPlayheadProgress(Math.min(100, Math.max(0, (raw / total) * 100)));
                  }
                }}
                onPlay={event => {
                  setPlaying(true);
                  if (!isPlaybackFresh(playback.expiresAt)) void open(event.currentTarget, true);
                }}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onSeeking={event => {
                  if (!isPlaybackFresh(playback.expiresAt)) void open(event.currentTarget);
                }}
                onError={event => {
                  if (!isPlaybackFresh(playback.expiresAt)) void open(event.currentTarget);
                  else setError('Không phát được video. Hãy thử lại hoặc đề nghị nhà sáng tạo gửi video MP4 với H.264/AAC.');
                }}
              />
            </div>

            <div className="ux-scrubber-bar">
              {duration > 0 && (
                <div
                  className="ux-timeline-track-hit"
                  role="slider"
                  tabIndex={0}
                  aria-label="Thanh thời gian và mốc góp ý trên video"
                  aria-valuemin={0}
                  aria-valuemax={Math.floor(duration)}
                  aria-valuenow={currentSeconds}
                  onClick={event => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    if (rect.width <= 0 || !videoRef.current) return;
                    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
                    const targetTime = ratio * duration;
                    videoRef.current.currentTime = targetTime;
                    position.current = targetTime;
                    setCurrentSeconds(Math.floor(targetTime));
                    setPlayheadProgress(ratio * 100);
                  }}
                  onKeyDown={event => {
                    if (event.key === 'ArrowLeft') { event.preventDefault(); stepBySeconds(-5); }
                    else if (event.key === 'ArrowRight') { event.preventDefault(); stepBySeconds(5); }
                  }}
                >
                  <div className="ux-timeline-track">
                    <div className="ux-timeline-fill" style={{ width: `${playheadProgress}%` }} />
                    {comments.map(item => {
                      const pct = Math.min(99, Math.max(1, (item.timestampSeconds / duration) * 100));
                      const formatted = formatVideoTimestamp(item.timestampSeconds);
                      const isMarkerActive = activeCommentId === item.id || Math.abs(currentSeconds - item.timestampSeconds) <= 1;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={
                            'ux-timeline-marker'
                            + (item.actorRole === 'CREATOR' ? ' is-creator' : '')
                            + (isMarkerActive ? ' is-active' : '')
                          }
                          style={{ left: `${pct}%` }}
                          title={`${formatted} — ${item.content}`}
                          aria-label={`Nhảy tới mốc góp ý ${formatted}`}
                          onClick={event => {
                            event.stopPropagation();
                            seekToTimestamp(item.timestampSeconds, item.id);
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="ux-studio-controls">
                <div className="ux-transport-group">
                  <button
                    type="button"
                    className="ux-ctrl-btn"
                    onClick={togglePlayPause}
                    aria-label={playing ? 'Tạm dừng video' : 'Phát video'}
                    title={playing ? 'Tạm dừng' : 'Phát'}
                  >
                    {playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} fill="currentColor" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    className="ux-ctrl-btn"
                    onClick={() => stepBySeconds(-5)}
                    aria-label="Tua lùi 5 giây"
                    title="Lùi 5 giây"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    <span>5s</span>
                  </button>
                  <button
                    type="button"
                    className="ux-ctrl-btn"
                    onClick={() => stepBySeconds(5)}
                    aria-label="Tua tiến 5 giây"
                    title="Tiến 5 giây"
                  >
                    <RotateCw size={12} aria-hidden="true" />
                    <span>5s</span>
                  </button>
                  <span className="ux-timecode-readout">
                    <span>{formatVideoTimestamp(currentSeconds)}</span>
                    {duration > 0 && <span className="ux-timecode-total">/ {formatVideoTimestamp(duration)}</span>}
                  </span>
                  <button
                    type="button"
                    className="ux-ctrl-btn"
                    onClick={cyclePlaybackRate}
                    aria-label={`Tốc độ phát ${playbackRate}x`}
                    title="Đổi tốc độ phát"
                  >
                    {playbackRate}x
                  </button>
                </div>

                {canComment && addComment && (
                  <button
                    type="button"
                    className={'ux-pin-trigger-btn' + (composing ? ' is-open' : '')}
                    onClick={pinAtCurrentTime}
                  >
                    <MessageSquarePlus size={14} aria-hidden="true" />
                    <span>Gắn mốc ({formatVideoTimestamp(currentSeconds)})</span>
                    <span className="ux-kbd" aria-hidden="true">M</span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        </div>
        {mediaFooterNode}
      </div>

      {/* Right Column: Unified Review Inspector (Decision + Criteria + Timestamp Feedback) */}
      {hasInspector && (
        <div className="ux-video-inspector-col">
          {inspectorTopNode}
          {showFeedbackRail && (
            <aside className="ux-feedback-rail" aria-label="Góp ý theo mốc thời gian">
              <div className="ux-feedback-rail-head">
                <span className="ux-feedback-rail-title">
                  <span>Góp ý theo mốc giờ</span>
                  <span className="collab-tab-count">{comments.length}</span>
                </span>
                <div className="ux-feedback-rail-actions">
                  {hasMixedRoles && (
                    <div className="ux-role-filter-pills" role="tablist" aria-label="Lọc người góp ý">
                      {([
                        ['ALL', 'Tất cả'],
                        ['BRAND', 'Brand'],
                        ['CREATOR', 'Nhà sáng tạo'],
                      ] as const).map(([val, text]) => (
                        <button
                          key={val}
                          type="button"
                          role="tab"
                          aria-selected={roleFilter === val}
                          className={'ux-role-filter-btn' + (roleFilter === val ? ' active' : '')}
                          onClick={() => setRoleFilter(val)}
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                  )}
                  {canComment && addComment && !composing && (
                    <button
                      type="button"
                      className="ux-feedback-add-btn"
                      onClick={pinAtCurrentTime}
                    >
                      + Gắn góp ý
                    </button>
                  )}
                </div>
              </div>

          {composing && canComment && addComment && (
            <div className="video-feedback-composer">
              <div className="video-feedback-composer-head">
                <span className="video-feedback-pin-badge">{formatVideoTimestamp(pinnedSeconds)}</span>
                <span className="video-feedback-dash" aria-hidden="true">—</span>
                <span className="video-feedback-composer-label">Cảnh {formatVideoTimestamp(pinnedSeconds)}</span>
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
                  {playback && currentSeconds !== pinnedSeconds && (
                    <button
                      type="button"
                      className="video-feedback-nudge-btn"
                      disabled={submitting}
                      onClick={() => setPinnedSeconds(currentSeconds)}
                    >
                      Lấy {formatVideoTimestamp(currentSeconds)}
                    </button>
                  )}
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
                placeholder={`${formatVideoTimestamp(pinnedSeconds)} — Ghi rõ điểm cần chỉnh sửa tại cảnh này…`}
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
                <span className="video-feedback-composer-shortcut">Enter lưu · Shift+Enter xuống dòng</span>
                <Space size={6}>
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
                    Lưu ({formatVideoTimestamp(pinnedSeconds)})
                  </Button>
                </Space>
              </div>
            </div>
          )}

          {visibleComments.length > 0 ? (
            <ul className="video-feedback-list" aria-label="Danh sách góp ý theo mốc thời gian">
              {visibleComments.map(item => {
                const formatted = formatVideoTimestamp(item.timestampSeconds);
                const isNear = !!playback && Math.abs(currentSeconds - item.timestampSeconds) <= 1;
                const isSelected = activeCommentId === item.id;
                return (
                  <li
                    key={item.id}
                    className={'video-feedback-item' + (isNear || isSelected ? ' is-active' : '')}
                    onClick={() => seekToTimestamp(item.timestampSeconds, item.id)}
                  >
                    <button
                      type="button"
                      className="video-feedback-timestamp"
                      disabled={busy}
                      onClick={event => {
                        event.stopPropagation();
                        seekToTimestamp(item.timestampSeconds, item.id);
                      }}
                      aria-label={`Phát video tại ${formatted}`}
                      title={`Nhảy tới ${formatted} và phát`}
                    >
                      <Play size={11} fill="currentColor" aria-hidden="true" />
                      <span>{formatted}</span>
                    </button>
                    <div className="video-feedback-content-wrap">
                      <div className="video-feedback-body">
                        <span className="video-feedback-dash" aria-hidden="true">—</span>
                        <span className="video-feedback-text">{item.content}</span>
                      </div>
                      <div className="video-feedback-meta">
                        <span className={'video-feedback-role-pill ' + (item.actorRole === 'BRAND' ? 'is-brand' : 'is-creator')}>
                          {item.actorRole === 'BRAND' ? 'Thương hiệu' : 'Nhà sáng tạo'}
                        </span>
                        {item.authorName && <span>{item.authorName}</span>}
                        {item.createdAt && <span>{formatCommentTime(item.createdAt)}</span>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : !composing ? (
            <p className="video-feedback-empty">
              {brand
                ? playback
                  ? <>Dừng tại cảnh cần lưu ý và bấm <strong>Gắn mốc</strong> (hoặc phím <strong>M</strong>) để đánh dấu giây cần chỉnh sửa.</>
                  : <>Phát video hoặc bấm <strong>+ Gắn góp ý</strong> để đánh dấu chính xác cảnh cần Nhà sáng tạo chỉnh sửa.</>
                : unitStatus === 'SUBMITTED'
                  ? 'Chưa có góp ý nào từ Thương hiệu. Các mốc cần chỉnh sửa (nếu có) sẽ hiển thị tại đây theo từng giây.'
                  : 'Chưa có ghi chú theo mốc giờ trên phiên bản bản nháp này.'}
            </p>
          ) : null}
            </aside>
          )}
        </div>
      )}
    </div>
  </div>;
}
