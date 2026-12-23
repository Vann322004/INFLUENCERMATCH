import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/tokens.css'
import App from './App.tsx'

window.addEventListener('vite:preloadError', (event) => {
  const forceReload = () => {
    fetch(window.location.href, { cache: 'reload' })
      .catch(() => undefined)
      .finally(() => window.location.reload());
  };
  try {
    const key = 'im_chunk_reload_at';
    const last = Number(sessionStorage.getItem(key) || '0');
    if (Date.now() - last > 15_000) {
      event.preventDefault();
      sessionStorage.setItem(key, String(Date.now()));
      forceReload();
    }
  } catch {
    event.preventDefault();
    forceReload();
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
