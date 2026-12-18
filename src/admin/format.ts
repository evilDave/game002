/** How the admin page writes times and places. */

const UNITS: [ms: number, one: string, many: string][] = [
  [24 * 60 * 60 * 1000, 'day', 'days'],
  [60 * 60 * 1000, 'h', 'h'],
  [60 * 1000, 'min', 'min'],
  [1000, 's', 's'],
];

/** How long before `now` a time was, in the largest whole unit: "3 h ago". */
export function ago(at: number, now: number): string {
  const ms = now - at;
  for (const [size, one, many] of UNITS) {
    const count = Math.floor(ms / size);
    if (count >= 1) return `${count} ${count === 1 ? one : many} ago`;
  }
  return 'now';
}

/** A time in the browser's own time zone, with how long ago it was; "—" for none. */
export function when(at: number | null, now: number): string {
  if (at === null) return '—';
  const date = new Date(at).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${date} (${ago(at, now)})`;
}

/** Where a player connected from: "Wellington, NZ", or what is known of it. */
export function place(city: string, country: string): string {
  return [city, country].filter(Boolean).join(', ') || '—';
}
