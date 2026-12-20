import { gunzip } from '../../shared/gzip';
import type { Pixels } from '../../shared/markRaster';
import {
  API_BASE,
  PATHS,
  PLAYER_KEY_HEADER,
  PROTOCOL_VERSION,
  TILES_WIPE_HEADER,
  type BoardAnswer,
  type HealthAnswer,
  type LineOwner,
  type MarksAnswer,
  type PlayerAnswer,
  type RecentRunsAnswer,
  type RunAnswer,
  type RunLogRequest,
} from '../../shared/protocol';
import { packSegments, unpackSegments } from '../../shared/segmentCodec';
import { unpackTileBundle } from '../../shared/tileBundle';
import { SERVER_CONFIG } from '../config/server';
import type { MarkSegment } from '../rules/marks';

/** Tiles of the shared picture changed since a version, unzipped. */
export interface TileUpdate {
  version: number;
  /** The picture was cleared since the version asked from: wipe it before laying these on. */
  wipe: boolean;
  tiles: { index: number; pixels: Pixels }[];
}

/** Talks to the records server at `api/`, next to the game's page. */
export class ServerClient {
  private constructor(private readonly key: string) {}

  /** The server, if it answers in time and speaks this game's protocol; otherwise null. */
  static async connect(key: string): Promise<ServerClient | null> {
    try {
      const response = await fetch(API_BASE + PATHS.health, {
        signal: AbortSignal.timeout(SERVER_CONFIG.healthTimeoutSeconds * 1000),
      });
      if (!response.ok) return null;
      const health = (await response.json()) as HealthAnswer;
      return health.ok && health.protocol === PROTOCOL_VERSION ? new ServerClient(key) : null;
    } catch {
      return null;
    }
  }

  async player(): Promise<PlayerAnswer> {
    return (await this.call('GET', PATHS.player)).json();
  }

  /** Renames the player; null if the server refused the name. */
  async rename(name: string): Promise<PlayerAnswer | null> {
    const response = await this.call('PUT', PATHS.playerName, JSON.stringify({ name }), true);
    return response.ok ? response.json() : null;
  }

  async board(track: string): Promise<BoardAnswer> {
    return (await this.call('GET', PATHS.board(track))).json();
  }

  /** A best line, or null if there is none. */
  async line(track: string, whose: LineOwner): Promise<MarkSegment[] | null> {
    const response = await this.call('GET', PATHS.line(track, whose), undefined, true);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Line: ${response.status}`);
    return unpackSegments(new Uint8Array(await response.arrayBuffer()));
  }

  async submitRun(
    track: string,
    timeSeconds: number,
    line: MarkSegment[],
    splits: readonly number[] | null,
  ): Promise<RunAnswer> {
    const path = PATHS.runs(track, timeSeconds, splits);
    return (await this.call('POST', path, packSegments(line))).json();
  }

  /** Logs a run as it ends. With `pageClosing`, the browser finishes the send after the page goes. */
  logRun(track: string, log: RunLogRequest, pageClosing = false): void {
    void fetch(API_BASE + PATHS.log(track), {
      method: 'POST',
      headers: { [PLAYER_KEY_HEADER]: this.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(log),
      keepalive: pageClosing,
      signal: pageClosing
        ? undefined
        : AbortSignal.timeout(SERVER_CONFIG.requestTimeoutSeconds * 1000),
    }).catch(() => undefined);
  }

  /** The player's own latest runs on the track. */
  async recentRuns(track: string): Promise<RecentRunsAnswer> {
    return (await this.call('GET', PATHS.recent(track))).json();
  }

  /** The heartbeat: tells the server the player is still playing this track. */
  here(track: string): void {
    void this.call('POST', PATHS.here(track), undefined, true).catch(() => undefined);
  }

  /** Sends packed marks; true if the server took them. */
  async sendMarks(track: string, packed: Uint8Array<ArrayBuffer>): Promise<boolean> {
    try {
      const answer = (await (
        await this.call('POST', PATHS.marks(track), packed)
      ).json()) as MarksAnswer;
      return typeof answer.version === 'number';
    } catch {
      return false;
    }
  }

  /** Sends packed marks as the page closes; the browser finishes the send after the page goes. */
  sendMarksAsPageCloses(track: string, packed: Uint8Array<ArrayBuffer>): void {
    void fetch(API_BASE + PATHS.marks(track), {
      method: 'POST',
      headers: { [PLAYER_KEY_HEADER]: this.key },
      body: packed,
      keepalive: true,
    }).catch(() => undefined);
  }

  async tilesSince(track: string, since: number): Promise<TileUpdate> {
    const response = await this.call('GET', PATHS.tiles(track, since));
    const bundle = unpackTileBundle(new Uint8Array(await response.arrayBuffer()));
    const tiles = [];
    for (const tile of bundle.tiles) {
      const pixels = await gunzip(new Uint8Array(tile.data));
      tiles.push({ index: tile.index, pixels: new Uint8ClampedArray(pixels.buffer) });
    }
    return { version: bundle.version, wipe: response.headers.has(TILES_WIPE_HEADER), tiles };
  }

  async clear(track: string): Promise<void> {
    await this.call('POST', PATHS.clear(track));
  }

  /** Runs the track crew now on every track; refused but by a local development server. */
  async runCrew(): Promise<void> {
    await this.call('POST', PATHS.crew);
  }

  /** Makes a request; throws on a refusal unless `allowRefusal`. */
  private async call(
    method: string,
    path: string,
    body?: BodyInit,
    allowRefusal = false,
  ): Promise<Response> {
    const response = await fetch(API_BASE + path, {
      method,
      body,
      headers: { [PLAYER_KEY_HEADER]: this.key },
      signal: AbortSignal.timeout(SERVER_CONFIG.requestTimeoutSeconds * 1000),
    });
    if (!response.ok && !allowRefusal) throw new Error(`${method} ${path}: ${response.status}`);
    return response;
  }
}
