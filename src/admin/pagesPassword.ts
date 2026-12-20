// With its extension, because vite.config.ts loads this file too, outside Vite's own resolving.
import { ADMIN_SIGN_IN_CONFIG } from '../config/admin.ts';

/**
 * The GitHub Pages copy's admin password, as its build keeps it. Pages has no server, so the
 * password is checked in the browser against this salted hash, baked into the public build. That
 * keeps casual players out, though anyone who reads the page's code can get past it; Pages records
 * live only in each browser, so little is at stake (decision 37).
 */
export interface PagesPasswordHash {
  /** The salt, as hex. */
  salt: string;
  /** PBKDF2 rounds. */
  iterations: number;
  /** The PBKDF2-SHA-256 of the password with the salt, as hex. */
  hash: string;
}

/** Hashes a password with a fresh salt, as the Pages build does with its secret. */
export async function hashPagesPassword(
  password: string,
  iterations: number = ADMIN_SIGN_IN_CONFIG.pagesHashIterations,
): Promise<PagesPasswordHash> {
  const salt = crypto.getRandomValues(new Uint8Array(ADMIN_SIGN_IN_CONFIG.pagesSaltBytes));
  return { salt: hex(salt), iterations, hash: hex(await derive(password, salt, iterations)) };
}

/** Whether a password is the one the hash was made from. */
export async function pagesPasswordMatches(
  given: string,
  kept: PagesPasswordHash,
): Promise<boolean> {
  const derived = hex(await derive(given, fromHex(kept.salt), kept.iterations));
  return derived === kept.hash;
}

async function derive(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(text: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array((text.match(/../g) ?? []).map((pair) => parseInt(pair, 16)));
}
