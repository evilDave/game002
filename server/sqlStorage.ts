import type { RunEnding } from '../shared/protocol';
import {
  compareBests,
  compareLastSeen,
  type BestRow,
  type BoardRow,
  type NamedRunRow,
  type PlayerRow,
  type PlayerSummary,
  type RecordsStorage,
  type RunRow,
  type Sighting,
  type TileRow,
} from './storage';

/**
 * Columns added to `players` after it was first deployed, added to a database that lacks them.
 * Never change one once deployed; add another.
 */
const ADDED_PLAYER_COLUMNS = [
  'first_seen INTEGER',
  'last_seen INTEGER',
  'visits INTEGER NOT NULL DEFAULT 0',
  "last_ip TEXT NOT NULL DEFAULT ''",
  "last_country TEXT NOT NULL DEFAULT ''",
  "last_city TEXT NOT NULL DEFAULT ''",
  "last_track TEXT NOT NULL DEFAULT ''",
];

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
    const columns = new Set(
      sql
        .exec<{ name: string }>('PRAGMA table_info(players)')
        .toArray()
        .map((c) => c.name),
    );
    for (const column of ADDED_PLAYER_COLUMNS) {
      if (!columns.has(column.split(' ')[0])) sql.exec(`ALTER TABLE players ADD COLUMN ${column}`);
    }
    sql.exec(`CREATE TABLE IF NOT EXISTS runs (
      key_hash TEXT NOT NULL,
      track TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      ended_at INTEGER NOT NULL,
      ending TEXT NOT NULL,
      time_seconds REAL,
      gates_cleared INTEGER NOT NULL,
      gates_total INTEGER NOT NULL,
      tuned INTEGER NOT NULL
    )`);
    sql.exec('CREATE INDEX IF NOT EXISTS runs_by_end ON runs (ended_at)');
    sql.exec('CREATE INDEX IF NOT EXISTS runs_by_player ON runs (key_hash)');
    sql.exec(`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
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

  seePlayer(keyHash: string, sighting: Sighting): void {
    this.sql.exec(
      `UPDATE players SET first_seen = COALESCE(first_seen, ?), last_seen = ?,
         visits = visits + ?, last_ip = ?, last_country = ?, last_city = ?,
         last_track = COALESCE(?, last_track)
       WHERE key_hash = ?`,
      sighting.at,
      sighting.at,
      sighting.visit ? 1 : 0,
      sighting.ip,
      sighting.country,
      sighting.city,
      sighting.track ?? null,
      keyHash,
    );
  }

  players(): PlayerSummary[] {
    return this.sql
      .exec<{
        key_hash: string;
        name: string;
        chosen_name: number;
        first_seen: number | null;
        last_seen: number | null;
        visits: number;
        last_ip: string;
        last_country: string;
        last_city: string;
        last_track: string;
        runs: number | null;
        finishes: number | null;
      }>(
        `SELECT players.*, counts.runs, counts.finishes FROM players
         LEFT JOIN (SELECT key_hash, COUNT(*) AS runs, SUM(ending = 'finished') AS finishes
                    FROM runs GROUP BY key_hash) AS counts
           ON counts.key_hash = players.key_hash`,
      )
      .toArray()
      .map((row) => ({
        keyHash: row.key_hash,
        name: row.name,
        chosenName: row.chosen_name === 1,
        firstSeen: row.first_seen,
        lastSeen: row.last_seen,
        visits: row.visits,
        lastIp: row.last_ip,
        lastCountry: row.last_country,
        lastCity: row.last_city,
        lastTrack: row.last_track,
        runs: row.runs ?? 0,
        finishes: row.finishes ?? 0,
      }))
      .sort(compareLastSeen);
  }

  addRun(run: RunRow): void {
    this.sql.exec(
      `INSERT INTO runs (key_hash, track, started_at, ended_at, ending, time_seconds,
         gates_cleared, gates_total, tuned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      run.keyHash,
      run.track,
      run.startedAt,
      run.endedAt,
      run.ending,
      run.timeSeconds,
      run.gatesCleared,
      run.gatesTotal,
      run.tuned ? 1 : 0,
    );
  }

  runs(limit: number): NamedRunRow[] {
    return this.sql
      .exec<{
        key_hash: string;
        name: string | null;
        track: string;
        started_at: number;
        ended_at: number;
        ending: RunEnding;
        time_seconds: number | null;
        gates_cleared: number;
        gates_total: number;
        tuned: number;
      }>(
        `SELECT runs.*, players.name FROM runs
         LEFT JOIN players ON players.key_hash = runs.key_hash
         ORDER BY ended_at DESC, runs.rowid DESC LIMIT ?`,
        limit,
      )
      .toArray()
      .map((row) => ({
        keyHash: row.key_hash,
        name: row.name ?? '',
        track: row.track,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        ending: row.ending,
        timeSeconds: row.time_seconds,
        gatesCleared: row.gates_cleared,
        gatesTotal: row.gates_total,
        tuned: row.tuned === 1,
      }));
  }

  countRuns(since: number): { runs: number; finishes: number } {
    const row = this.sql
      .exec<{ runs: number; finishes: number | null }>(
        `SELECT COUNT(*) AS runs, SUM(ending = 'finished') AS finishes FROM runs
         WHERE ended_at >= ?`,
        since,
      )
      .one();
    return { runs: row.runs, finishes: row.finishes ?? 0 };
  }

  countBests(track: string): number {
    return this.sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM bests WHERE track = ?', track)
      .one().n;
  }

  countTiles(track: string): number {
    return this.sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM tiles WHERE track = ?', track)
      .one().n;
  }

  saveSession(tokenHash: string, expiresAt: number): void {
    this.sql.exec(
      `INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)
       ON CONFLICT (token_hash) DO UPDATE SET expires_at = excluded.expires_at`,
      tokenHash,
      expiresAt,
    );
  }

  sessionExpiry(tokenHash: string): number | undefined {
    return this.sql
      .exec<{ expires_at: number }>(
        'SELECT expires_at FROM sessions WHERE token_hash = ?',
        tokenHash,
      )
      .toArray()[0]?.expires_at;
  }

  deleteSession(tokenHash: string): void {
    this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
  }
}

/** The bytes as an ArrayBuffer of their own, which is how SQLite takes a BLOB. */
function ownBuffer(bytes: Uint8Array<ArrayBuffer>): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer
    : bytes.slice().buffer;
}
