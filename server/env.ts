import type { Records } from './records';

/** What Cloudflare gives the server (see wrangler.jsonc). */
export interface Env {
  /** The one object holding every record. */
  RECORDS: DurableObjectNamespace<Records>;
  /**
   * Set to "1" only for local development (in `.dev.vars`, which git ignores) to allow clearing a
   * track's records. Unset on the deployed server, so clearing is refused there.
   */
  ALLOW_CLEAR?: string;
  /**
   * The admin page's password: a Worker secret, passed by the "Deploy to Cloudflare" workflow
   * from the GitHub secret of the same name; `admin` locally, from `.dev.vars`. Unset or empty
   * refuses every sign-in.
   */
  ADMIN_PASSWORD?: string;
}

/** The name of the one records object. */
export const RECORDS_NAME = 'records';
