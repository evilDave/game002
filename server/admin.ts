import {
  fastestBest,
  type AdminAct,
  type AdminBest,
  type AdminBoardEntry,
  type AdminLogEntry,
  type AdminOverview,
  type AdminPlayer,
  type AdminRun,
  type AdminTrack,
} from '../shared/adminProtocol';
import { cleanName } from '../shared/names';
import { formatTime } from '../src/hud/formatTime';
import { HttpError } from './service';
import type {
  AdminLogRow,
  BestRow,
  KeptBest,
  NamedRunRow,
  PlayerSummary,
  RecordsStorage,
} from './storage';
import type { TrackInfo } from './tracks';
import type { Visitor } from './visitor';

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
  /** Admin log entries shown, newest first. */
  logEntries: 200,
  /** Hex digits of the key's hash shown to tell players apart. */
  idDigits: 8,
  /** The cookie holding the session's token (the local server names its own: `AdminOptions`). */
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
  /**
   * Set only on the local records server (`npm start`): the session cookie's name there, carrying
   * its port, and the cookie goes without `Secure`. Browsers keep a `Secure` cookie only over
   * `https` (or `localhost`), and the local game is plain `http`, over Tailscale too. Cookies
   * ignore ports, so the name keeps each checkout's sign-in apart.
   */
  localCookie?: string;
}

/** The session cookie: its name, and whether browsers may send it only over `https`. */
export interface AdminCookie {
  name: string;
  secure: boolean;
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

  /** The session cookie: `Secure` and named by `ADMIN_CONFIG`, except on the local server. */
  get cookie(): AdminCookie {
    const local = this.options.localCookie;
    return local ? { name: local, secure: false } : { name: ADMIN_CONFIG.cookieName, secure: true };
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

  /**
   * Does one admin action, as the admin at `from` asked, and keeps it in the admin log. Refuses,
   * changing nothing, when the player or track is not known or the request cannot be read.
   */
  act(act: AdminAct, body: unknown, from: Visitor): AdminLogEntry {
    const track = 'track' in act ? act.track : '';
    if (track && !this.tracks.has(track)) throw new HttpError(404, 'No such track');
    const keyHash = 'id' in act ? this.findPlayer(act.id) : '';
    const player = keyHash ? this.storage.player(keyHash) : undefined;
    let detail = '';
    let kept: KeptBest[] = [];
    switch (act.action) {
      case 'rename': {
        const name = cleanName(
          typeof body === 'object' && body !== null ? (body as { name?: unknown }).name : undefined,
        );
        if (name === undefined) throw new HttpError(400, 'That name cannot be used');
        this.storage.savePlayer({ keyHash, name, chosenName: true });
        detail = `to ${name}`;
        break;
      }
      case 'hide':
      case 'unhide':
      case 'ban':
      case 'unban': {
        const standing = this.storage.standing(keyHash);
        if (act.action === 'hide' || act.action === 'unhide')
          standing.hidden = act.action === 'hide';
        else standing.banned = act.action === 'ban';
        this.storage.saveStanding(keyHash, standing);
        break;
      }
      case 'deletePlayer': {
        kept = this.storage.playerBests(keyHash);
        const runs = this.storage.players().find((p) => p.keyHash === keyHash)?.runs ?? 0;
        this.storage.deletePlayer(keyHash);
        detail = `${count(kept.length, 'best')}, ${count(runs, 'run')}`;
        break;
      }
      case 'removeBest': {
        const best = this.storage.best(track, keyHash);
        const line = this.storage.line(track, keyHash);
        if (!best || !line) throw new HttpError(404, 'That player has no best on this track');
        kept = [{ best, line }];
        this.storage.removeBest(track, keyHash);
        detail = formatTime(best.timeSeconds);
        break;
      }
      case 'clearMarks':
        detail = count(this.storage.countTiles(track), 'tile');
        this.storage.clearMarks(track);
        break;
      case 'joinPlayer': {
        const joined = this.playersToJoin(body, keyHash);
        const runs = this.storage
          .players()
          .filter((p) => joined.includes(p.keyHash))
          .reduce((sum, p) => sum + p.runs, 0);
        let moved = 0;
        const tracks = new Set(
          joined.flatMap((k) => this.storage.playerBests(k)).map((b) => b.best.track),
        );
        for (const track of tracks) {
          // The main player's first, so it stays where the fastest is a tie in every way.
          const bests = [keyHash, ...joined].flatMap((k) => {
            const best = this.storage.best(track, k);
            return best ? [{ best, line: this.storage.line(track, k)! }] : [];
          });
          const stays = fastestBest(bests.map((b) => b.best));
          for (const other of bests) if (other.best !== stays) kept.push(other);
          if (stays.keyHash !== keyHash) {
            const line = bests.find((b) => b.best === stays)!.line;
            this.storage.saveBest({ ...stays, keyHash }, line);
            moved += 1;
          }
        }
        const who = listed(
          joined.map((k) => `${this.storage.player(k)?.name || '—'} (${shortId(k)})`),
        );
        for (const duplicate of joined) this.storage.joinPlayer(duplicate, keyHash);
        detail =
          `${who}, with ${count(runs, 'run')}, ${count(moved, 'best')} moved and ` +
          `${kept.length} set aside`;
        break;
      }
    }
    const row: AdminLogRow = {
      at: this.options.now(),
      ...from,
      action: act.action,
      track,
      keyHash,
      name: player?.name ?? '',
      detail,
    };
    this.storage.addAdminLog(row, kept);
    return adminLogEntry(row);
  }

  /**
   * The players a join names, by key hash: refused unless every id is one player, other than the
   * main player and each named once.
   */
  private playersToJoin(body: unknown, main: string): string[] {
    const ids =
      typeof body === 'object' && body !== null ? (body as { ids?: unknown }).ids : undefined;
    if (
      !Array.isArray(ids) ||
      ids.length === 0 ||
      !ids.every((id) => typeof id === 'string' && /^[0-9a-f]{4,64}$/.test(id))
    )
      throw new HttpError(400, 'Name the players to join');
    const keys = (ids as string[]).map((id) => this.findPlayer(id));
    if (keys.includes(main)) throw new HttpError(400, 'A player cannot be joined to itself');
    if (new Set(keys).size !== keys.length) throw new HttpError(400, 'A player is named twice');
    return keys;
  }

  /** The one player whose key's hash starts with the id. */
  private findPlayer(id: string): string {
    const keys = this.storage.keysStartingWith(id);
    if (keys.length === 0) throw new HttpError(404, 'No such player');
    if (keys.length > 1) throw new HttpError(409, 'That id is more than one player’s');
    return keys[0];
  }

  /** Everything the admin page shows. */
  overview(): AdminOverview {
    const now = this.options.now();
    const today = Math.floor(now / DAY_MS) * DAY_MS;
    const bests = bestsByPlayer(this.storage.allBests());
    const players = this.storage
      .players()
      .map((player) => adminPlayer(player, bests.get(player.keyHash) ?? []));
    const seenSince = (since: number) =>
      players.filter((p) => p.lastSeen !== null && p.lastSeen >= since);
    const online = seenSince(now - ADMIN_CONFIG.onlineMs);
    const total = this.storage.countRuns(0);
    const sinceToday = this.storage.countRuns(today);
    const tracks: AdminTrack[] = [];
    const boards: AdminOverview['boards'] = [];
    for (const track of this.tracks.keys()) {
      let place = 0;
      const entries: AdminBoardEntry[] = this.storage
        .board(track, ADMIN_CONFIG.boardPlaces, { withHidden: true })
        .map((row) => ({
          place: row.hidden || row.banned ? null : ++place,
          name: row.name,
          id: shortId(row.keyHash),
          timeSeconds: row.timeSeconds,
          achievedAt: row.achievedAt,
          hidden: row.hidden,
          banned: row.banned,
        }));
      const record = entries.find((entry) => entry.place !== null);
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
      log: this.storage.adminLog(ADMIN_CONFIG.logEntries).map(adminLogEntry),
    };
  }
}

/** Each player's bests, by track, under their key's hash. */
function bestsByPlayer(bests: BestRow[]): Map<string, AdminBest[]> {
  const players = new Map<string, AdminBest[]>();
  for (const { keyHash, track, timeSeconds, achievedAt } of bests) {
    const list = players.get(keyHash) ?? [];
    list.push({ track, timeSeconds, achievedAt });
    players.set(keyHash, list);
  }
  for (const list of players.values())
    list.sort((a, b) => (a.track < b.track ? -1 : a.track > b.track ? 1 : 0));
  return players;
}

function adminPlayer(player: PlayerSummary, bests: AdminBest[]): AdminPlayer {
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
    hidden: player.hidden,
    banned: player.banned,
    refused: player.refused,
    lastRefused: player.lastRefused,
    bests,
  };
}

function adminLogEntry(row: AdminLogRow): AdminLogEntry {
  const { keyHash, ...rest } = row;
  return { ...rest, id: keyHash ? shortId(keyHash) : '' };
}

/** "Alice", "Alice and Bob", "Alice, Bob and Carol". */
function listed(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** "1 best", "3 runs". */
function count(n: number, thing: string): string {
  return `${n} ${thing}${n === 1 ? '' : 's'}`;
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
