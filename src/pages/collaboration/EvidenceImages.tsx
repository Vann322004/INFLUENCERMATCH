import { useEffect, useState } from 'react';
import { Alert, Button, Image, Spin } from 'antd';
import ImageUploadButton from '../../components/common/ImageUploadButton';
import { collaborationService, type EvidenceImage } from '../../services/api/collaborationService';

export default function EvidenceImages({ id, canUpload }: { id: string; canUpload: boolean }) {
  const [images, setImages] = useState<EvidenceImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    collaborationService.evidence(id, controller.signal)
      .then(rows => {
        if (!controller.signal.aborted) {
          setImages(rows.filter(row => row.assetType === 'INSIGHTS_SCREENSHOT'));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, attempt]);

  return (
    <section className="ux-evidence-section" aria-label="Ảnh minh chứng và bàn giao">
      <div className="ux-evidence-head">
        <div className="ux-evidence-title">
          <strong>Ảnh minh chứng & bàn giao ({images.length})</strong>
          <span>Ảnh chụp chỉ số thực tế hoặc tài liệu bàn giao đính kèm hợp tác</span>
        </div>
        {canUpload && (
          <ImageUploadButton
            label="Tải ảnh minh chứng"
            disabled={loading || error}
            upload={async (file, signal) => {
              const saved = await collaborationService.uploadEvidenceImage(id, file, signal);
              if (!signal.aborted) setImages(previous => [saved, ...previous]);
            }}
          />
        )}
      </div>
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
        ) : !loading ? (
          <div className="ux-empty-draft">
            <span>Chưa có ảnh minh chứng nào được tải lên.</span>
          </div>
        ) : null}
      </Spin>
    </section>
  );
}
