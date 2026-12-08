export type CollectionOutcome = 'accepted' | 'rejected' | 'review' | 'pending';
export type CollectionDatabaseStatus = 'DISCOVERED' | 'QUEUED' | 'INGESTED' | 'REJECTED'
  | 'FAILED' | 'UNCONFIRMED' | 'COLLECTION_FAILED';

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

export function collectionDatabaseLabel(status: CollectionDatabaseStatus): string {
  return { DISCOVERED: 'Chưa lưu vào DB', QUEUED: 'Đã vào hàng đợi đồng bộ',
    INGESTED: 'Đã lưu vào DB', REJECTED: 'Không lưu (đã từ chối)', FAILED: 'Lưu dữ liệu thất bại',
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

export function collectionOutcomeLabel(outcome: CollectionOutcome) {
  return { accepted: 'Đã chấp nhận', rejected: 'Từ chối', review: 'Chờ kiểm định phân loại / ngành', pending: 'Chưa có kết quả đánh giá' }[outcome];
}

// Queueing requests processing; it does not approve a profile or bypass classification.
export function canQueueCollectionResult(result?: {
  status?: string; platform?: string; username?: string; decision?: string; primary_type?: string;
} | null): boolean {
  return Boolean(result
    && result.status === 'success'
    && result.username?.trim().replace(/^@+/, '').trim()
    && ['TIKTOK', 'INSTAGRAM', 'FACEBOOK', 'YOUTUBE'].includes((result.platform || '').toUpperCase())
    && collectionOutcome(result.decision, result.primary_type) !== 'rejected');
}
