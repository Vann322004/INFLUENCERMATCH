const REMEMBERED_LOGIN_STORAGE_KEY = 'im_remembered_login_v1';
const LEGACY_DEVICE_KEY = 'im_remembered_login_key_v1';

interface StoredRememberedLogin {
  remember: boolean;
  email: string;
  updatedAt?: number;
}

export interface RememberedLoginSnapshot {
  remember: boolean;
  email: string;
  password: string;
}

function scrubLegacyCredentialStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LEGACY_DEVICE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readRawRecord(): StoredRememberedLogin | null {
  if (typeof window === 'undefined') return null;
  scrubLegacyCredentialStorage();
  try {
    const raw = localStorage.getItem(REMEMBERED_LOGIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const clean: StoredRememberedLogin = {
      remember: Boolean(parsed.remember),
      email: typeof parsed.email === 'string' ? parsed.email.trim() : '',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : undefined,
    };

    // Migrate legacy records by stripping reversible password fields (cipher/iv/mode/accounts).
    if ('cipher' in parsed || 'iv' in parsed || 'mode' in parsed || 'accounts' in parsed) {
      try {
        localStorage.setItem(REMEMBERED_LOGIN_STORAGE_KEY, JSON.stringify(clean));
      } catch {
        // Ignore storage write errors
      }
    }

    return clean;
  } catch {
    return null;
  }
}

export function getRememberedLoginInitialValues(): { remember: boolean; email: string } {
  const stored = readRawRecord();
  if (!stored) {
    return { remember: true, email: '' };
  }
  if (!stored.remember) {
    return { remember: false, email: '' };
  }
  return {
    remember: true,
    email: stored.email,
  };
}

export async function loadRememberedLogin(): Promise<RememberedLoginSnapshot> {
  const stored = readRawRecord();
  if (!stored) {
    return { remember: true, email: '', password: '' };
  }
  if (!stored.remember || !stored.email) {
    return { remember: Boolean(stored.remember), email: '', password: '' };
  }
  return {
    remember: true,
    email: stored.email,
    password: '',
  };
}

export async function loadRememberedPasswordForEmail(_email: string): Promise<string> {
  scrubLegacyCredentialStorage();
  return '';
}

export async function saveRememberedLogin(email: string, _password: string, remember: boolean): Promise<void> {
  if (typeof window === 'undefined') return;
  scrubLegacyCredentialStorage();
  const cleanEmail = (email || '').trim();

  const nextRecord: StoredRememberedLogin = remember && cleanEmail
    ? { remember: true, email: cleanEmail, updatedAt: Date.now() }
    : { remember: false, email: '', updatedAt: Date.now() };

  try {
    localStorage.setItem(REMEMBERED_LOGIN_STORAGE_KEY, JSON.stringify(nextRecord));
  } catch {
    // Ignore storage write errors
  }
}

export function forgetActiveRememberedLogin(_currentEmail?: string): void {
  if (typeof window === 'undefined') return;
  scrubLegacyCredentialStorage();
  const nextRecord: StoredRememberedLogin = {
    remember: false,
    email: '',
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(REMEMBERED_LOGIN_STORAGE_KEY, JSON.stringify(nextRecord));
  } catch {
    // Ignore storage write errors
  }
}

export function clearRememberedLoginForEmail(email: string): void {
  if (typeof window === 'undefined') return;
  scrubLegacyCredentialStorage();
  const normalizedKey = (email || '').trim().toLowerCase();
  if (!normalizedKey) return;
  const existing = readRawRecord();
  if (!existing) return;

  if (existing.email.trim().toLowerCase() === normalizedKey) {
    forgetActiveRememberedLogin(email);
  }
}
