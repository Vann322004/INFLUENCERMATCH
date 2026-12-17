import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Space, Spin } from 'antd';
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

export default function DocumentPages({ src, onReady, download }: { download?: boolean; src: string; onReady?: () => void }) {
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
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
        if (active) setDocument(result);
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => { active = false; void loading?.destroy(); };
  }, [src, retry]);

  if (failed) return <Alert type="error" title="Không hiển thị được tài liệu"
    action={<Button size="small" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>Thử lại</Button>} />;
  if (!document) return <div role="status" className="document-pages-loading"><Spin size="small" /> Đang tải tài liệu</div>;

  return <div className="document-pages">
    <div className="document-pages-tools">
      <span>Trang {page} / {document.numPages}</span>
      <Space size={6}>
        <Button size="small" aria-label="Thu nhỏ tài liệu" disabled={zoom === 75} onClick={() => setZoom(value => value - 25)}>−</Button>
        <Button size="small" onClick={() => setZoom(100)} aria-label="Vừa chiều rộng">{zoom}%</Button>
        <Button size="small" aria-label="Phóng to tài liệu" disabled={zoom === 175} onClick={() => setZoom(value => value + 25)}>+</Button>
      </Space>
      {download && <a href={src} download="hop-dong-da-ky.pdf">Tải bản gốc</a>}
    </div>
    <div className="document-pages-scroll" onScroll={event => {
      const area = event.currentTarget;
      const middle = area.getBoundingClientRect().top + area.clientHeight / 2;
      const index = Array.from(area.querySelectorAll('.document-pages-paper')).findIndex(node => node.getBoundingClientRect().bottom >= middle);
      setPage(index < 0 ? document.numPages : index + 1);
    }} role="region" aria-label="Các trang tài liệu" tabIndex={0}>
      <div className="document-pages-stack" style={{ width: `${zoom}%` }}>
        {Array.from({ length: document.numPages }, (_, index) =>
          <DocumentPage key={index} document={document} number={index + 1} onPaint={index === 0 ? onReady : undefined} />)}
      </div>
    </div>
  </div>;
}
