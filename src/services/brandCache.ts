import { consumeAccountLogout, getAccessToken, getAuthSessionId, getStoredUser } from './authSession';
import { brandRequestCache } from './requestCache';
import type { CachedQuery } from './dataManagerCache';

function scope(): string | undefined {
  if (consumeAccountLogout()) { window.location.assign('/login'); return; }
  const user = getStoredUser();
  if (!getAccessToken() || !user || !['BRAND', 'brand'].includes(user.role)) return;
  if (user.status && !['ACTIVE', 'active'].includes(user.status)) return;
  const id = user.id ?? user.userId;
  if (typeof id !== 'string' || !id.trim()) return;
  return JSON.stringify([getAuthSessionId(), id, user.role, [...(user.permissions ?? [])].sort(), user.authVersion, user.status]);
}

export const usesBrandCache = () => scope() !== undefined;

export function peekBrandCache<T>(key: string) {
  const session = scope();
  return session ? brandRequestCache.peek<T>(session + ':' + key) : undefined;
}

export function invalidateBrandKey(key: string) {
  const session = scope();
  if (session) brandRequestCache.invalidate(session + ':' + key);
}

export async function runBrandCached<T>(
  key: string,
  load: () => Promise<T>,
  options: { ttl?: number; tags?: readonly string[] } = {},
): Promise<T> {
  const session = scope();
  if (!session) return load();
  const value = await brandRequestCache.get(session + ':' + key, load, options.ttl ?? 60_000, options.tags);
  if (scope() !== session) throw new Error('Phiên đăng nhập đã thay đổi.');
  return value;
}

/** RAM cache scoped to one Brand identity/authorization context; other roles use the original loader. */
export function createBrandQuery<T>(key: string, load: () => Promise<T>, options: {
  ttl?: number; tags?: readonly string[];
} = {}): CachedQuery<T> {
  const query = () => runBrandCached(key, load, options);
  query.peek = () => peekBrandCache<T>(key);
  query.invalidate = () => invalidateBrandKey(key);
  return query;
}
