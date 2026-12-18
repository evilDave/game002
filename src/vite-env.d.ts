/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where this build is deployed: `pages` or `cloudflare`, set by the deploy workflows. */
  readonly VITE_DEPLOY_TARGET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
