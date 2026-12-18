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

export interface BestRow {
  track: string;
  keyHash: string;
  timeSeconds: number;
  /** When the time was set, milliseconds since 1970. Earlier ranks first among equal times. */
  achievedAt: number;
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
export interface PlayerSummary extends PlayerRow {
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

export interface RecordsStorage {
  player(keyHash: string): PlayerRow | undefined;
  savePlayer(player: PlayerRow): void;

  best(track: string, keyHash: string): BestRow | undefined;
  saveBest(best: BestRow, line: Uint8Array<ArrayBuffer>): void;
  /** The fastest bests on a track with their players' names: by time, then earliest set. */
  board(track: string, limit: number): BoardRow[];
  /** How many bests on the track rank ahead of this one. */
  countAhead(best: BestRow): number;
  line(track: string, keyHash: string): Uint8Array<ArrayBuffer> | undefined;

  trackVersion(track: string): number;
  saveTrackVersion(track: string, version: number): void;
  tile(track: string, index: number): TileRow | undefined;
  saveTile(track: string, tile: TileRow): void;
  /** Tiles changed after the given version, by index. */
  tilesSince(track: string, version: number): TileRow[];

  /** Forgets a track's bests, lines, tiles and version (players and run logs stay). */
  clearTrack(track: string): void;

  /** Notes a request from a player, who must already be kept. */
  seePlayer(keyHash: string, sighting: Sighting): void;
  /** Every player, last seen first (never seen last). */
  players(): PlayerSummary[];
  addRun(run: RunRow): void;
  /** The latest runs, newest first. */
  runs(limit: number): NamedRunRow[];
  /** Runs and finishes that ended at or after a time. */
  countRuns(since: number): { runs: number; finishes: number };
  /** How many players have a best on the track. */
  countBests(track: string): number;
  countTiles(track: string): number;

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

type Activity = Omit<PlayerSummary, keyof PlayerRow | 'runs' | 'finishes'>;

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

  player(keyHash: string): PlayerRow | undefined {
    const player = this.playerRows.get(keyHash);
    return player && { ...player };
  }

  savePlayer(player: PlayerRow): void {
    this.playerRows.set(player.keyHash, { ...player });
  }

  best(track: string, keyHash: string): BestRow | undefined {
    const kept = this.bests.get(`${track}/${keyHash}`);
    return kept && { ...kept.best };
  }

  saveBest(best: BestRow, line: Uint8Array<ArrayBuffer>): void {
    this.bests.set(`${best.track}/${best.keyHash}`, { best: { ...best }, line });
  }

  board(track: string, limit: number): BoardRow[] {
    return this.trackBests(track)
      .sort(compareBests)
      .slice(0, limit)
      .map((best) => ({ ...best, name: this.playerRows.get(best.keyHash)?.name ?? '' }));
  }

  countAhead(best: BestRow): number {
    return this.trackBests(best.track).filter((other) => compareBests(other, best) < 0).length;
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

  clearTrack(track: string): void {
    for (const key of [...this.bests.keys()])
      if (key.startsWith(`${track}/`)) this.bests.delete(key);
    for (const key of [...this.tiles.keys()])
      if (key.startsWith(`${track}/`)) this.tiles.delete(key);
    this.versions.delete(track);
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
          ...(this.activity.get(player.keyHash) ?? {
            firstSeen: null,
            lastSeen: null,
            visits: 0,
            lastIp: '',
            lastCountry: '',
            lastCity: '',
            lastTrack: '',
          }),
          runs: runs.length,
          finishes: runs.filter((run) => run.ending === 'finished').length,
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
