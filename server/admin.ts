import type {
  AdminBoardEntry,
  AdminOverview,
  AdminPlayer,
  AdminRun,
  AdminTrack,
} from '../shared/adminProtocol';
import type { NamedRunRow, PlayerSummary, RecordsStorage } from './storage';
import type { TrackInfo } from './tracks';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** The admin page's rules: sign-in, sessions and what the page shows. */
export const ADMIN_CONFIG = {
  /** How long a wrong password waits before it is answered, milliseconds. */
  wrongPasswordDelayMs: 1000,
  /** Wrong passwords from one address, within `wrongTriesWindowMs`, that lock it out. */
  wrongTriesAllowed: 5,
  /** How far back wrong tries count, and how long a lockout lasts after the latest, ms. */
  wrongTriesWindowMs: 15 * MINUTE_MS,
  /** How long a session lasts after it was last used, milliseconds. */
  sessionMs: 30 * DAY_MS,
  /** Players heard from within this long count as playing now, milliseconds. */
  onlineMs: MINUTE_MS,
  /** Runs shown, newest first. */
  latestRuns: 200,
  /** Places shown on each track's leaderboard. */
  boardPlaces: 50,
  /** Hex digits of the key's hash shown to tell players apart. */
  idDigits: 8,
  /** The cookie holding the session's token. */
  cookieName: 'game002_admin',
  /** Where the browser sends the cookie: only to the server. */
  cookiePath: '/api/',
};

/** Whether a password is the right one, taking the same time whatever it is. */
export async function passwordMatches(given: string, right: string): Promise<boolean> {
  // Comparing fixed-length digests, every byte, means the time taken says nothing about how
  // much of the password was right, nor how long it is.
  const [a, b] = await Promise.all([digest(given), digest(right)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

/**
 * Locks out an address that gives too many wrong passwords. Kept in memory: a restart of the
 * records object forgets it, which is acceptable with one owner and a strong password.
 */
export class Lockout {
  private readonly tries = new Map<string, number[]>();
  /** Addresses locked out, until when. */
  private readonly until = new Map<string, number>();

  constructor(private readonly now: () => number) {}

  wrong(ip: string): void {
    const tries = [...this.recent(ip), this.now()];
    this.tries.set(ip, tries);
    if (tries.length >= ADMIN_CONFIG.wrongTriesAllowed) {
      // Locked until a full window after this, the latest wrong try; its tries are spent.
      this.until.set(ip, this.now() + ADMIN_CONFIG.wrongTriesWindowMs);
      this.tries.delete(ip);
    }
  }

  locked(ip: string): boolean {
    const until = this.until.get(ip);
    if (until === undefined) return false;
    if (until > this.now()) return true;
    this.until.delete(ip);
    return false;
  }

  /** The address's wrong tries still counting, forgetting older ones. */
  private recent(ip: string): number[] {
    const since = this.now() - ADMIN_CONFIG.wrongTriesWindowMs;
    return (this.tries.get(ip) ?? []).filter((at) => at > since);
  }
}

export type SignIn =
  | { kind: 'signedIn'; token: string }
  | { kind: 'wrong' }
  | { kind: 'locked' }
  | { kind: 'notSetUp' };

export interface AdminOptions {
  /** The admin password, from the Worker secret `ADMIN_PASSWORD`; unset refuses every sign-in. */
  password: string | undefined;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

/** Signing in to the admin page, its sessions, and what it shows. */
export class AdminService {
  private readonly lockout: Lockout;

  constructor(
    private readonly storage: RecordsStorage,
    private readonly tracks: Map<string, TrackInfo>,
    private readonly options: AdminOptions,
  ) {
    this.lockout = new Lockout(options.now);
  }

  async signIn(body: unknown, ip: string): Promise<SignIn> {
    const right = this.options.password;
    if (!right) return { kind: 'notSetUp' };
    if (this.lockout.locked(ip)) return { kind: 'locked' };
    const given =
      typeof body === 'object' && body !== null
        ? (body as { password?: unknown }).password
        : undefined;
    if (typeof given !== 'string' || !(await passwordMatches(given, right))) {
      this.lockout.wrong(ip);
      await this.options.sleep(ADMIN_CONFIG.wrongPasswordDelayMs);
      return { kind: 'wrong' };
    }
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    this.storage.saveSession(hex(await digest(token)), this.options.now() + ADMIN_CONFIG.sessionMs);
    return { kind: 'signedIn', token };
  }

  /** Whether the token is a live session; using it keeps it for another 30 days. */
  async session(token: string | undefined): Promise<boolean> {
    if (!token) return false;
    const hash = hex(await digest(token));
    const expiry = this.storage.sessionExpiry(hash);
    if (expiry === undefined) return false;
    const now = this.options.now();
    if (expiry <= now) {
      this.storage.deleteSession(hash);
      return false;
    }
    this.storage.saveSession(hash, now + ADMIN_CONFIG.sessionMs);
    return true;
  }

  async signOut(token: string | undefined): Promise<void> {
    if (token) this.storage.deleteSession(hex(await digest(token)));
  }

  /** Everything the admin page shows. */
  overview(): AdminOverview {
    const now = this.options.now();
    const today = Math.floor(now / DAY_MS) * DAY_MS;
    const players = this.storage.players().map(adminPlayer);
    const seenSince = (since: number) =>
      players.filter((p) => p.lastSeen !== null && p.lastSeen >= since);
    const online = seenSince(now - ADMIN_CONFIG.onlineMs);
    const total = this.storage.countRuns(0);
    const sinceToday = this.storage.countRuns(today);
    const tracks: AdminTrack[] = [];
    const boards: AdminOverview['boards'] = [];
    for (const track of this.tracks.keys()) {
      const entries: AdminBoardEntry[] = this.storage
        .board(track, ADMIN_CONFIG.boardPlaces)
        .map((row, i) => ({
          place: i + 1,
          name: row.name,
          id: shortId(row.keyHash),
          timeSeconds: row.timeSeconds,
          achievedAt: row.achievedAt,
        }));
      const record = entries[0];
      tracks.push({
        track,
        version: this.storage.trackVersion(track),
        bests: this.storage.countBests(track),
        tiles: this.storage.countTiles(track),
        record: record
          ? { name: record.name, id: record.id, timeSeconds: record.timeSeconds }
          : null,
      });
      boards.push({ track, entries });
    }
    return {
      now,
      counts: {
        players: players.length,
        seenToday: seenSince(today).length,
        seenWeek: seenSince(now - 7 * DAY_MS).length,
        online: online.length,
        runs: total.runs,
        finishes: total.finishes,
        runsToday: sinceToday.runs,
        finishesToday: sinceToday.finishes,
      },
      tracks,
      players,
      online,
      runs: this.storage.runs(ADMIN_CONFIG.latestRuns).map(adminRun),
      boards,
    };
  }
}

function adminPlayer(player: PlayerSummary): AdminPlayer {
  return {
    id: shortId(player.keyHash),
    name: player.name,
    chosenName: player.chosenName,
    firstSeen: player.firstSeen,
    lastSeen: player.lastSeen,
    visits: player.visits,
    ip: player.lastIp,
    country: player.lastCountry,
    city: player.lastCity,
    track: player.lastTrack,
    runs: player.runs,
    finishes: player.finishes,
  };
}

function adminRun(run: NamedRunRow): AdminRun {
  const { keyHash, ...rest } = run;
  return { ...rest, id: shortId(keyHash) };
}

function shortId(keyHash: string): string {
  return keyHash.slice(0, ADMIN_CONFIG.idDigits);
}

async function digest(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
