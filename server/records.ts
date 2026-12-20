import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import { AdminService } from './admin';
import { handle } from './handler';
import { RecordsService } from './service';
import { SqlRecordsStorage } from './sqlStorage';
import { knownTracks } from './tracks';

/**
 * The one object holding every record in its own SQLite database. Cloudflare gives it one
 * request at a time, except while a request waits on something other than storage (see
 * `RecordsService.addMarks`). Its alarm brings the track crew (`RecordsService.maintain`): at once
 * the first time, then every day at the visit time.
 */
export class Records extends DurableObject<Env> {
  private readonly service: RecordsService;
  private readonly admin: AdminService;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const storage = new SqlRecordsStorage(ctx.storage.sql);
    this.service = new RecordsService(storage, knownTracks(), {
      now: () => Date.now(),
      random: () => Math.random(),
      allowClear: env.ALLOW_CLEAR === '1',
    });
    this.admin = new AdminService(storage, knownTracks(), {
      password: env.ADMIN_PASSWORD,
      now: () => Date.now(),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      localCookie: env.LOCAL_ADMIN_COOKIE || undefined,
    });
    void ctx.blockConcurrencyWhile(async () => {
      if ((await ctx.storage.getAlarm()) === null) {
        await ctx.storage.setAlarm(this.service.nextVisitAt());
      }
    });
  }

  /** The track crew's visit. If it fails, Cloudflare tries the alarm again. */
  async alarm(): Promise<void> {
    await this.service.maintain({ force: false });
    await this.ctx.storage.setAlarm(this.service.nextVisitAt());
  }

  fetch(request: Request): Promise<Response> {
    return handle(request, this.service, this.admin);
  }
}
