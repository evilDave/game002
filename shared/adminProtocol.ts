import type { RunEnding } from './protocol';

/** What the admin page and the server say to each other, under `api/admin/`. */

export interface AdminSignInRequest {
  password: string;
}

export interface AdminSessionAnswer {
  signedIn: boolean;
}

/** A player as the admin page shows them. Times are milliseconds since 1970. */
export interface AdminPlayer {
  /** The first hex digits of the hash of the player's key, to tell apart players of one name. */
  id: string;
  name: string;
  chosenName: boolean;
  /** Null for players made before visits were logged, until they come back. */
  firstSeen: number | null;
  lastSeen: number | null;
  visits: number;
  /** The last IP address, country and city; empty when not known. */
  ip: string;
  country: string;
  city: string;
  /** The track of the last heartbeat; empty when none. */
  track: string;
  runs: number;
  finishes: number;
  /** Left off everyone else's leaderboard, and never the record. */
  hidden: boolean;
  /** Refused every request. */
  banned: boolean;
  /** Requests refused while banned, and when the latest was (null for none). */
  refused: number;
  lastRefused: number | null;
  /** The player's best on each track they have one, by track. */
  bests: AdminBest[];
}

/** A player's best on a track, as the admin page needs it to say what a join changes. */
export interface AdminBest {
  track: string;
  timeSeconds: number;
  /** When it was set, milliseconds since 1970. */
  achievedAt: number;
}

/**
 * Which best stays when players are joined and more than one has a best on a track: the fastest,
 * or of equal times the one set first, or of those the first given (the main player's, given first).
 */
export function fastestBest<T extends Pick<AdminBest, 'timeSeconds' | 'achievedAt'>>(
  bests: readonly T[],
): T {
  return bests.reduce((kept, best) =>
    best.timeSeconds < kept.timeSeconds ||
    (best.timeSeconds === kept.timeSeconds && best.achievedAt < kept.achievedAt)
      ? best
      : kept,
  );
}

export interface AdminRun {
  id: string;
  name: string;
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

export interface AdminCounts {
  players: number;
  /** Players seen since midnight (UTC). */
  seenToday: number;
  /** Players seen in the last 7 days. */
  seenWeek: number;
  online: number;
  runs: number;
  finishes: number;
  runsToday: number;
  finishesToday: number;
}

export interface AdminTrack {
  track: string;
  version: number;
  /** Players with a best on the track. */
  bests: number;
  tiles: number;
  record: { name: string; id: string; timeSeconds: number } | null;
}

export interface AdminBoardEntry {
  /** The place others see; null for a hidden or banned player, whom others do not see. */
  place: number | null;
  name: string;
  id: string;
  timeSeconds: number;
  achievedAt: number;
  hidden: boolean;
  banned: boolean;
}

/** Something the admin can do. Players are named by their short id. */
export type AdminAct =
  | { action: 'rename' | 'hide' | 'unhide' | 'ban' | 'unban' | 'deletePlayer'; id: string }
  /** Joins the players named in the body (`AdminJoinRequest`) to the main player `id`. */
  | { action: 'joinPlayer'; id: string }
  | { action: 'removeBest'; track: string; id: string }
  | { action: 'clearMarks'; track: string };

export type AdminAction = AdminAct['action'];

export interface AdminRenameRequest {
  name: string;
}

/** The players to join to the main player, by their short ids. */
export interface AdminJoinRequest {
  ids: string[];
}

/** One thing the admin did, as the page shows it; also the answer to an action. */
export interface AdminLogEntry {
  at: number;
  /** Where the admin was. */
  ip: string;
  city: string;
  country: string;
  action: AdminAction;
  /** Empty when about a player only. */
  track: string;
  /** The player's short id and name at the time; empty when about a track. */
  id: string;
  name: string;
  /** What changed, in words: the time removed, the new name. */
  detail: string;
}

export interface AdminOverview {
  /** The server's time when it answered. */
  now: number;
  counts: AdminCounts;
  tracks: AdminTrack[];
  /** Every player, last seen first. */
  players: AdminPlayer[];
  /** Players heard from in the last minute. */
  online: AdminPlayer[];
  /** The latest runs, newest first. */
  runs: AdminRun[];
  /** Each track's leaderboard, hidden and banned players included. */
  boards: { track: string; entries: AdminBoardEntry[] }[];
  /** What the admin did, newest first. */
  log: AdminLogEntry[];
}
