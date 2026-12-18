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
  place: number;
  name: string;
  id: string;
  timeSeconds: number;
  achievedAt: number;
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
  boards: { track: string; entries: AdminBoardEntry[] }[];
}
