/**
 * Who a request comes from, as Cloudflare reports it: the IP address, country and city. The
 * Worker reads them and passes them to the records object in headers of its own, always
 * overwriting any the browser sent, so a player cannot choose what is kept about them.
 */
export interface Visitor {
  /** Empty when not known, as for every field. */
  ip: string;
  country: string;
  city: string;
}

/** What the Worker reads from where Cloudflare says a request comes from (`request.cf`). */
interface Place {
  country?: unknown;
  city?: unknown;
}

const HEADERS = {
  ip: 'X-Visitor-Ip',
  country: 'X-Visitor-Country',
  city: 'X-Visitor-City',
} as const;

/** The request, with the visitor Cloudflare reports in its headers in place of any sent. */
export function withVisitor(request: Request, cf: unknown): Request {
  const place = cf as Place | undefined;
  const headers = new Headers(request.headers);
  const visitor: Visitor = {
    ip: request.headers.get('CF-Connecting-IP') ?? '',
    country: typeof place?.country === 'string' ? place.country : '',
    city: typeof place?.city === 'string' ? place.city : '',
  };
  for (const field of Object.keys(HEADERS) as (keyof Visitor)[]) {
    // Header values must be plain bytes; a city such as Besançon is sent encoded.
    headers.set(HEADERS[field], encodeURIComponent(visitor[field]));
  }
  return new Request(request, { headers });
}

/** The visitor the Worker passed on (see `withVisitor`). */
export function readVisitor(headers: Headers): Visitor {
  const read = (name: string) => {
    try {
      return decodeURIComponent(headers.get(name) ?? '');
    } catch {
      return '';
    }
  };
  return { ip: read(HEADERS.ip), country: read(HEADERS.country), city: read(HEADERS.city) };
}
