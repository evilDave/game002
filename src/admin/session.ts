import type { AdminSessionAnswer, AdminSignInRequest } from '../../shared/adminProtocol';
import { PATHS } from '../../shared/protocol';
import { ADMIN_SIGN_IN_CONFIG } from '../config/admin';
import { SERVER_CONFIG } from '../config/server';
import { TEXTS } from '../config/texts';
import { DEPLOY_TARGETS } from '../dev/devAccess';
import { pagesPasswordMatches, type PagesPasswordHash } from './pagesPassword';

/**
 * Being signed in as admin, as the game and the admin page see it. Signing in happens only on the
 * admin page; the game asks whether it has, to show the foyer's Dev and Admin buttons. A sign-in
 * lasts across visits until "Sign out" (decision 37).
 */
export interface AdminSession {
  /** Whether this browser is signed in as admin. */
  signedIn(): Promise<boolean>;
  /** Signs in: the reason it failed, or null once signed in. */
  signIn(password: string): Promise<string | null>;
  signOut(): Promise<void>;
}

/**
 * The records server's sessions (`npm start` and the Cloudflare copy): a cookie the server sets
 * for 30 days, renewed on use. `api` is the server's address from the page: `api/` from the game,
 * `../api/` from the admin page.
 */
export function serverSession(api: string): AdminSession {
  const url = api + PATHS.adminSession;
  const timeout = () => AbortSignal.timeout(SERVER_CONFIG.requestTimeoutSeconds * 1000);
  return {
    async signedIn() {
      const response = await fetch(url, { signal: timeout() });
      if (!response.ok) return false;
      return ((await response.json()) as AdminSessionAnswer).signedIn;
    },
    async signIn(password) {
      try {
        const body: AdminSignInRequest = { password };
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: timeout(),
        });
        if (response.ok) return null;
        const answer = (await response.json().catch(() => ({}))) as { error?: string };
        return answer.error ?? TEXTS.adminRefused;
      } catch {
        return TEXTS.adminRefused;
      }
    },
    async signOut() {
      await fetch(url, { method: 'DELETE', signal: timeout() });
    },
  };
}

/**
 * The GitHub Pages copy's sign-in, which has no server: the password is checked in the browser
 * against the hash its build keeps (null when built without one, which refuses every sign-in), and
 * the browser keeps that hash while signed in, so a new password signs everyone out.
 */
export function pagesSession(
  kept: PagesPasswordHash | null,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): AdminSession {
  const key = ADMIN_SIGN_IN_CONFIG.pagesStorageKey;
  return {
    async signedIn() {
      return kept !== null && storage.getItem(key) === kept.hash;
    },
    async signIn(password) {
      if (!kept) return TEXTS.adminNotSetUp;
      if (!(await pagesPasswordMatches(password, kept))) return TEXTS.adminWrongPassword;
      storage.setItem(key, kept.hash);
      return null;
    },
    async signOut() {
      storage.removeItem(key);
    },
  };
}

/** Whether this copy signs in in the browser, with no server: the GitHub Pages copy. */
export const SIGNS_IN_IN_BROWSER = import.meta.env.VITE_DEPLOY_TARGET === DEPLOY_TARGETS.pages;

/** This copy's admin sign-in, from a page whose records server is at `api`. */
export function adminSession(api: string): AdminSession {
  return SIGNS_IN_IN_BROWSER ? pagesSession(__PAGES_PASSWORD__, localStorage) : serverSession(api);
}
