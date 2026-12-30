// The PIN unlocks the app on this phone, offline. Only a salted PBKDF2 hash
// is stored. After 5 wrong tries the pad waits, and the wait doubles.

const key = (account: string) => `junkiri.pin.${account}`;
const lockKey = (account: string) => `junkiri.pin.${account}.lock`;

interface Stored {
  salt: string;
  hash: string;
}

export const pinSupported = () => typeof crypto !== "undefined" && !!crypto.subtle;

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(pin: string, salt: Uint8Array): Promise<string> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: 150_000 }, material, 256);
  return b64(bits);
}

function read<T>(k: string): T | null {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // Storage blocked: the PIN lasts for this session only.
  }
}

export const hasPin = (account: string) => read<Stored>(key(account)) !== null;

export async function setPin(account: string, pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  write(key(account), { salt: b64(salt), hash: await derive(pin, salt) });
  write(lockKey(account), { fails: 0, until: 0 });
}

export function lockedFor(account: string): number {
  const l = read<{ fails: number; until: number }>(lockKey(account));
  return l ? Math.max(0, Math.ceil((l.until - Date.now()) / 1000)) : 0;
}

export async function checkPin(account: string, pin: string): Promise<boolean> {
  const stored = read<Stored>(key(account));
  if (!stored || lockedFor(account) > 0) return false;
  const ok = (await derive(pin, unb64(stored.salt))) === stored.hash;
  const l = read<{ fails: number; until: number }>(lockKey(account)) ?? { fails: 0, until: 0 };
  if (ok) write(lockKey(account), { fails: 0, until: 0 });
  else {
    const fails = l.fails + 1;
    write(lockKey(account), { fails, until: fails >= 5 ? Date.now() + 30_000 * 2 ** (fails - 5) : 0 });
  }
  return ok;
}

export function clearPin(account: string): void {
  try {
    localStorage.removeItem(key(account));
    localStorage.removeItem(lockKey(account));
  } catch {
    // nothing to clear
  }
}
