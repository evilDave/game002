import type { Records } from './records';

/** What Cloudflare gives the server (see wrangler.jsonc). */
export interface Env {
  /** The one object holding every record. */
  RECORDS: DurableObjectNamespace<Records>;
  /**
   * Set to "1" only for local development (by `npm start`, see vite.config.ts) to allow clearing a
   * track's records. Unset on the deployed server, so clearing is refused there.
   */
  ALLOW_CLEAR?: string;
  /**
   * The admin page's password: a Worker secret, passed by the "Deploy to Cloudflare" workflow
   * from the GitHub secret of the same name; always `admin` locally (vite.config.ts). Unset or empty
   * refuses every sign-in.
   */
  ADMIN_PASSWORD?: string;
  /**
   * Set only by `npm start`, which passes it to `wrangler dev`: the local session cookie's name,
   * carrying the records server's port. Set, the cookie goes without `Secure`, so plain `http`
   * (the Tailscale address) keeps it (see `AdminOptions.localCookie`). Never set when deployed.
   */
  LOCAL_ADMIN_COOKIE?: string;
}

/** The name of the one records object. */
export const RECORDS_NAME = 'records';
