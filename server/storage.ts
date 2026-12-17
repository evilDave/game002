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

  /** Forgets a track's bests, lines, tiles and version (players stay). */
  clearTrack(track: string): void;
}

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
  private readonly players = new Map<string, PlayerRow>();
  private readonly bests = new Map<string, { best: BestRow; line: Uint8Array<ArrayBuffer> }>();
  private readonly versions = new Map<string, number>();
  private readonly tiles = new Map<string, TileRow>();

  player(keyHash: string): PlayerRow | undefined {
    const player = this.players.get(keyHash);
    return player && { ...player };
  }

  savePlayer(player: PlayerRow): void {
    this.players.set(player.keyHash, { ...player });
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
      .map((best) => ({ ...best, name: this.players.get(best.keyHash)?.name ?? '' }));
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

  private trackBests(track: string): BestRow[] {
    return [...this.bests.values()].filter((b) => b.best.track === track).map((b) => b.best);
  }
}
