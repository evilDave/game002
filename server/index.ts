import { PROTOCOL_VERSION, type HealthAnswer } from '../shared/protocol';
import { RECORDS_NAME, type Env } from './env';
import { withVisitor } from './visitor';

export { Records } from './records';

/**
 * The records server: a Cloudflare Worker. It answers requests under /api/ by passing them to the
 * one records object; the game's own files are served by Cloudflare from the built `dist/`
 * folder (see wrangler.jsonc).
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      const health: HealthAnswer = { ok: true, protocol: PROTOCOL_VERSION };
      return Response.json(health);
    }
    if (url.pathname.startsWith('/api/')) {
      // The records object learns who the request is from only as Cloudflare reports it.
      return env.RECORDS.getByName(RECORDS_NAME).fetch(withVisitor(request, request.cf));
    }
    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
