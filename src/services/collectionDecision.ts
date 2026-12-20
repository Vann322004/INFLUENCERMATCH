export type CollectionOutcome = 'accepted' | 'rejected' | 'review' | 'pending';
export type CollectionDatabaseStatus = 'DISCOVERED' | 'QUEUED' | 'INGESTED' | 'REJECTED'
  | 'FAILED' | 'UNCONFIRMED' | 'COLLECTION_FAILED';

export function collectionWriteReceipt(result: {
  status?: string; ingestion?: { status: string; creator_id?: string | null; metric_id?: string | null;
    operation?: string | null; freshness_status?: string | null };
}, en = false) {
  const receipt = result.ingestion;
  if (result.status !== 'success' || !receipt || !receipt.creator_id || !receipt.metric_id
    || !['SAVED', 'REJECTED'].includes(receipt.status)) return null;
  const operation = receipt.operation;
  if (!['CREATED', 'UPDATED', 'UNCHANGED'].includes(operation || '')) return null;
  if (en) {
    const title = operation === 'UPDATED' ? 'Existing creator profile updated'
      : operation === 'UNCHANGED' ? 'No changes found; existing data kept'
      : 'New creator profile saved';
    const description = operation === 'UPDATED'
      ? 'The platform and account ID were matched. New data was added to the existing profile without creating a duplicate.'
      : operation === 'UNCHANGED'
        ? 'This data already matches the saved record. No duplicate data was added.'
        : 'This account was not in the system, so a new profile was created.';
    return { title, operation, creatorId: receipt.creator_id, metricId: receipt.metric_id,
      fresh: receipt.freshness_status === 'FRESH', freshness: receipt.freshness_status, description };
  }
  const title = operation === 'UPDATED' ? 'Creator đã có trong hệ thống — đã cập nhật dữ liệu'
    : operation === 'UNCHANGED' ? 'Lần cào này đã được lưu trước đó'
    : 'Đã lưu creator mới';
  return { title, operation, creatorId: receipt.creator_id, metricId: receipt.metric_id,
    fresh: receipt.freshness_status === 'FRESH', freshness: receipt.freshness_status,
    description: operation === 'UPDATED'
      ? 'Đã khớp nền tảng và ID tài khoản. Dữ liệu thu thập mới cập nhật vào hồ sơ hiện có, giữ nguyên ID và không tạo bản trùng.'
      : operation === 'UNCHANGED'
        ? 'Yêu cầu lặp lại cùng mã lần cào được xác nhận từ bản ghi đã lưu; không ghi thêm dữ liệu.'
        : 'Tài khoản chưa có trong hệ thống; đã tạo hồ sơ mới.' };
}

export function collectionDatabaseStatus(result: {
  status?: string; decision?: string; primary_type?: string; database_synced?: boolean;
  sync_error?: string | null; ingestion_status?: string;
}): CollectionDatabaseStatus {
  if (result.database_synced === true || result.ingestion_status === 'SAVED') return 'INGESTED';
  if (result.status === 'error') return 'COLLECTION_FAILED';
  if (result.ingestion_status === 'UNCONFIRMED') return 'UNCONFIRMED';
  if (result.ingestion_status === 'REJECTED' || collectionOutcome(result.decision, result.primary_type) === 'rejected') return 'REJECTED';
  if (result.ingestion_status === 'FAILED' || result.sync_error?.startsWith('JAVA_INGEST_')) return 'FAILED';
  // A review decision does not acknowledge a synchronization queue or a database write.
  return 'DISCOVERED';
}

export function collectionDatabaseLabel(status: CollectionDatabaseStatus, en = false): string {
  if (en) return { DISCOVERED: 'Not saved', QUEUED: 'Queued for sync', INGESTED: 'Saved', REJECTED: 'Rejected',
    FAILED: 'Save failed', UNCONFIRMED: 'Save unconfirmed', COLLECTION_FAILED: 'Collection failed' }[status];
  return { DISCOVERED: 'Chưa lưu vào DB', QUEUED: 'Đã vào hàng đợi đồng bộ',
    INGESTED: 'Đã lưu vào DB', REJECTED: 'Đã từ chối', FAILED: 'Lưu dữ liệu thất bại',
    UNCONFIRMED: 'Chưa xác nhận lưu dữ liệu', COLLECTION_FAILED: 'Chưa thu thập được dữ liệu' }[status];
}

export function collectionNeedsComparison(result: {
  status?: string; decision?: string; primary_type?: string; database_synced?: boolean;
}) {
  if (result.status !== 'success') return false;
  const decision = (result.decision || '').toUpperCase();
  return collectionOutcome(decision, result.primary_type) === 'review'
    || ['SKIP_INSUFFICIENT', 'RETRY_PREFLIGHT'].includes(decision)
    || (!result.database_synced && (!decision || decision === 'UNKNOWN'));
}

// A crawl completing is not an approval. Classification alone is not an approval either.
export function collectionOutcome(decision?: string, primaryType?: string): CollectionOutcome {
  const value = (decision || '').toUpperCase();
  if (['AUTO_REJECT', 'REJECTED', 'MANAGER_REJECTED'].includes(value)) return 'rejected';
  if (['SKIP_INSUFFICIENT', 'RETRY_PREFLIGHT', 'NEEDS_MANAGER_REVIEW', 'REVIEW',
    'VERIFY', 'VERIFICATION', 'NEEDS_VERIFICATION'].includes(value)) return 'review';
  if (['AUTO_ACCEPT_KOC', 'AUTO_ACCEPT_KOL', 'ACCEPTED', 'PASS', 'MANAGER_APPROVED'].includes(value)) {
    return ['KOC', 'KOL'].includes((primaryType || '').toUpperCase()) || value.startsWith('AUTO_ACCEPT_')
      ? 'accepted' : 'review';
  }
  return 'pending';
}

export function collectionOutcomeLabel(outcome: CollectionOutcome, en = false) {
  if (en) return { accepted: 'Accepted', rejected: 'Rejected', review: 'Needs review', pending: 'Pending review' }[outcome];
  return { accepted: 'Đã chấp nhận', rejected: 'Từ chối', review: 'Chờ kiểm định phân loại / ngành', pending: 'Chưa có kết quả đánh giá' }[outcome];
}

// Queueing requests processing; it does not approve a profile or bypass classification.
export function canQueueCollectionResult(result?: {
  status?: string; platform?: string; username?: string; decision?: string; primary_type?: string;
} | null): boolean {
  return Boolean(result
    && result.status === 'success'
    && result.username?.trim().replace(/^@+/, '').trim()
    && ['TIKTOK', 'INSTAGRAM', 'FACEBOOK'].includes((result.platform || '').toUpperCase())
    && collectionOutcome(result.decision, result.primary_type) !== 'rejected');
}
