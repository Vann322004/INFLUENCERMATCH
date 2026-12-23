/** Preserve timezone-less BE LocalDateTime; do not silently interpret it in the browser timezone. */
export function auditTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  return value.replace('T', ' ').replace(/(\d{2}:\d{2}:\d{2})\.\d+/, '$1');
}

/** Display protection only. BE must sanitize payloads before persistence and return a safe DTO. */
export function safeAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(safeAuditValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key,
    /password|passwd|secret|token|authorization|cookie|otp|credential/i.test(key) ? '[Đã ẩn]' : safeAuditValue(item)]));
  return value;
}

const actionLabels: Record<string, string> = {
  RELATIONSHIP_CREATED: 'Tạo liên hệ với nhà sáng tạo',
};

const entityLabels: Record<string, string> = {
  RELATIONSHIP: 'Liên hệ với nhà sáng tạo',
};

export function auditActionLabel(value: string | null | undefined): string {
  return value ? actionLabels[value] ?? value : '—';
}

export function auditEntityLabel(value: string | null | undefined): string {
  return value ? entityLabels[value] ?? value : '—';
}
