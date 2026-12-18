/**
 * Whether this copy of the game has the dev menu. The one place that decides it: the dev menu and
 * the dev settings kept in the browser both follow it.
 *
 * - `open`: the dev menu works as it always has. Locally (`npm start`) and on the GitHub Pages
 *   copy, whose records are kept in each browser.
 * - `off`: no dev menu, and dev settings kept in the browser are ignored. The Cloudflare copy,
 *   where a changed car could drive a time onto the shared leaderboard.
 *
 * Decided when the game is built, from `VITE_DEPLOY_TARGET`, which each deploy workflow sets. A
 * build that does not say where it is deployed has no dev menu, so a missed setting fails closed.
 */
export type DevMenuAccess = 'open' | 'off';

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
  return 'off';
}

/** This build's access to the dev menu. */
export const DEV_MENU_ACCESS: DevMenuAccess = devMenuAccess({
  devServer: import.meta.env.DEV,
  deployTarget: import.meta.env.VITE_DEPLOY_TARGET,
});
