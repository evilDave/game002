/**
 * What the game and the records server say to each other (see
 * openspec/changes/archive/2026-12-18-share-records/design.md, decision 6). Raise the protocol number whenever a
 * request or answer changes in a way an older game would misread.
 */
export const PROTOCOL_VERSION = 1;

/** Where the server's requests start, relative to the game's page. */
export const API_BASE = 'api/';

/** The header carrying the player's secret key. */
export const PLAYER_KEY_HEADER = 'X-Player-Key';

/**
 * Set on a tiles answer when the shared picture was cleared after the version the game asked
 * from: the game wipes its picture before laying the tiles on.
 */
export const TILES_WIPE_HEADER = 'X-Tiles-Wipe';

/** A player key: what `crypto.randomUUID()` makes, or similar. */
export const PLAYER_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

export const LIMITS = {
  /** Places shown at the top of a leaderboard. */
  boardSize: 10,
  /** A player's runs given in their recent runs, newest first. */
  recentRuns: 5,
  /** Largest packed marks a request may carry, bytes: what fits in a page-closing request. */
  maxMarksBytes: 64 * 1024,
  /** Largest packed best line, bytes: about 12 minutes of driving. */
  maxLineBytes: 1024 * 1024,
  /** Longest finished time accepted, seconds. */
  maxRunSeconds: 3600,
  /** No run can average more than this along the road, metres per second. */
  maxAverageSpeedMps: 60,
  /** How far outside the map a mark may reach and still be accepted (wheels at the wall), metres. */
  mapMarginM: 5,
};

/** Request paths, after `API_BASE`. */
export const PATHS = {
  health: 'health',
  player: 'player',
  playerName: 'player/name',
  board: (track: string) => `tracks/${track}/board`,
  line: (track: string, whose: LineOwner) => `tracks/${track}/lines/${whose}`,
  /** A finished run, with its time at each gate (its splits) if it has them. */
  runs: (track: string, timeSeconds: number, splits: readonly number[] | null = null) =>
    `tracks/${track}/runs?time=${timeSeconds}` + (splits ? `&splits=${splits.join(',')}` : ''),
  marks: (track: string) => `tracks/${track}/marks`,
  tiles: (track: string, since: number) => `tracks/${track}/tiles?since=${since}`,
  clear: (track: string) => `tracks/${track}/clear`,
  /** The heartbeat: the player is still on this track. */
  here: (track: string) => `tracks/${track}/here`,
  /** A run's log, sent once when it ends. */
  log: (track: string) => `tracks/${track}/log`,
  /** Runs the track crew now, on every track (local development only). */
  crew: 'crew',
  /** The asking player's own recent runs on the track. */
  recent: (track: string) => `tracks/${track}/recent`,
  /** Signing in to admin (POST), asking whether signed in (GET), signing out (DELETE). */
  adminSession: 'admin/session',
  /** Everything the admin page shows. */
  adminOverview: 'admin/overview',
  /** Renaming a player (PUT). Players are named by the short id the admin page shows. */
  adminName: (id: string) => `admin/players/${id}/name`,
  /** Hiding, unhiding, banning or unbanning a player (POST). */
  adminStanding: (id: string, action: 'hide' | 'unhide' | 'ban' | 'unban') =>
    `admin/players/${id}/${action}`,
  /** Deleting a player (DELETE). */
  adminPlayer: (id: string) => `admin/players/${id}`,
  /** Joining duplicate players, named in the body, to their main player `id` (POST). */
  adminJoin: (id: string) => `admin/players/${id}/join`,
  /** Removing a player's best on a track (DELETE). */
  adminBest: (track: string, id: string) => `admin/tracks/${track}/bests/${id}`,
  /** Clearing a track's tyre marks (DELETE). */
  adminMarks: (track: string) => `admin/tracks/${track}/marks`,
};

/** Whose best line: the record holder's, or the asking player's own. */
export type LineOwner = 'record' | 'mine';

export interface HealthAnswer {
  ok: true;
  protocol: number;
}

export interface PlayerAnswer {
  name: string;
  /** Whether the player has chosen their name (false while they have the suggested one). */
  chosenName: boolean;
}

export interface NameRequest {
  name: string;
}

export interface BoardEntry {
  /** 1 for the record. */
  place: number;
  name: string;
  timeSeconds: number;
  /** Whether this is the asking player's own entry. */
  you: boolean;
  /** The best's time at each gate, the finish last; null for a best kept without them. */
  splits: number[] | null;
}

export interface BoardAnswer {
  /** The fastest times, fastest first, at most `LIMITS.boardSize`. */
  top: BoardEntry[];
  /** The asking player's own entry, or null if they have no time on this track. */
  you: BoardEntry | null;
}

export interface RunAnswer {
  /** Whether the run became the player's best. */
  best: boolean;
}

export interface MarksAnswer {
  /** The track's tile version after adding the marks. */
  version: number;
}

export interface ErrorAnswer {
  error: string;
}

/** How a run ended: at the finish, by a restart, or by the page closing. */
export type RunEnding = 'finished' | 'restarted' | 'left';

export const RUN_ENDINGS: readonly RunEnding[] = ['finished', 'restarted', 'left'];

/** A run's log, sent once when it ends. */
export interface RunLogRequest {
  ending: RunEnding;
  /** Time from "go" to the run's end; the finish time for a finished run, seconds. */
  elapsedSeconds: number;
  gatesCleared: number;
  /** Whether any car or surface setting differed from its config value. */
  tuned: boolean;
}

/** One of a player's recent runs on a track. */
export interface RecentRun {
  /** When it ended, milliseconds since 1970, by the clock of whoever kept it. */
  endedAt: number;
  ending: RunEnding;
  /** The finish time for a finished run, otherwise null. */
  timeSeconds: number | null;
  gatesCleared: number;
  gatesTotal: number;
  /** Whether any car or surface setting differed from its config value. */
  tuned: boolean;
  /** Whether the run was faster than every earlier finish: a new best when it was driven. */
  newBest: boolean;
}

export interface RecentRunsAnswer {
  /** The server's time when it answered, milliseconds since 1970, to set its runs' times by. */
  now: number;
  /** The player's latest runs on the track, newest first, at most `LIMITS.recentRuns`. */
  runs: RecentRun[];
}
