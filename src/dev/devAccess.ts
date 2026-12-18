/**
 * Whether this copy of the game has the dev menu, and what opens it. The one place that decides
 * it: the dev menu and the dev settings kept in the browser both follow it (decision 23).
 *
 * - `open`: the dev menu works as it always has. Locally (`npm start`) and on the GitHub Pages
 *   copy, whose records are kept in each browser.
 * - `password`: the Cloudflare copy, whose leaderboard is shared. The menu opens only for a
 *   browser signed in to the admin page, or once the admin password is given.
 * - `off`: no dev menu, and dev settings kept in the browser are ignored.
 *
 * Decided when the game is built, from `VITE_DEPLOY_TARGET`, which each deploy workflow sets. A
 * build that does not say where it is deployed has no dev menu, so a missed setting fails closed.
 */
export type DevMenuAccess = 'open' | 'password' | 'off';

/** The deploy targets the workflows name in `VITE_DEPLOY_TARGET`. */
export const DEPLOY_TARGETS = { pages: 'pages', cloudflare: 'cloudflare' } as const;

export interface BuildInfo {
  /** True under the Vite dev server (`npm start`), false in a production build. */
  devServer: boolean;
  /** Where this build is deployed, from `VITE_DEPLOY_TARGET`; unset in a plain local build. */
  deployTarget: string | undefined;
}

export function devMenuAccess(build: BuildInfo): DevMenuAccess {
  if (build.devServer) return 'open';
  if (build.deployTarget === DEPLOY_TARGETS.pages) return 'open';
  if (build.deployTarget === DEPLOY_TARGETS.cloudflare) return 'password';
  return 'off';
}

/** This build's access to the dev menu. */
export const DEV_MENU_ACCESS: DevMenuAccess = devMenuAccess({
  devServer: import.meta.env.DEV,
  deployTarget: import.meta.env.VITE_DEPLOY_TARGET,
});

/** What the gate asks the records server. */
export interface AdminSessionCheck {
  /** Whether this browser is signed in to the admin page. */
  signedIn(): Promise<boolean>;
  /** Asks for the admin password and signs in with it; true once signed in. */
  askPassword(): Promise<boolean>;
}

/** Opens the dev menu by this build's access: freely, behind the admin password, or never. */
export class DevGate {
  private unlocked: boolean;

  constructor(
    private readonly access: DevMenuAccess,
    private readonly session: AdminSessionCheck,
  ) {
    this.unlocked = access === 'open';
  }

  /** Whether the menu may open, asking the server for a session but never for the password. */
  async check(): Promise<boolean> {
    if (this.unlocked || this.access !== 'password') return this.unlocked;
    this.unlocked = await this.session.signedIn().catch(() => false);
    return this.unlocked;
  }

  /** Whether the menu may open, asking for the password if there is no session. */
  async unlock(): Promise<boolean> {
    if (await this.check()) return true;
    if (this.access !== 'password') return false;
    this.unlocked = await this.session.askPassword().catch(() => false);
    return this.unlocked;
  }
}
