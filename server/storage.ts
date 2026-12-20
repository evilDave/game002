import type { AdminAction } from '../shared/adminProtocol';
import type { RunEnding } from '../shared/protocol';

/**
 * How the records are stored. The Durable Object keeps them in SQLite (sqlStorage.ts); the tests
 * use the in-memory version below, so the records logic can be tested without Cloudflare.
 */

export interface PlayerRow {
  /** SHA-256 of the player's secret key, as hex. */
  keyHash: string;
  name: string;
  /** Whether the player chose the name (false while they have the suggested one). */
  chosenName: boolean;
}

/** What the admin has decided about a player. */
export interface PlayerStanding {
  /** Left off everyone else's leaderboard, and never the record. */
  hidden: boolean;
  /** Refused every request. */
  banned: boolean;
}

export interface BestRow {
  track: string;
  keyHash: string;
  timeSeconds: number;
  /** When the time was set, milliseconds since 1970. Earlier ranks first among equal times. */
  achievedAt: number;
  /** The time at each gate, the finish last; null for a best kept without them. */
  splits: number[] | null;
}

export interface BoardRow extends BestRow {
  name: string;
}

export interface TileRow {
  index: number;
  /** The track's version when this tile last changed. */
  version: number;
  /** The tile's RGBA pixels, gzipped. */
  pixels: Uint8Array<ArrayBuffer>;
}

/** A request from a player: when, from where, and whether it was a load of the game. */
export interface Sighting {
  /** Milliseconds since 1970. */
  at: number;
  ip: string;
  country: string;
  city: string;
  /** Whether to count it as a visit (one load of the game). */
  visit: boolean;
  /** The track the player is on, from a heartbeat; left as it was when not given. */
  track?: string;
}

/** A player with what is kept about their visits and runs. */
export interface PlayerSummary extends PlayerRow, PlayerStanding {
  /** Null for players kept before visits were logged, until they come back. */
  firstSeen: number | null;
  lastSeen: number | null;
  visits: number;
  lastIp: string;
  lastCountry: string;
  lastCity: string;
  lastTrack: string;
  runs: number;
  finishes: number;
  /** Requests refused while banned, and when the latest was (null for none). */
  refused: number;
  lastRefused: number | null;
}

/** One run, logged when it ended. Times are milliseconds since 1970, by the server's clock. */
export interface RunRow {
  keyHash: string;
  track: string;
  startedAt: number;
  endedAt: number;
  ending: RunEnding;
  /** The finish time for a finished run, otherwise null. */
  timeSeconds: number | null;
  gatesCleared: number;
  gatesTotal: number;
  tuned: boolean;
}

export interface NamedRunRow extends RunRow {
  name: string;
}

/** A best as it was when the admin removed it, kept with the admin log. */
export interface KeptBest {
  best: BestRow;
  line: Uint8Array<ArrayBuffer>;
}

/** One thing the admin did. */
export interface AdminLogRow {
  /** Milliseconds since 1970. */
  at: number;
  /** Where the admin was: their IP address, city and country. */
  ip: string;
  city: string;
  country: string;
  action: AdminLogAction;
  /** The track it was on; empty when about a player only. */
  track: string;
  /** The player it was about, by their key's hash and name then; empty when about a track. */
  keyHash: string;
  name: string;
  /** What changed, in words: the time removed, the new name. */
  detail: string;
}

export type AdminLogAction = AdminAction;

/** One of a player's runs, with the fastest untuned finish they logged on the track before it. */
export interface PlayerRunRow extends RunRow {
  fastestBefore: number | null;
}

export interface RecordsStorage {
  player(keyHash: string): PlayerRow | undefined;
  savePlayer(player: PlayerRow): void;

  /** Whether the admin has hidden or banned the player; neither for one not kept. */
  standing(keyHash: string): PlayerStanding;
  saveStanding(keyHash: string, standing: PlayerStanding): void;
  /** Counts a request refused while the player is banned. */
  noteRefused(keyHash: string, at: number): void;
  /** The key hashes of players whose hash starts with this (lowercase hex). */
  keysStartingWith(prefix: string): string[];
  /** Forgets a player: their name, standing, visits, bests and lines, and run log. */
  deletePlayer(keyHash: string): void;
  /**
   * The player a key's hash plays as: the main player it was joined to, through any chain of
   * joins, or itself.
   */
  mainKey(keyHash: string): string;
  /**
   * Joins a duplicate player to their main player, whose name and standing go on: moves the
   * duplicate's runs, visits and refusals to the main player (`joinActivity`), makes the
   * duplicate's key, and every key already joined to it, play as the main player from now on,
   * and forgets the duplicate with any bests it still has. Its bests are the caller's to move first.
   */
  joinPlayer(duplicate: string, main: string): void;

  best(track: string, keyHash: string): BestRow | undefined;
  saveBest(best: BestRow, line: Uint8Array<ArrayBuffer>): void;
  removeBest(track: string, keyHash: string): void;
  /** A player's bests on every track, with their lines. */
  playerBests(keyHash: string): KeptBest[];
  /** Every best on every track, without lines. */
  allBests(): BestRow[];
  /**
   * The fastest bests on a track with their players' names: by time, then earliest set. Hidden
   * and banned players' bests are left out unless `withHidden`.
   */
  board(
    track: string,
    limit: number,
    options?: { withHidden?: boolean },
  ): (BoardRow & PlayerStanding)[];
  /** How many bests on the track, of players neither hidden nor banned, rank ahead of this one. */
  countAhead(best: BestRow): number;
  line(track: string, keyHash: string): Uint8Array<ArrayBuffer> | undefined;

  trackVersion(track: string): number;
  saveTrackVersion(track: string, version: number): void;
  tile(track: string, index: number): TileRow | undefined;
  saveTile(track: string, tile: TileRow): void;
  /** Tiles changed after the given version, by index. */
  tilesSince(track: string, version: number): TileRow[];

  /** When the track crew last visited the track, milliseconds since 1970. */
  crewVisit(track: string): number | undefined;
  saveCrewVisit(track: string, at: number): void;

  /** Forgets a track's bests, lines, tiles and version (players and run logs stay). */
  clearTrack(track: string): void;
  /**
   * Forgets a track's tiles under a new version, and remembers that version as when the picture
   * was cleared, so a game holding an older picture knows to wipe it.
   */
  clearMarks(track: string): void;
  /** The version at which the track's picture was last cleared; 0 if never. */
  clearedVersion(track: string): number;

  /** Notes a request from a player, who must already be kept. */
  seePlayer(keyHash: string, sighting: Sighting): void;
  /** Every player, last seen first (never seen last). */
  players(): PlayerSummary[];
  addRun(run: RunRow): void;
  /** The latest runs, newest first. */
  runs(limit: number): NamedRunRow[];
  /** A player's latest runs on a track, newest first. */
  playerRuns(track: string, keyHash: string, limit: number): PlayerRunRow[];
  /** Runs and finishes that ended at or after a time. */
  countRuns(since: number): { runs: number; finishes: number };
  /** How many players have a best on the track. */
  countBests(track: string): number;
  countTiles(track: string): number;

  /** Keeps what the admin did, with any bests it removed. */
  addAdminLog(entry: AdminLogRow, kept: KeptBest[]): void;
  /** What the admin did, newest first. */
  adminLog(limit: number): AdminLogRow[];
  /** The bests kept with the admin log, oldest first. */
  keptBests(): KeptBest[];

  /** Admin sessions, by the SHA-256 of their token. */
  saveSession(tokenHash: string, expiresAt: number): void;
  sessionExpiry(tokenHash: string): number | undefined;
  deleteSession(tokenHash: string): void;
}

/** Orders players last seen first, those never seen last, then by key so the order holds. */
export function compareLastSeen(a: PlayerSummary, b: PlayerSummary): number {
  return (
    (b.lastSeen ?? -1) - (a.lastSeen ?? -1) ||
    (a.keyHash < b.keyHash ? -1 : a.keyHash > b.keyHash ? 1 : 0)
  );
}

/** What is kept about a player's visits. */
export type Activity = Omit<
  PlayerSummary,
  keyof PlayerRow | keyof PlayerStanding | 'runs' | 'finishes' | 'refused' | 'lastRefused'
>;

/** Requests refused while banned, and when the latest was. */
export type Refusals = Pick<PlayerSummary, 'refused' | 'lastRefused'>;

/**
 * A main player's visits with a duplicate's joined to them: the visits added together, the
 * earliest first seen, and the latest last seen with where it was from and the track.
 */
export function joinActivity(main: Activity, duplicate: Activity): Activity {
  const seen = [main.firstSeen, duplicate.firstSeen].filter((at) => at !== null);
  const latest = (duplicate.lastSeen ?? -1) > (main.lastSeen ?? -1) ? duplicate : main;
  return {
    firstSeen: seen.length ? Math.min(...seen) : null,
    lastSeen: latest.lastSeen,
    visits: main.visits + duplicate.visits,
    lastIp: latest.lastIp,
    lastCountry: latest.lastCountry,
    lastCity: latest.lastCity,
    lastTrack: latest.lastTrack,
  };
}

/** A main player's refusals with a duplicate's joined to them. */
export function joinRefusals(main: Refusals, duplicate: Refusals): Refusals {
  const last = [main.lastRefused, duplicate.lastRefused].filter((at) => at !== null);
  return {
    refused: main.refused + duplicate.refused,
    lastRefused: last.length ? Math.max(...last) : null,
  };
}

const NO_ACTIVITY: Activity = {
  firstSeen: null,
  lastSeen: null,
  visits: 0,
  lastIp: '',
  lastCountry: '',
  lastCity: '',
  lastTrack: '',
};

const NO_STANDING: PlayerStanding = { hidden: false, banned: false };

/** Ranks bests: faster first, then the one set earlier, then by key so the order never wavers. */
export function compareBests(a: BestRow, b: BestRow): number {
  return (
    a.timeSeconds - b.timeSeconds ||
    a.achievedAt - b.achievedAt ||
    (a.keyHash < b.keyHash ? -1 : a.keyHash > b.keyHash ? 1 : 0)
  );
}

/** Records kept in memory, for tests. */
export class MemoryStorage implements RecordsStorage {
  private readonly playerRows = new Map<string, PlayerRow>();
  private readonly bests = new Map<string, { best: BestRow; line: Uint8Array<ArrayBuffer> }>();
  private readonly versions = new Map<string, number>();
  private readonly tiles = new Map<string, TileRow>();
  private readonly activity = new Map<string, Activity>();
  private readonly runLog: RunRow[] = [];
  private readonly sessions = new Map<string, number>();
  private readonly standings = new Map<string, PlayerStanding>();
  private readonly refusals = new Map<string, { count: number; last: number }>();
  private readonly cleared = new Map<string, number>();
  private readonly log: { entry: AdminLogRow; kept: KeptBest[] }[] = [];
  private readonly crewVisits = new Map<string, number>();
  /** Keys of joined players, to the main player each now plays as. */
  private readonly aliases = new Map<string, string>();

  player(keyHash: string): PlayerRow | undefined {
    const player = this.playerRows.get(keyHash);
    return player && { ...player };
  }

  savePlayer(player: PlayerRow): void {
    this.playerRows.set(player.keyHash, { ...player });
  }

  standing(keyHash: string): PlayerStanding {
    return { ...(this.standings.get(keyHash) ?? NO_STANDING) };
  }

  saveStanding(keyHash: string, standing: PlayerStanding): void {
    if (this.playerRows.has(keyHash)) this.standings.set(keyHash, { ...standing });
  }

  noteRefused(keyHash: string, at: number): void {
    const kept = this.refusals.get(keyHash);
    this.refusals.set(keyHash, { count: (kept?.count ?? 0) + 1, last: at });
  }

  keysStartingWith(prefix: string): string[] {
    return [...this.playerRows.keys()].filter((key) => key.startsWith(prefix)).sort();
  }

  deletePlayer(keyHash: string): void {
    this.playerRows.delete(keyHash);
    this.standings.delete(keyHash);
    this.refusals.delete(keyHash);
    this.activity.delete(keyHash);
    for (const [key, kept] of [...this.bests.entries()])
      if (kept.best.keyHash === keyHash) this.bests.delete(key);
    for (let i = this.runLog.length - 1; i >= 0; i--)
      if (this.runLog[i].keyHash === keyHash) this.runLog.splice(i, 1);
  }

  mainKey(keyHash: string): string {
    return this.aliases.get(keyHash) ?? keyHash;
  }

  joinPlayer(duplicate: string, main: string): void {
    for (const run of this.runLog) if (run.keyHash === duplicate) run.keyHash = main;
    this.activity.set(
      main,
      joinActivity(
        this.activity.get(main) ?? NO_ACTIVITY,
        this.activity.get(duplicate) ?? NO_ACTIVITY,
      ),
    );
    const { refused, lastRefused } = joinRefusals(
      this.refusalsOf(main),
      this.refusalsOf(duplicate),
    );
    if (lastRefused !== null) this.refusals.set(main, { count: refused, last: lastRefused });
    for (const [key, to] of this.aliases) if (to === duplicate) this.aliases.set(key, main);
    this.aliases.set(duplicate, main);
    this.deletePlayer(duplicate);
  }

  private refusalsOf(keyHash: string): Refusals {
    const kept = this.refusals.get(keyHash);
    return { refused: kept?.count ?? 0, lastRefused: kept?.last ?? null };
  }

  best(track: string, keyHash: string): BestRow | undefined {
    const kept = this.bests.get(`${track}/${keyHash}`);
    return kept && { ...kept.best };
  }

  saveBest(best: BestRow, line: Uint8Array<ArrayBuffer>): void {
    this.bests.set(`${best.track}/${best.keyHash}`, { best: { ...best }, line });
  }

  removeBest(track: string, keyHash: string): void {
    this.bests.delete(`${track}/${keyHash}`);
  }

  playerBests(keyHash: string): KeptBest[] {
    return [...this.bests.values()]
      .filter((kept) => kept.best.keyHash === keyHash)
      .map((kept) => ({ best: { ...kept.best }, line: kept.line }))
      .sort((a, b) => (a.best.track < b.best.track ? -1 : a.best.track > b.best.track ? 1 : 0));
  }

  allBests(): BestRow[] {
    return [...this.bests.values()].map((kept) => ({ ...kept.best }));
  }

  board(
    track: string,
    limit: number,
    { withHidden = false }: { withHidden?: boolean } = {},
  ): (BoardRow & PlayerStanding)[] {
    return this.trackBests(track)
      .map((best) => ({
        ...best,
        name: this.playerRows.get(best.keyHash)?.name ?? '',
        ...this.standing(best.keyHash),
      }))
      .filter((row) => withHidden || (!row.hidden && !row.banned))
      .sort(compareBests)
      .slice(0, limit);
  }

  countAhead(best: BestRow): number {
    return this.trackBests(best.track).filter((other) => {
      const { hidden, banned } = this.standing(other.keyHash);
      return !hidden && !banned && compareBests(other, best) < 0;
    }).length;
  }

  line(track: string, keyHash: string): Uint8Array<ArrayBuffer> | undefined {
    return this.bests.get(`${track}/${keyHash}`)?.line;
  }

  trackVersion(track: string): number {
    return this.versions.get(track) ?? 0;
  }

  saveTrackVersion(track: string, version: number): void {
    this.versions.set(track, version);
  }

  tile(track: string, index: number): TileRow | undefined {
    return this.tiles.get(`${track}/${index}`);
  }

  saveTile(track: string, tile: TileRow): void {
    this.tiles.set(`${track}/${tile.index}`, tile);
  }

  tilesSince(track: string, version: number): TileRow[] {
    return [...this.tiles.entries()]
      .filter(([key, tile]) => key.startsWith(`${track}/`) && tile.version > version)
      .map(([, tile]) => tile)
      .sort((a, b) => a.index - b.index);
  }

  crewVisit(track: string): number | undefined {
    return this.crewVisits.get(track);
  }

  saveCrewVisit(track: string, at: number): void {
    this.crewVisits.set(track, at);
  }

  clearTrack(track: string): void {
    for (const key of [...this.bests.keys()])
      if (key.startsWith(`${track}/`)) this.bests.delete(key);
    for (const key of [...this.tiles.keys()])
      if (key.startsWith(`${track}/`)) this.tiles.delete(key);
    this.versions.delete(track);
    this.cleared.delete(track);
  }

  clearMarks(track: string): void {
    for (const key of [...this.tiles.keys()])
      if (key.startsWith(`${track}/`)) this.tiles.delete(key);
    const version = this.trackVersion(track) + 1;
    this.versions.set(track, version);
    this.cleared.set(track, version);
  }

  clearedVersion(track: string): number {
    return this.cleared.get(track) ?? 0;
  }

  seePlayer(keyHash: string, sighting: Sighting): void {
    const kept = this.activity.get(keyHash);
    this.activity.set(keyHash, {
      firstSeen: kept?.firstSeen ?? sighting.at,
      lastSeen: sighting.at,
      visits: (kept?.visits ?? 0) + (sighting.visit ? 1 : 0),
      lastIp: sighting.ip,
      lastCountry: sighting.country,
      lastCity: sighting.city,
      lastTrack: sighting.track ?? kept?.lastTrack ?? '',
    });
  }

  players(): PlayerSummary[] {
    return [...this.playerRows.values()]
      .map((player) => {
        const runs = this.runLog.filter((run) => run.keyHash === player.keyHash);
        return {
          ...player,
          ...(this.activity.get(player.keyHash) ?? NO_ACTIVITY),
          runs: runs.length,
          finishes: runs.filter((run) => run.ending === 'finished').length,
          ...this.standing(player.keyHash),
          refused: this.refusals.get(player.keyHash)?.count ?? 0,
          lastRefused: this.refusals.get(player.keyHash)?.last ?? null,
        };
      })
      .sort(compareLastSeen);
  }

  addRun(run: RunRow): void {
    this.runLog.push({ ...run });
  }

  runs(limit: number): NamedRunRow[] {
    return [...this.runLog]
      .reverse()
      .sort((a, b) => b.endedAt - a.endedAt)
      .slice(0, limit)
      .map((run) => ({ ...run, name: this.playerRows.get(run.keyHash)?.name ?? '' }));
  }

  playerRuns(track: string, keyHash: string, limit: number): PlayerRunRow[] {
    const rows: PlayerRunRow[] = [];
    let fastest: number | null = null;
    for (const run of this.runLog) {
      if (run.track !== track || run.keyHash !== keyHash) continue;
      rows.push({ ...run, fastestBefore: fastest });
      if (run.ending === 'finished' && !run.tuned && run.timeSeconds !== null) {
        fastest = fastest === null ? run.timeSeconds : Math.min(fastest, run.timeSeconds);
      }
    }
    return rows.reverse().slice(0, limit);
  }

  countRuns(since: number): { runs: number; finishes: number } {
    const runs = this.runLog.filter((run) => run.endedAt >= since);
    return { runs: runs.length, finishes: runs.filter((run) => run.ending === 'finished').length };
  }

  countBests(track: string): number {
    return this.trackBests(track).length;
  }

  countTiles(track: string): number {
    return [...this.tiles.keys()].filter((key) => key.startsWith(`${track}/`)).length;
  }

  addAdminLog(entry: AdminLogRow, kept: KeptBest[]): void {
    this.log.push({ entry: { ...entry }, kept: kept.map((k) => ({ ...k, best: { ...k.best } })) });
  }

  adminLog(limit: number): AdminLogRow[] {
    return [...this.log]
      .reverse()
      .slice(0, limit)
      .map(({ entry }) => ({ ...entry }));
  }

  keptBests(): KeptBest[] {
    return this.log.flatMap(({ kept }) => kept);
  }

  saveSession(tokenHash: string, expiresAt: number): void {
    this.sessions.set(tokenHash, expiresAt);
  }

  sessionExpiry(tokenHash: string): number | undefined {
    return this.sessions.get(tokenHash);
  }

  deleteSession(tokenHash: string): void {
    this.sessions.delete(tokenHash);
  }

  private trackBests(track: string): BestRow[] {
    return [...this.bests.values()].filter((b) => b.best.track === track).map((b) => b.best);
  }
}
