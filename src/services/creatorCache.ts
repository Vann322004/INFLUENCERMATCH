import { consumeAccountLogout, getAccessToken, getAuthSessionId, getStoredUser } from './authSession';
import { CacheInvalidatedError, creatorRequestCache } from './requestCache';
import type { CachedQuery } from './dataManagerCache';

function scope(): string | undefined {
  if (consumeAccountLogout()) { window.location.assign('/login'); return; }
  const user = getStoredUser();
  if (!getAccessToken() || !user || !['CREATOR', 'creator'].includes(user.role)) return;
  if (user.status && !['ACTIVE', 'active'].includes(user.status)) return;
  const id = user.id ?? user.userId;
  if (typeof id !== 'string' || !id.trim()) return;
  return JSON.stringify([getAuthSessionId(), id, user.role, [...(user.permissions ?? [])].sort(), user.authVersion, user.status]);
}

export function peekCreatorCache<T>(key: string) {
  const session = scope();
  return session ? creatorRequestCache.peek<T>(session + ':' + key) : undefined;
}

export function invalidateCreatorKey(key: string) {
  const session = scope();
  if (session) creatorRequestCache.invalidate(session + ':' + key);
}

export async function runCreatorCached<T>(
  key: string,
  load: () => Promise<T>,
  options: { ttl?: number; tags?: readonly string[]; retryInvalidated?: () => boolean } = {},
): Promise<T> {
  const session = scope();
  if (!session) return load();
  const read = () => creatorRequestCache.get(session + ':' + key, load, options.ttl ?? 120_000, options.tags);
  const value = await read().catch(error => {
    if (error instanceof CacheInvalidatedError && options.retryInvalidated?.() && scope() === session) {
      return read();
    }
    throw error;
  });
  if (scope() !== session) throw new Error('Phiên đăng nhập đã thay đổi.');
  return value;
}

/** RAM cache scoped to one Creator identity/authorization context. */
export function createCreatorQuery<T>(key: string, load: () => Promise<T>, options: {
  ttl?: number; tags?: readonly string[];
} = {}): CachedQuery<T> {
  const query = () => runCreatorCached(key, load, options);
  query.peek = () => peekCreatorCache<T>(key);
  query.invalidate = () => invalidateCreatorKey(key);
  return query;
}
