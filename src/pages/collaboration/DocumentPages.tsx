import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alert, Button, Space, Spin } from 'antd';
import { DownloadOutlined, FullscreenExitOutlined, FullscreenOutlined } from '@ant-design/icons';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import './DocumentPages.css';

function DocumentPage({ document, number, onPaint }: {
  document: PDFDocumentProxy;
  number: number;
  onPaint?: () => void;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(number === 1);
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const ready = useRef(onPaint);
  ready.current = onPaint;

  useEffect(() => {
    if (visible || !paper.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    }, { rootMargin: '240px' });
    observer.observe(paper.current);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    const target = canvas.current;
    if (!visible || !target) return;
    let active = true;
    let rendering: RenderTask | undefined;
    async function paint(target: HTMLCanvasElement) {
      try {
        const page = await document.getPage(number);
        if (!active) return;
        const viewport = page.getViewport({ scale: Math.min(window.devicePixelRatio || 1, 2) * 1.6 });
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        rendering = page.render({ canvas: target, viewport });
        await rendering.promise;
        if (active) {
          setDrawn(true);
          ready.current?.();
        }
      } catch {
        if (active) setFailed(true);
      }
    }
    void paint(target);
    return () => { active = false; rendering?.cancel(); };
  }, [document, number, retry, visible]);

  return <div ref={paper} className="document-pages-paper">
    {!drawn && <div className="document-pages-placeholder">
      {failed ? <Alert type="error" title={`Không hiển thị được trang ${number}`}
        action={<Button size="small" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>Thử lại</Button>} />
        : visible ? <Spin /> : <span>Trang {number}</span>}
    </div>}
    <canvas ref={canvas} hidden={!drawn} aria-label={`Trang ${number}`} />
    {drawn && <div className="document-pages-caption">Trang {number} / {document.numPages}</div>}
  </div>;
}

export default function DocumentPages({
  src,
  onReady,
  downloadName = 'hop-dong.pdf',
}: {
  src: string;
  onReady?: () => void;
  downloadName?: string;
  download?: boolean;
}) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [fullscreen]);

  useEffect(() => {
    let active = true;
    let loading: ReturnType<typeof import('pdfjs-dist')['getDocument']> | undefined;
    async function load() {
      try {
        const pdf = await import('pdfjs-dist');
        if (!active) return;
        pdf.GlobalWorkerOptions.workerSrc = workerUrl;
        loading = pdf.getDocument({ url: src, isEvalSupported: false });
        const result = await loading.promise;
        if (active) setPdfDoc(result);
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => { active = false; void loading?.destroy(); };
  }, [src, retry]);

  if (failed) return <Alert type="error" title="Không hiển thị được tài liệu"
    action={<Button size="small" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>Thử lại</Button>} />;
  if (!pdfDoc) return <div role="status" className="document-pages-loading"><Spin size="small" /> Đang tải tài liệu</div>;

  const viewer = (
    <div
      className={'document-pages' + (fullscreen ? ' is-fullscreen' : '')}
      role={fullscreen ? 'dialog' : undefined}
      aria-modal={fullscreen ? true : undefined}
      aria-label={fullscreen ? 'Xem tài liệu toàn màn hình' : undefined}
    >
      <div className="document-pages-tools">
        <span>{pdfDoc.numPages} trang</span>
        <Space size={6} wrap>
          <Button size="small" aria-label="Thu nhỏ tài liệu" disabled={zoom === 75} onClick={() => setZoom(value => value - 25)}>−</Button>
          <Button size="small" onClick={() => setZoom(100)} aria-label="Vừa chiều rộng">{zoom}%</Button>
          <Button size="small" aria-label="Phóng to tài liệu" disabled={zoom === 175} onClick={() => setZoom(value => value + 25)}>+</Button>
          <a href={src} download={downloadName}>
            <Button size="small" icon={<DownloadOutlined />}>Tải PDF</Button>
          </a>
          <Button
            size="small"
            aria-label={fullscreen ? 'Thu gọn' : 'Toàn màn hình'}
            icon={fullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
            onClick={() => setFullscreen(value => !value)}
          >
            {fullscreen ? 'Thu gọn' : 'Toàn màn hình'}
          </Button>
        </Space>
      </div>
      <div className="document-pages-scroll" role="region" aria-label="Các trang tài liệu" tabIndex={0}>
        <div className="document-pages-stack" style={{ width: `${zoom}%` }}>
          {Array.from({ length: pdfDoc.numPages }, (_, index) =>
            <DocumentPage key={index} document={pdfDoc} number={index + 1} onPaint={index === 0 ? onReady : undefined} />)}
        </div>
      </div>
    </div>
  );

  return fullscreen ? createPortal(viewer, globalThis.document.body) : viewer;
}
