import type { AdminSessionAnswer, AdminSignInRequest } from '../../shared/adminProtocol';
import { API_BASE, PATHS } from '../../shared/protocol';
import { SERVER_CONFIG } from '../config/server';
import { TEXTS } from '../config/texts';
import type { AdminSessionCheck } from './devAccess';

/**
 * The admin session as the game sees it: the same cookie the admin page sets, so signing in on
 * either opens both.
 */
export const ADMIN_SESSION: AdminSessionCheck = {
  async signedIn() {
    const response = await fetch(API_BASE + PATHS.adminSession, {
      signal: AbortSignal.timeout(SERVER_CONFIG.requestTimeoutSeconds * 1000),
    });
    if (!response.ok) return false;
    return ((await response.json()) as AdminSessionAnswer).signedIn;
  },
  askPassword: () => new Promise((resolve) => openPasswordDialog(resolve)),
};

/** Signs in; gives the reason it failed, or null once signed in. */
async function signIn(password: string): Promise<string | null> {
  try {
    const body: AdminSignInRequest = { password };
    const response = await fetch(API_BASE + PATHS.adminSession, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(SERVER_CONFIG.requestTimeoutSeconds * 1000),
    });
    if (response.ok) return null;
    const answer = (await response.json().catch(() => ({}))) as { error?: string };
    return answer.error ?? TEXTS.adminRefused;
  } catch {
    return TEXTS.adminRefused;
  }
}

/** Asks for the admin password over the game; typing in it never drives the car. */
function openPasswordDialog(done: (signedIn: boolean) => void): void {
  document.exitPointerLock?.();
  const overlay = document.createElement('div');
  overlay.className = 'name-dialog';
  overlay.innerHTML = `
    <form>
      <label for="admin-password">${TEXTS.adminPasswordPrompt}</label>
      <input id="admin-password" type="password" autocomplete="current-password">
      <p class="name-error" aria-live="polite"></p>
      <div class="name-buttons">
        <button type="button" data-id="close">${TEXTS.nameCancel}</button>
        <button type="submit">${TEXTS.adminSignIn}</button>
      </div>
    </form>`;
  document.body.appendChild(overlay);
  const form = overlay.querySelector('form')!;
  const input = overlay.querySelector('input')!;
  const error = overlay.querySelector('.name-error')!;
  const submit = overlay.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const close = (signedIn: boolean) => {
    overlay.remove();
    done(signedIn);
  };
  // Keys and clicks stay in the dialog: they must not steer, restart or start the game.
  for (const type of ['keydown', 'keyup', 'click', 'pointerdown']) {
    overlay.addEventListener(type, (event) => event.stopPropagation());
  }
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close(false);
  });
  overlay.querySelector('[data-id="close"]')!.addEventListener('click', () => close(false));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    const problem = await signIn(input.value);
    submit.disabled = false;
    if (problem === null) close(true);
    else {
      error.textContent = problem;
      input.select();
    }
  });
  input.focus();
}
