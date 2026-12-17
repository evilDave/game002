import {
  compareBests,
  type BestRow,
  type BoardRow,
  type PlayerRow,
  type RecordsStorage,
  type TileRow,
} from './storage';

/** The records in the Durable Object's own SQLite database. */
export class SqlRecordsStorage implements RecordsStorage {
  constructor(private readonly sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS players (
      key_hash TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      chosen_name INTEGER NOT NULL
    )`);
    sql.exec(`CREATE TABLE IF NOT EXISTS bests (
      track TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      time_seconds REAL NOT NULL,
      achieved_at INTEGER NOT NULL,
      line BLOB NOT NULL,
      PRIMARY KEY (track, key_hash)
    )`);
    sql.exec(
      'CREATE INDEX IF NOT EXISTS bests_by_rank ON bests (track, time_seconds, achieved_at, key_hash)',
    );
    sql.exec(`CREATE TABLE IF NOT EXISTS tiles (
      track TEXT NOT NULL,
      tile_index INTEGER NOT NULL,
      version INTEGER NOT NULL,
      pixels BLOB NOT NULL,
      PRIMARY KEY (track, tile_index)
    )`);
    sql.exec(`CREATE TABLE IF NOT EXISTS tracks (
      track TEXT PRIMARY KEY,
      version INTEGER NOT NULL
    )`);
  }

  player(keyHash: string): PlayerRow | undefined {
    const row = this.sql
      .exec<{ name: string; chosen_name: number }>(
        'SELECT name, chosen_name FROM players WHERE key_hash = ?',
        keyHash,
      )
      .toArray()[0];
    return row && { keyHash, name: row.name, chosenName: row.chosen_name === 1 };
  }

  savePlayer(player: PlayerRow): void {
    this.sql.exec(
      `INSERT INTO players (key_hash, name, chosen_name) VALUES (?, ?, ?)
       ON CONFLICT (key_hash) DO UPDATE SET name = excluded.name, chosen_name = excluded.chosen_name`,
      player.keyHash,
      player.name,
      player.chosenName ? 1 : 0,
    );
  }

  best(track: string, keyHash: string): BestRow | undefined {
    const row = this.sql
      .exec<{ time_seconds: number; achieved_at: number }>(
        'SELECT time_seconds, achieved_at FROM bests WHERE track = ? AND key_hash = ?',
        track,
        keyHash,
      )
      .toArray()[0];
    return row && { track, keyHash, timeSeconds: row.time_seconds, achievedAt: row.achieved_at };
  }

  saveBest(best: BestRow, line: Uint8Array<ArrayBuffer>): void {
    this.sql.exec(
      `INSERT INTO bests (track, key_hash, time_seconds, achieved_at, line) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (track, key_hash) DO UPDATE SET time_seconds = excluded.time_seconds,
         achieved_at = excluded.achieved_at, line = excluded.line`,
      best.track,
      best.keyHash,
      best.timeSeconds,
      best.achievedAt,
      ownBuffer(line),
    );
  }

  board(track: string, limit: number): BoardRow[] {
    const rows = this.sql
      .exec<{ key_hash: string; time_seconds: number; achieved_at: number; name: string | null }>(
        `SELECT bests.key_hash, time_seconds, achieved_at, players.name FROM bests
         LEFT JOIN players ON players.key_hash = bests.key_hash
         WHERE track = ? ORDER BY time_seconds, achieved_at, bests.key_hash LIMIT ?`,
        track,
        limit,
      )
      .toArray();
    return rows
      .map((row) => ({
        track,
        keyHash: row.key_hash,
        timeSeconds: row.time_seconds,
        achievedAt: row.achieved_at,
        name: row.name ?? '',
      }))
      .sort(compareBests);
  }

  countAhead(best: BestRow): number {
    return this.sql
      .exec<{ ahead: number }>(
        `SELECT COUNT(*) AS ahead FROM bests WHERE track = ? AND (time_seconds < ?
           OR (time_seconds = ? AND (achieved_at < ? OR (achieved_at = ? AND key_hash < ?))))`,
        best.track,
        best.timeSeconds,
        best.timeSeconds,
        best.achievedAt,
        best.achievedAt,
        best.keyHash,
      )
      .one().ahead;
  }

  line(track: string, keyHash: string): Uint8Array<ArrayBuffer> | undefined {
    const row = this.sql
      .exec<{ line: ArrayBuffer }>(
        'SELECT line FROM bests WHERE track = ? AND key_hash = ?',
        track,
        keyHash,
      )
      .toArray()[0];
    return row && new Uint8Array(row.line);
  }

  trackVersion(track: string): number {
    const row = this.sql
      .exec<{ version: number }>('SELECT version FROM tracks WHERE track = ?', track)
      .toArray()[0];
    return row?.version ?? 0;
  }

  saveTrackVersion(track: string, version: number): void {
    this.sql.exec(
      `INSERT INTO tracks (track, version) VALUES (?, ?)
       ON CONFLICT (track) DO UPDATE SET version = excluded.version`,
      track,
      version,
    );
  }

  tile(track: string, index: number): TileRow | undefined {
    const row = this.sql
      .exec<{ version: number; pixels: ArrayBuffer }>(
        'SELECT version, pixels FROM tiles WHERE track = ? AND tile_index = ?',
        track,
        index,
      )
      .toArray()[0];
    return row && { index, version: row.version, pixels: new Uint8Array(row.pixels) };
  }

  saveTile(track: string, tile: TileRow): void {
    this.sql.exec(
      `INSERT INTO tiles (track, tile_index, version, pixels) VALUES (?, ?, ?, ?)
       ON CONFLICT (track, tile_index) DO UPDATE SET version = excluded.version,
         pixels = excluded.pixels`,
      track,
      tile.index,
      tile.version,
      ownBuffer(tile.pixels),
    );
  }

  tilesSince(track: string, version: number): TileRow[] {
    return this.sql
      .exec<{ tile_index: number; version: number; pixels: ArrayBuffer }>(
        `SELECT tile_index, version, pixels FROM tiles WHERE track = ? AND version > ?
         ORDER BY tile_index`,
        track,
        version,
      )
      .toArray()
      .map((row) => ({
        index: row.tile_index,
        version: row.version,
        pixels: new Uint8Array(row.pixels),
      }));
  }

  clearTrack(track: string): void {
    this.sql.exec('DELETE FROM bests WHERE track = ?', track);
    this.sql.exec('DELETE FROM tiles WHERE track = ?', track);
    this.sql.exec('DELETE FROM tracks WHERE track = ?', track);
  }
}

/** The bytes as an ArrayBuffer of their own, which is how SQLite takes a BLOB. */
function ownBuffer(bytes: Uint8Array<ArrayBuffer>): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer
    : bytes.slice().buffer;
}
