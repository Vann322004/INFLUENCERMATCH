import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Image, Spin } from 'antd';
import ImageUploadButton from '../../components/common/ImageUploadButton';
import { collaborationService, type EvidenceImage } from '../../services/api/collaborationService';
import { emitRealtimeSync, useRealtimePageSync } from '../../hooks/useRealtimePageSync';

export default function EvidenceImages({ id, canUpload }: { id: string; canUpload: boolean }) {
  const [images, setImages] = useState<EvidenceImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const loadedOnce = useRef(false);

  useEffect(() => {
    loadedOnce.current = false;
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    if (!loadedOnce.current) setLoading(true);
    setError(false);
    collaborationService.evidence(id, controller.signal)
      .then(rows => {
        if (!controller.signal.aborted) {
          loadedOnce.current = true;
          const next = rows.filter(row => row.assetType === 'INSIGHTS_SCREENSHOT');
          setImages(prev => (
            prev.length === next.length && prev.every((item, idx) => item.id === next[idx]?.id)
              ? prev
              : next
          ));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted && !loadedOnce.current) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, attempt]);

  const silentRefresh = useCallback(() => {
    if (loadedOnce.current) setAttempt(value => value + 1);
  }, []);

  useRealtimePageSync(silentRefresh, true, { pollIntervalMs: 6000, syncOnFocus: true });

  return (
    <section className="ux-evidence-section" aria-label="Ảnh minh chứng và bàn giao">
      <div className="ux-evidence-head">
        <div className="ux-evidence-title">
          <strong>Ảnh minh chứng & bàn giao ({images.length})</strong>
          <span>
            {images.length === 0 && !loading && !error
              ? 'Chưa có ảnh chụp chỉ số thực tế hoặc tài liệu bàn giao đính kèm.'
              : 'Ảnh chụp chỉ số thực tế hoặc tài liệu bàn giao đính kèm hợp tác'}
          </span>
        </div>
        {canUpload && (
          <ImageUploadButton
            label="Tải ảnh minh chứng"
            disabled={loading || error}
            upload={async (file, signal) => {
              const saved = await collaborationService.uploadEvidenceImage(id, file, signal);
              if (!signal.aborted) {
                setImages(previous => [saved, ...previous]);
                emitRealtimeSync();
              }
            }}
          />
        )}
      </div>
      {(loading || error || images.length > 0) && (
        <Spin spinning={loading}>
          {error ? (
            <Alert
              type="error"
              showIcon
              title="Không tải được ảnh minh chứng."
              action={<Button size="small" onClick={() => setAttempt(value => value + 1)}>Thử lại</Button>}
            />
          ) : images.length > 0 ? (
            <Image.PreviewGroup>
              <div className="ux-evidence-grid">
                {images.map(image => (
                  <div key={image.id} className="ux-evidence-thumb">
                    <Image
                      src={image.storageUrl}
                      alt="Ảnh minh chứng hợp tác"
                      width={128}
                      height={92}
                      style={{ objectFit: 'cover', display: 'block' }}
                      referrerPolicy="no-referrer"
                      fallback="/images/campaign-placeholder.svg"
                    />
                  </div>
                ))}
              </div>
            </Image.PreviewGroup>
          ) : null}
        </Spin>
      )}
    </section>
  );
}
