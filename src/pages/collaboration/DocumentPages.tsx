import { wf } from '../../i18n/workflow.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alert, Button, Space, Spin } from 'antd';
import { DownloadOutlined, FullscreenExitOutlined, FullscreenOutlined } from '@ant-design/icons';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import './DocumentPages.css';

type PdfLinkBox = { url: string; leftPct: number; topPct: number; widthPct: number; heightPct: number };

function DocumentPage({ document, number, onPaint }: {
  document: PDFDocumentProxy;
  number: number;
  onPaint?: () => void;
}) {
  useTranslation('outreach');
  const paper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(number === 1);
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [links, setLinks] = useState<PdfLinkBox[]>([]);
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
        const annotations = await page.getAnnotations().catch(() => []);
        const nextLinks: PdfLinkBox[] = [];
        for (const ann of annotations as Array<{ subtype?: string; url?: string; rect?: number[] }>) {
          if (ann.subtype === 'Link' && typeof ann.url === 'string' && /^https?:\/\//i.test(ann.url) && Array.isArray(ann.rect) && ann.rect.length === 4) {
            const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(ann.rect);
            const minX = Math.min(x1, x2);
            const minY = Math.min(y1, y2);
            const w = Math.abs(x2 - x1);
            const h = Math.abs(y2 - y1);
            if (viewport.width > 0 && viewport.height > 0 && w > 0 && h > 0) {
              nextLinks.push({
                url: ann.url,
                leftPct: (minX / viewport.width) * 100,
                topPct: (minY / viewport.height) * 100,
                widthPct: (w / viewport.width) * 100,
                heightPct: (h / viewport.height) * 100,
              });
            }
          }
        }
        if (active) {
          setLinks(nextLinks);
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
      {failed ? <Alert type="error" title={wf('unableToDisplayPage', { v0: number })}
        action={<Button size="small" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>{wf('retry')}</Button>} />
        : visible ? <Spin /> : <span>Trang {number}</span>}
    </div>}
    <div className="document-pages-canvas-wrap" hidden={!drawn}>
      <canvas ref={canvas} aria-label={`Trang ${number}`} />
      {links.map((link, idx) => (
        <a
          key={`${link.url}-${idx}`}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="document-pages-link-overlay"
          title={link.url}
          aria-label={wf('openReference', { v0: link.url })}
          style={{
            left: `${link.leftPct}%`,
            top: `${link.topPct}%`,
            width: `${link.widthPct}%`,
            height: `${link.heightPct}%`,
          }}
        />
      ))}
    </div>
    {drawn && <div className="document-pages-caption">Trang {number} / {document.numPages}</div>}
  </div>;
}

export default function DocumentPages({
  src,
  onReady,
  downloadName = 'hop-dong.pdf',
  suspendEscape = false,
}: {
  src: string;
  onReady?: () => void;
  downloadName?: string;
  suspendEscape?: boolean;
  download?: boolean;
}) {
  useTranslation('outreach');
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!fullscreen || suspendEscape) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [fullscreen, suspendEscape]);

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

  if (failed) return <Alert type="error" title={wf('cannotDisplayDocument')}
    action={<Button size="small" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>{wf('retry')}</Button>} />;
  if (!pdfDoc) return <div role="status" className="document-pages-loading"><Spin size="small" /> {wf('loadingDocument')}</div>;

  const viewer = (
    <div
      className={'document-pages' + (fullscreen ? ' is-fullscreen' : '')}
      role={fullscreen ? 'dialog' : undefined}
      aria-modal={fullscreen ? true : undefined}
      aria-label={fullscreen ? wf('fullScreenDocument') : undefined}
    >
      <div className="document-pages-tools">
        <span>{pdfDoc.numPages} trang</span>
        <Space size={6} wrap>
          <Button size="small" aria-label={wf('zoomOut')} disabled={zoom === 75} onClick={() => setZoom(value => value - 25)}>−</Button>
          <Button size="small" onClick={() => setZoom(100)} aria-label={wf('fitWidth')}>{zoom}%</Button>
          <Button size="small" aria-label={wf('zoomIn')} disabled={zoom === 175} onClick={() => setZoom(value => value + 25)}>+</Button>
          <a href={src} download={downloadName}>
            <Button size="small" icon={<DownloadOutlined />}>{wf('downloadPDF')}</Button>
          </a>
          <Button
            size="small"
            aria-label={fullscreen ? wf('collapse') : wf('fullScreen')}
            icon={fullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
            onClick={() => setFullscreen(value => !value)}
          >
            {fullscreen ? wf('collapse') : wf('fullScreen')}
          </Button>
        </Space>
      </div>
      <div className="document-pages-scroll" role="region" aria-label={wf('documentPages')} tabIndex={0}>
        <div className="document-pages-stack" style={{ width: `${zoom}%` }}>
          {Array.from({ length: pdfDoc.numPages }, (_, index) =>
            <DocumentPage key={index} document={pdfDoc} number={index + 1} onPaint={index === 0 ? onReady : undefined} />)}
        </div>
      </div>
    </div>
  );

  return fullscreen ? createPortal(viewer, globalThis.document.body) : viewer;
}
