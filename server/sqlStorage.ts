import type { RunEnding } from '../shared/protocol';
import {
  compareBests,
  compareLastSeen,
  joinActivity,
  joinRefusals,
  type Activity,
  type BestRow,
  type AdminLogAction,
  type AdminLogRow,
  type BoardRow,
  type KeptBest,
  type NamedRunRow,
  type PlayerRow,
  type PlayerStanding,
  type PlayerRunRow,
  type PlayerSummary,
  type RecordsStorage,
  type Refusals,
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
  'hidden INTEGER NOT NULL DEFAULT 0',
  'banned INTEGER NOT NULL DEFAULT 0',
  'refused INTEGER NOT NULL DEFAULT 0',
  'last_refused INTEGER',
];

/** Columns added to `tracks` after it was first deployed, as for `players`. */
const ADDED_TRACK_COLUMNS = ['cleared_version INTEGER NOT NULL DEFAULT 0'];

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
    // Splits came after the first bests were kept: a best kept before them has none (null).
    addMissingColumn(sql, 'bests', 'splits TEXT');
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
    addColumns(sql, 'players', ADDED_PLAYER_COLUMNS);
    addColumns(sql, 'tracks', ADDED_TRACK_COLUMNS);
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
    sql.exec(`CREATE TABLE IF NOT EXISTS admin_log (
      id INTEGER PRIMARY KEY,
      at INTEGER NOT NULL,
      ip TEXT NOT NULL,
      city TEXT NOT NULL,
      country TEXT NOT NULL,
      action TEXT NOT NULL,
      track TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      detail TEXT NOT NULL
    )`);
    // Bests the admin removed, kept so one could be put back by hand.
    sql.exec(`CREATE TABLE IF NOT EXISTS kept_bests (
      log_id INTEGER NOT NULL,
      track TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      time_seconds REAL NOT NULL,
      achieved_at INTEGER NOT NULL,
      line BLOB NOT NULL
    )`);
    addMissingColumn(sql, 'kept_bests', 'splits TEXT');
    sql.exec(`CREATE TABLE IF NOT EXISTS crew (
      track TEXT PRIMARY KEY,
      visited_at INTEGER NOT NULL
    )`);
    // Keys of players joined to another, to the main player each now plays as: always the end of
    // any chain of joins, since a join moves every key already joined to the duplicate on too.
    sql.exec(`CREATE TABLE IF NOT EXISTS aliases (
      key_hash TEXT PRIMARY KEY,
      main_hash TEXT NOT NULL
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

  standing(keyHash: string): PlayerStanding {
    const row = this.sql
      .exec<{ hidden: number; banned: number }>(
        'SELECT hidden, banned FROM players WHERE key_hash = ?',
        keyHash,
      )
      .toArray()[0];
    return { hidden: row?.hidden === 1, banned: row?.banned === 1 };
  }

  saveStanding(keyHash: string, standing: PlayerStanding): void {
    this.sql.exec(
      'UPDATE players SET hidden = ?, banned = ? WHERE key_hash = ?',
      standing.hidden ? 1 : 0,
      standing.banned ? 1 : 0,
      keyHash,
    );
  }

  noteRefused(keyHash: string, at: number): void {
    this.sql.exec(
      'UPDATE players SET refused = refused + 1, last_refused = ? WHERE key_hash = ?',
      at,
      keyHash,
    );
  }

  keysStartingWith(prefix: string): string[] {
    return this.sql
      .exec<{ key_hash: string }>(
        'SELECT key_hash FROM players WHERE substr(key_hash, 1, ?) = ? ORDER BY key_hash',
        prefix.length,
        prefix,
      )
      .toArray()
      .map((row) => row.key_hash);
  }

  deletePlayer(keyHash: string): void {
    this.sql.exec('DELETE FROM bests WHERE key_hash = ?', keyHash);
    this.sql.exec('DELETE FROM runs WHERE key_hash = ?', keyHash);
    this.sql.exec('DELETE FROM players WHERE key_hash = ?', keyHash);
  }

  mainKey(keyHash: string): string {
    return (
      this.sql
        .exec<{ main_hash: string }>('SELECT main_hash FROM aliases WHERE key_hash = ?', keyHash)
        .toArray()[0]?.main_hash ?? keyHash
    );
  }

  joinPlayer(duplicate: string, main: string): void {
    this.sql.exec('UPDATE runs SET key_hash = ? WHERE key_hash = ?', main, duplicate);
    const [mainVisits, mainRefusals] = this.visitsOf(main);
    const [duplicateVisits, duplicateRefusals] = this.visitsOf(duplicate);
    const visits = joinActivity(mainVisits, duplicateVisits);
    const refusals = joinRefusals(mainRefusals, duplicateRefusals);
    this.sql.exec(
      `UPDATE players SET first_seen = ?, last_seen = ?, visits = ?, last_ip = ?, last_country = ?,
         last_city = ?, last_track = ?, refused = ?, last_refused = ?
       WHERE key_hash = ?`,
      visits.firstSeen,
      visits.lastSeen,
      visits.visits,
      visits.lastIp,
      visits.lastCountry,
      visits.lastCity,
      visits.lastTrack,
      refusals.refused,
      refusals.lastRefused,
      main,
    );
    this.sql.exec('UPDATE aliases SET main_hash = ? WHERE main_hash = ?', main, duplicate);
    this.sql.exec(
      `INSERT INTO aliases (key_hash, main_hash) VALUES (?, ?)
       ON CONFLICT (key_hash) DO UPDATE SET main_hash = excluded.main_hash`,
      duplicate,
      main,
    );
    this.deletePlayer(duplicate);
  }

  /** A player's visits and refusals, as kept in their row. */
  private visitsOf(keyHash: string): [Activity, Refusals] {
    const row = this.sql
      .exec<{
        first_seen: number | null;
        last_seen: number | null;
        visits: number;
        last_ip: string;
        last_country: string;
        last_city: string;
        last_track: string;
        refused: number;
        last_refused: number | null;
      }>(
        `SELECT first_seen, last_seen, visits, last_ip, last_country, last_city, last_track,
           refused, last_refused FROM players WHERE key_hash = ?`,
        keyHash,
      )
      .one();
    return [
      {
        firstSeen: row.first_seen,
        lastSeen: row.last_seen,
        visits: row.visits,
        lastIp: row.last_ip,
        lastCountry: row.last_country,
        lastCity: row.last_city,
        lastTrack: row.last_track,
      },
      { refused: row.refused, lastRefused: row.last_refused },
    ];
  }

  best(track: string, keyHash: string): BestRow | undefined {
    const row = this.sql
      .exec<{ time_seconds: number; achieved_at: number; splits: string | null }>(
        'SELECT time_seconds, achieved_at, splits FROM bests WHERE track = ? AND key_hash = ?',
        track,
        keyHash,
      )
      .toArray()[0];
    return (
      row && {
        track,
        keyHash,
        timeSeconds: row.time_seconds,
        achievedAt: row.achieved_at,
        splits: readSplits(row.splits),
      }
    );
  }

  saveBest(best: BestRow, line: Uint8Array<ArrayBuffer>): void {
    this.sql.exec(
      `INSERT INTO bests (track, key_hash, time_seconds, achieved_at, line, splits)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (track, key_hash) DO UPDATE SET time_seconds = excluded.time_seconds,
         achieved_at = excluded.achieved_at, line = excluded.line, splits = excluded.splits`,
      best.track,
      best.keyHash,
      best.timeSeconds,
      best.achievedAt,
      ownBuffer(line),
      writeSplits(best.splits),
    );
  }

  removeBest(track: string, keyHash: string): void {
    this.sql.exec('DELETE FROM bests WHERE track = ? AND key_hash = ?', track, keyHash);
  }

  playerBests(keyHash: string): KeptBest[] {
    return this.sql
      .exec<{
        track: string;
        time_seconds: number;
        achieved_at: number;
        splits: string | null;
        line: ArrayBuffer;
      }>(
        `SELECT track, time_seconds, achieved_at, splits, line FROM bests WHERE key_hash = ?
         ORDER BY track`,
        keyHash,
      )
      .toArray()
      .map((row) => ({
        best: {
          track: row.track,
          keyHash,
          timeSeconds: row.time_seconds,
          achievedAt: row.achieved_at,
          splits: readSplits(row.splits),
        },
        line: new Uint8Array(row.line),
      }));
  }

  allBests(): BestRow[] {
    return this.sql
      .exec<{
        track: string;
        key_hash: string;
        time_seconds: number;
        achieved_at: number;
        splits: string | null;
      }>('SELECT track, key_hash, time_seconds, achieved_at, splits FROM bests')
      .toArray()
      .map((row) => ({
        track: row.track,
        keyHash: row.key_hash,
        timeSeconds: row.time_seconds,
        achievedAt: row.achieved_at,
        splits: readSplits(row.splits),
      }));
  }

  board(
    track: string,
    limit: number,
    { withHidden = false }: { withHidden?: boolean } = {},
  ): (BoardRow & PlayerStanding)[] {
    const rows = this.sql
      .exec<{
        key_hash: string;
        time_seconds: number;
        achieved_at: number;
        splits: string | null;
        name: string | null;
        hidden: number | null;
        banned: number | null;
      }>(
        `SELECT bests.key_hash, time_seconds, achieved_at, splits, players.name, players.hidden,
           players.banned FROM bests
         LEFT JOIN players ON players.key_hash = bests.key_hash
         WHERE track = ? AND (? OR (COALESCE(players.hidden, 0) = 0 AND COALESCE(players.banned, 0) = 0))
         ORDER BY time_seconds, achieved_at, bests.key_hash LIMIT ?`,
        track,
        withHidden ? 1 : 0,
        limit,
      )
      .toArray();
    return rows
      .map((row) => ({
        track,
        keyHash: row.key_hash,
        timeSeconds: row.time_seconds,
        achievedAt: row.achieved_at,
        splits: readSplits(row.splits),
        name: row.name ?? '',
        hidden: row.hidden === 1,
        banned: row.banned === 1,
      }))
      .sort(compareBests);
  }

  countAhead(best: BestRow): number {
    return this.sql
      .exec<{ ahead: number }>(
        `SELECT COUNT(*) AS ahead FROM bests
         LEFT JOIN players ON players.key_hash = bests.key_hash
         WHERE track = ? AND COALESCE(players.hidden, 0) = 0 AND COALESCE(players.banned, 0) = 0
           AND (time_seconds < ?
           OR (time_seconds = ? AND (achieved_at < ? OR (achieved_at = ? AND bests.key_hash < ?))))`,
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

  clearMarks(track: string): void {
    const version = this.trackVersion(track) + 1;
    this.sql.exec('DELETE FROM tiles WHERE track = ?', track);
    this.sql.exec(
      `INSERT INTO tracks (track, version, cleared_version) VALUES (?, ?, ?)
       ON CONFLICT (track) DO UPDATE SET version = excluded.version,
         cleared_version = excluded.cleared_version`,
      track,
      version,
      version,
    );
  }

  clearedVersion(track: string): number {
    const row = this.sql
      .exec<{ cleared_version: number }>(
        'SELECT cleared_version FROM tracks WHERE track = ?',
        track,
      )
      .toArray()[0];
    return row?.cleared_version ?? 0;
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

  crewVisit(track: string): number | undefined {
    return this.sql
      .exec<{ visited_at: number }>('SELECT visited_at FROM crew WHERE track = ?', track)
      .toArray()[0]?.visited_at;
  }

  saveCrewVisit(track: string, at: number): void {
    this.sql.exec(
      `INSERT INTO crew (track, visited_at) VALUES (?, ?)
       ON CONFLICT (track) DO UPDATE SET visited_at = excluded.visited_at`,
      track,
      at,
    );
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
        hidden: number;
        banned: number;
        refused: number;
        last_refused: number | null;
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
        hidden: row.hidden === 1,
        banned: row.banned === 1,
        refused: row.refused,
        lastRefused: row.last_refused,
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

  playerRuns(track: string, keyHash: string, limit: number): PlayerRunRow[] {
    return this.sql
      .exec<{
        key_hash: string;
        track: string;
        started_at: number;
        ended_at: number;
        ending: RunEnding;
        time_seconds: number | null;
        gates_cleared: number;
        gates_total: number;
        tuned: number;
        fastest_before: number | null;
      }>(
        `SELECT runs.*, (
           SELECT MIN(earlier.time_seconds) FROM runs AS earlier
           WHERE earlier.key_hash = runs.key_hash AND earlier.track = runs.track
             AND earlier.ending = 'finished' AND earlier.tuned = 0
             AND earlier.rowid < runs.rowid
         ) AS fastest_before
         FROM runs WHERE key_hash = ? AND track = ?
         ORDER BY rowid DESC LIMIT ?`,
        keyHash,
        track,
        limit,
      )
      .toArray()
      .map((row) => ({
        keyHash: row.key_hash,
        track: row.track,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        ending: row.ending,
        timeSeconds: row.time_seconds,
        gatesCleared: row.gates_cleared,
        gatesTotal: row.gates_total,
        tuned: row.tuned === 1,
        fastestBefore: row.fastest_before,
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

  addAdminLog(entry: AdminLogRow, kept: KeptBest[]): void {
    const { id } = this.sql
      .exec<{ id: number }>(
        `INSERT INTO admin_log (at, ip, city, country, action, track, key_hash, name, detail)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        entry.at,
        entry.ip,
        entry.city,
        entry.country,
        entry.action,
        entry.track,
        entry.keyHash,
        entry.name,
        entry.detail,
      )
      .one();
    for (const { best, line } of kept) {
      this.sql.exec(
        `INSERT INTO kept_bests (log_id, track, key_hash, time_seconds, achieved_at, line, splits)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id,
        best.track,
        best.keyHash,
        best.timeSeconds,
        best.achievedAt,
        ownBuffer(line),
        writeSplits(best.splits),
      );
    }
  }

  adminLog(limit: number): AdminLogRow[] {
    return this.sql
      .exec<{
        at: number;
        ip: string;
        city: string;
        country: string;
        action: AdminLogAction;
        track: string;
        key_hash: string;
        name: string;
        detail: string;
      }>('SELECT * FROM admin_log ORDER BY id DESC LIMIT ?', limit)
      .toArray()
      .map((row) => ({
        at: row.at,
        ip: row.ip,
        city: row.city,
        country: row.country,
        action: row.action,
        track: row.track,
        keyHash: row.key_hash,
        name: row.name,
        detail: row.detail,
      }));
  }

  keptBests(): KeptBest[] {
    return this.sql
      .exec<{
        track: string;
        key_hash: string;
        time_seconds: number;
        achieved_at: number;
        splits: string | null;
        line: ArrayBuffer;
      }>('SELECT * FROM kept_bests ORDER BY rowid')
      .toArray()
      .map((row) => ({
        best: {
          track: row.track,
          keyHash: row.key_hash,
          timeSeconds: row.time_seconds,
          achievedAt: row.achieved_at,
          splits: readSplits(row.splits),
        },
        line: new Uint8Array(row.line),
      }));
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

/** Adds to a table the columns it lacks, from its list of added columns. */
function addColumns(sql: SqlStorage, table: string, added: readonly string[]): void {
  const columns = new Set(
    sql
      .exec<{ name: string }>(`PRAGMA table_info(${table})`)
      .toArray()
      .map((c) => c.name),
  );
  for (const column of added) {
    if (!columns.has(column.split(' ')[0])) sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column}`);
  }
}

/** The bytes as an ArrayBuffer of their own, which is how SQLite takes a BLOB. */
function ownBuffer(bytes: Uint8Array<ArrayBuffer>): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer
    : bytes.slice().buffer;
}

/** Splits as kept in a best's row: a JSON list of seconds, or null. */
function readSplits(kept: string | null): number[] | null {
  return kept === null ? null : (JSON.parse(kept) as number[]);
}

function writeSplits(splits: number[] | null): string | null {
  return splits ? JSON.stringify(splits) : null;
}

/** Adds a column to a table kept before the column was, if it is not there yet. */
function addMissingColumn(sql: SqlStorage, table: string, column: string): void {
  const columns = sql
    .exec<{ name: string }>(`PRAGMA table_info(${table})`)
    .toArray()
    .map((c) => c.name);
  if (!columns.includes(column.split(' ')[0]))
    sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column}`);
}
