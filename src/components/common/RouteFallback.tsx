import React from 'react';

export function RouteSkeleton() {
  return (
    <div
      style={{
        padding: '32px 24px',
        maxWidth: 1120,
        margin: '0 auto',
        width: '100%',
        minHeight: '45vh',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
      role="status"
      aria-label="Loading"
    >
      <div style={{ height: 24, width: '36%', borderRadius: 8, background: 'var(--im-surface-2)' }} />
      <div style={{ height: 14, width: '72%', borderRadius: 6, background: 'var(--im-surface-2)' }} />
      <div style={{ height: 14, width: '58%', borderRadius: 6, background: 'var(--im-surface-2)' }} />
    </div>
  );
}

interface RouteErrorBoundaryState {
  hasError: boolean;
}

export class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { children: React.ReactNode; resetKey?: string }) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Route rendering failed', error, info.componentStack);

    // A tab left open across deployments can reference a chunk that no longer exists.
    // Reload once to fetch the current HTML and its matching asset names.
    const isMissingChunk = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk [\w-]+ failed|ChunkLoadError|MIME type/i.test(
      String(error?.message || error || ''),
    );
    if (!isMissingChunk) return;
    try {
      const key = 'im_chunk_reload_at';
      const lastAttempt = Number(sessionStorage.getItem(key) || '0');
      if (Date.now() - lastAttempt < 15_000) return;
      sessionStorage.setItem(key, String(Date.now()));
      fetch(window.location.href, { cache: 'reload' })
        .catch(() => undefined)
        .finally(() => window.location.reload());
    } catch {
      // Storage may be disabled; leave the retry button available.
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            padding: '32px 24px',
            maxWidth: 520,
            margin: '48px auto',
            borderRadius: 'var(--im-radius-lg)',
            border: '1px solid var(--im-error-border)',
            background: 'var(--im-error-bg)',
            color: 'var(--im-text)',
            fontFamily: 'var(--im-font-sans)',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
            Không thể tải trang / Unable to load page
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--im-text-2)' }}>
            Vui lòng tải lại trang để tiếp tục. / Please reload to continue.
          </p>
          <button
            type="button"
            onClick={() => {
              try {
                sessionStorage.removeItem('im_chunk_reload_at');
              } catch {}
              fetch(window.location.href, { cache: 'reload' })
                .catch(() => undefined)
                .finally(() => window.location.reload());
            }}
            style={{
              padding: '8px 14px',
              borderRadius: 'var(--im-radius-sm)',
              border: 'none',
              background: 'var(--im-accent-action)',
              color: 'var(--im-accent-action-text)',
              fontWeight: 600,
              fontSize: 12.5,
              cursor: 'pointer',
            }}
          >
            Thử lại / Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
