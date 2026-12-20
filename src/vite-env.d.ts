/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where this build is deployed: `pages` or `cloudflare`, set by the deploy workflows. */
  readonly VITE_DEPLOY_TARGET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/**
 * The GitHub Pages copy's admin password as a salted hash, made by its build from the secret
 * `PAGES_ADMIN_PASSWORD` (see vite.config.ts); null in every other build, and in a Pages build
 * without the secret.
 */
declare const __PAGES_PASSWORD__: import('./admin/pagesPassword').PagesPasswordHash | null;
