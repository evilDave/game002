import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

/** The one object holding every record in its own SQLite database. */
export class Records extends DurableObject<Env> {}
