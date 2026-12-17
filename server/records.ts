import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import { handle } from './handler';
import { RecordsService } from './service';
import { SqlRecordsStorage } from './sqlStorage';
import { knownTracks } from './tracks';

/**
 * The one object holding every record in its own SQLite database. Cloudflare gives it one
 * request at a time, except while a request waits on something other than storage (see
 * `RecordsService.addMarks`).
 */
export class Records extends DurableObject<Env> {
  private readonly service: RecordsService;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.service = new RecordsService(new SqlRecordsStorage(ctx.storage.sql), knownTracks(), {
      now: () => Date.now(),
      random: () => Math.random(),
      allowClear: env.ALLOW_CLEAR === '1',
    });
  }

  fetch(request: Request): Promise<Response> {
    return handle(request, this.service);
  }
}
