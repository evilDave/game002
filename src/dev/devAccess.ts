/**
 * Whether this copy of the game has the dev menu. The one place that decides it: the dev menu and
 * the dev settings kept in the browser both follow it (decisions 23 and 37).
 *
 * - `admin`: the menu opens only for a browser signed in as admin, at the admin page, and then
 *   from the foyer's Dev button. Every copy: `npm start` (password `admin`), the Cloudflare copy,
 *   and the GitHub Pages copy when it was built with its own password.
 * - `off`: no dev menu, and dev settings kept in the browser are ignored.
 *
 * Decided when the game is built, from `VITE_DEPLOY_TARGET`, which each deploy workflow sets. A
 * build that does not say where it is deployed, or a Pages build without its password, has no dev
 * menu, so a missed setting fails closed.
 */
export type DevMenuAccess = 'admin' | 'off';

/** The deploy targets the workflows name in `VITE_DEPLOY_TARGET`. */
export const DEPLOY_TARGETS = { pages: 'pages', cloudflare: 'cloudflare' } as const;

export interface BuildInfo {
  /** True under the Vite dev server (`npm start`), false in a production build. */
  devServer: boolean;
  /** Where this build is deployed, from `VITE_DEPLOY_TARGET`; unset in a plain local build. */
  deployTarget: string | undefined;
  /** Whether the build keeps a Pages password to sign in with (`__PAGES_PASSWORD__`). */
  pagesPassword: boolean;
}

export function devMenuAccess(build: BuildInfo): DevMenuAccess {
  if (build.devServer) return 'admin';
  if (build.deployTarget === DEPLOY_TARGETS.cloudflare) return 'admin';
  if (build.deployTarget === DEPLOY_TARGETS.pages && build.pagesPassword) return 'admin';
  return 'off';
}

/** This build's access to the dev menu. */
export const DEV_MENU_ACCESS: DevMenuAccess = devMenuAccess({
  devServer: import.meta.env.DEV,
  deployTarget: import.meta.env.VITE_DEPLOY_TARGET,
  pagesPassword: __PAGES_PASSWORD__ !== null,
});

/** What the gate asks: whether this browser is signed in as admin (see `AdminSession`). */
export interface AdminSessionCheck {
  signedIn(): Promise<boolean>;
}

/**
 * Opens the dev menu for a browser signed in as admin, where this build has one. The game asks
 * once, as it loads: signing in or out at the admin page is seen when the game loads again.
 */
export class DevGate {
  private answer: Promise<boolean> | undefined;

  constructor(
    private readonly access: DevMenuAccess,
    private readonly session: AdminSessionCheck,
  ) {}

  /** Whether the menu may open. */
  check(): Promise<boolean> {
    if (this.access === 'off') return Promise.resolve(false);
    this.answer ??= this.session.signedIn().catch(() => false);
    return this.answer;
  }
}
