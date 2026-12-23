import type { DeliverableSubmission, SubmissionComment, SubmissionVideoItem } from '../../types/api/collaboration.types';

export function resolveSubmissionVideos(submission: Pick<DeliverableSubmission, 'videos' | 'videoFileName' | 'videoSizeBytes'>): SubmissionVideoItem[] {
  if (submission.videos && submission.videos.length > 0) {
    return [...submission.videos].sort((a, b) => a.index - b.index);
  }
  if (submission.videoFileName) {
    return [{
      index: 0,
      fileName: submission.videoFileName,
      sizeBytes: submission.videoSizeBytes,
    }];
  }
  return [];
}

export function resolveSubmissionUrls(submission: Pick<DeliverableSubmission, 'url' | 'urls'>): string[] {
  if (submission.urls && submission.urls.length > 0) {
    return submission.urls.filter((u): u is string => Boolean(u && u.trim()));
  }
  return submission.url ? [submission.url] : [];
}

export function formatVideoTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function sortSubmissionComments(items: SubmissionComment[]): SubmissionComment[] {
  return [...items].sort(
    (a, b) => ((a.videoIndex ?? 0) - (b.videoIndex ?? 0))
      || (a.timestampSeconds - b.timestampSeconds)
      || a.createdAt.localeCompare(b.createdAt)
      || a.id.localeCompare(b.id),
  );
}

export function mergeSubmissionComments(
  current: SubmissionComment[],
  incoming: SubmissionComment[],
): SubmissionComment[] {
  const map = new Map<string, SubmissionComment>();
  for (const item of current) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return sortSubmissionComments([...map.values()]);
}

export function formatTimestampFeedbackReason(
  items: SubmissionComment[],
  existingReason?: string,
  videoCount = 1,
): string {
  const sorted = sortSubmissionComments(items);
  if (!sorted.length) return existingReason?.trim() ?? '';
  const multi = videoCount > 1 || sorted.some(item => (item.videoIndex ?? 0) > 0);
  const lines = sorted
    .map(item => {
      const ts = formatVideoTimestamp(item.timestampSeconds);
      const prefix = multi ? `[Video ${(item.videoIndex ?? 0) + 1} - ${ts}]` : `[${ts}]`;
      return `${prefix} ${item.content}`;
    })
    .join('\n');
  const base = existingReason?.trim();
  return (base ? `${base}\n${lines}` : lines).slice(0, 2000);
}

