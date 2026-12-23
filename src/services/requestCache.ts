export class CacheInvalidatedError extends Error {}

export interface CacheHit<T> { value: T }

interface Entry {
  tags: readonly string[];
  hasValue: boolean;
  value?: unknown;
  expiresAt: number;
  pending?: Promise<unknown>;
}

/** RAM only. Invalidated requests cannot repopulate a cleared cache. */
export function createRequestCache(now: () => number = Date.now) {
  const entries = new Map<string, Entry>();
  const copy = <T>(value: T): T => structuredClone(value);

  function peek<T>(key: string): CacheHit<T> | undefined {
    const entry = entries.get(key);
    if (!entry?.hasValue) return undefined;
    if (entry.expiresAt <= now()) {
      entries.delete(key);
      return undefined;
    }
    return { value: copy(entry.value as T) };
  }

  function get<T>(key: string, load: () => Promise<T>, ttl: number, tags: readonly string[] = []): Promise<T> {
    const hit = peek<T>(key);
    if (hit) return Promise.resolve(hit.value);
    const pending = entries.get(key)?.pending;
    if (pending) return pending.then(value => copy(value as T));

    const entry: Entry = { tags, hasValue: false, expiresAt: 0 };
    entries.set(key, entry);
    entry.pending = Promise.resolve().then(load).then(value => {
      if (entries.get(key) !== entry) throw new CacheInvalidatedError('Dữ liệu đã thay đổi. Vui lòng thử lại.');
      entry.value = copy(value);
      entry.hasValue = true;
      entry.expiresAt = now() + ttl;
      entry.pending = undefined;
      return value;
    }).catch(error => {
      if (entries.get(key) === entry) entries.delete(key);
      throw error;
    });
    return entry.pending.then(value => copy(value as T));
  }

  return {
    peek, get,
    invalidate: (key: string) => { entries.delete(key); },
    invalidateTags: (tags: readonly string[]) => {
      for (const [key, entry] of entries) if (entry.tags.some(tag => tags.includes(tag))) entries.delete(key);
    },
    clear: () => entries.clear(),
  };
}

export const dataManagerRequestCache = createRequestCache();
export const adminRequestCache = createRequestCache();
export const brandRequestCache = createRequestCache();
export const creatorRequestCache = createRequestCache();

export function invalidateAdminCacheForMutation(method: string | undefined, url: string | undefined) {
  if (!method || ['get', 'head', 'options'].includes(method.toLowerCase())) return;
  const path = (url ?? '').replace(/^https?:\/\/[^/]+/, '').replace(/^\/api\/v1(?=\/)/, '').split('?')[0];
  if (/\/(?:auth\/(?:register|creator)|admin\/users)(?:\/|$)/.test(path)) adminRequestCache.invalidateTags(['admin-users', 'admin-permissions']);
  if (/\/admin\/role-permissions(?:\/|$)/.test(path)) adminRequestCache.invalidateTags(['admin-permissions']);
  if (/\/plans(?:\/|$)/.test(path)) adminRequestCache.invalidateTags(['admin-plans', 'admin-billing']);
  if (/\/(?:payments?|subscriptions?)(?:\/|$)/.test(path)) adminRequestCache.invalidateTags(['admin-billing']);
  if (/\/campaigns(?:\/|$)/.test(path)) adminRequestCache.invalidateTags(['admin-campaigns']);
  if (/\/(?:creators?|creator-[^/]+|data-quality|quality|crawl|crawler)(?:\/|$)/.test(path)) adminRequestCache.invalidateTags(['admin-creators']);
}

export function invalidateDataManagerCacheForMutation(method: string | undefined, url: string | undefined) {
  if (!method || ['get', 'head', 'options'].includes(method.toLowerCase())) return;
  const path = (url ?? '').replace(/^https?:\/\/[^/]+/, '').replace(/^\/api\/v1(?=\/)/, '').split('?')[0];
  if (/\/data\/(?:niches|crawl-fields)(?:\/|$)/.test(path)) {
    dataManagerRequestCache.invalidateTags(['taxonomy', 'creator-data']);
  } else if (/\/recommendation-config(?:\/|$)/.test(path)) {
    dataManagerRequestCache.invalidateTags(['recommendation-config']);
  } else if (/\/(?:creators?|creator-[^/]+|data-quality|quality|crawl|crawler)(?:\/|$)/.test(path)) {
    dataManagerRequestCache.invalidateTags(['creator-data', 'crawler-data']);
  }
}

function clearBrandDashboardSessionSnapshots() {
  try {
    if (typeof sessionStorage === 'undefined') return;
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith('im_brand_dash_snap:')) sessionStorage.removeItem(k);
    }
  } catch { /* ignore */ }
}

export function invalidateBrandCacheForMutation(method: string | undefined, url: string | undefined) {
  if (!method || ['get', 'head', 'options'].includes(method.toLowerCase())) return;
  const path = (url ?? '').replace(/^https?:\/\/[^/]+/, '').replace(/^\/api\/v1(?=\/)/, '').split('?')[0];
  let invalidated = false;
  if (/\/campaigns\/[^/]+\/shortlist(?:\/|$)/.test(path)) {
    brandRequestCache.invalidateTags(['brand-shortlist', 'brand-dashboard']);
    invalidated = true;
  } else if (/\/campaigns\/[^/]+\/(?:deals|contracts|collaborations|invitations)(?:\/|$)/.test(path)) {
    brandRequestCache.invalidateTags(['brand-deals', 'brand-dashboard', 'brand-campaigns', 'campaigns', 'collaborations', 'performance']);
    invalidated = true;
  } else if (/\/campaigns(?:\/|$)/.test(path)) {
    brandRequestCache.invalidateTags(['brand-campaigns', 'brand-dashboard', 'brand-deals', 'brand-shortlist', 'campaigns', 'collaborations', 'performance']);
    invalidated = true;
  } else if (/\/(?:contracts|collaborations|cooperation-invitations|deals|deliverables|campaign-history)(?:\/|$)/.test(path)) {
    brandRequestCache.invalidateTags(['brand-deals', 'brand-dashboard', 'brand-campaigns', 'campaigns', 'collaborations', 'performance']);
    invalidated = true;
  } else if (/\/(?:creators?|creator-claims|saved)(?:\/|$)/.test(path)) {
    brandRequestCache.invalidateTags(['brand-creators', 'brand-dashboard']);
    invalidated = true;
  } else if (/\/(?:brands|auth\/me|me\/contract-profile)(?:\/|$)/.test(path)) {
    brandRequestCache.invalidateTags(['brand-profile', 'brand-dashboard']);
    invalidated = true;
  }
  if (invalidated) clearBrandDashboardSessionSnapshots();
}

export function invalidateCreatorCacheForMutation(method: string | undefined, url: string | undefined) {
  if (!method || ['get', 'head', 'options'].includes(method.toLowerCase())) return;
  const path = (url ?? '').replace(/^https?:\/\/[^/]+/, '').replace(/^\/api\/v1(?=\/)/, '').split('?')[0];
  if (/\/(?:creators\/portal\/cooperation-deals|cooperation-invitations|contracts|collaborations|deals|deliverables)(?:\/|$)/.test(path)) {
    creatorRequestCache.invalidateTags(['creator-deals']);
  } else if (/\/(?:creators\/portal\/channels|channel-verification|oauth|claims|avatar)(?:\/|$)/.test(path)) {
    creatorRequestCache.invalidateTags(['creator-channels', 'creator-reach']);
  } else if (/\/(?:creators\/portal\/profile|me\/contract-profile|auth\/me)(?:\/|$)/.test(path)) {
    creatorRequestCache.invalidateTags(['creator-profile']);
  }
}
