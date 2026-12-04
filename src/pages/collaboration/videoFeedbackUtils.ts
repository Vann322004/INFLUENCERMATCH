import type { SubmissionComment } from '../../types/api/collaboration.types';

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
    (a, b) => a.timestampSeconds - b.timestampSeconds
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

export function formatTimestampFeedbackReason(items: SubmissionComment[], existingReason?: string): string {
  const sorted = sortSubmissionComments(items);
  if (!sorted.length) return existingReason?.trim() ?? '';
  const lines = sorted.map(item => `[${formatVideoTimestamp(item.timestampSeconds)}] ${item.content}`).join('\n');
  const base = existingReason?.trim();
  return (base ? `${base}\n${lines}` : lines).slice(0, 2000);
}

