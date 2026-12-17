import { cleanName, suggestName } from '../shared/names';
import {
  LIMITS,
  type BoardAnswer,
  type BoardEntry,
  type LineOwner,
  type PlayerAnswer,
  type RunAnswer,
} from '../shared/protocol';
import { unpackSegments } from '../shared/segmentCodec';
import type { MarkSegment } from '../src/rules/marks';
import type { BoardRow, PlayerRow, RecordsStorage } from './storage';
import { checkRunTime, checkSegmentsOnMap, type TrackInfo } from './tracks';

/** A refusal, answered with this HTTP status. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface ServiceOptions {
  /** The time now, milliseconds since 1970. */
  now: () => number;
  random: () => number;
  /** Whether clearing a track's records is allowed (local development only). */
  allowClear: boolean;
}

/**
 * The records logic: players and their names, best times and lines, and the leaderboard. Players
 * are known by the SHA-256 of their secret key (`keyHash`), never by the key itself.
 */
export class RecordsService {
  constructor(
    protected readonly storage: RecordsStorage,
    protected readonly tracks: Map<string, TrackInfo>,
    protected readonly options: ServiceOptions,
  ) {}

  /** The player, made with a suggested name if new. */
  player(keyHash: string): PlayerAnswer {
    const { name, chosenName } = this.ensurePlayer(keyHash);
    return { name, chosenName };
  }

  rename(keyHash: string, body: unknown): PlayerAnswer {
    const raw =
      typeof body === 'object' && body !== null ? (body as { name?: unknown }).name : undefined;
    const name = cleanName(raw);
    if (name === undefined) throw new HttpError(400, 'That name cannot be used');
    const player = { ...this.ensurePlayer(keyHash), name, chosenName: true };
    this.storage.savePlayer(player);
    return { name, chosenName: true };
  }

  /** Keeps a finished run if it is the player's fastest on the track. */
  run(
    track: string,
    keyHash: string,
    timeSeconds: number,
    line: Uint8Array<ArrayBuffer>,
  ): RunAnswer {
    const info = this.track(track);
    if (!checkRunTime(timeSeconds, info)) throw new HttpError(400, 'That time is not believable');
    if (line.byteLength > LIMITS.maxLineBytes) throw new HttpError(413, 'That line is too long');
    this.unpackOnMap(line, info);
    this.ensurePlayer(keyHash);
    const kept = this.storage.best(track, keyHash);
    if (kept && kept.timeSeconds <= timeSeconds) return { best: false };
    this.storage.saveBest({ track, keyHash, timeSeconds, achievedAt: this.options.now() }, line);
    return { best: true };
  }

  board(track: string, keyHash: string): BoardAnswer {
    this.track(track);
    const entry = (row: BoardRow, place: number): BoardEntry => ({
      place,
      name: row.name,
      timeSeconds: row.timeSeconds,
      you: row.keyHash === keyHash,
    });
    const top = this.storage.board(track, LIMITS.boardSize).map((row, i) => entry(row, i + 1));
    let you = top.find((e) => e.you) ?? null;
    if (!you) {
      const best = this.storage.best(track, keyHash);
      if (best) {
        const name = this.storage.player(keyHash)?.name ?? '';
        you = entry({ ...best, name }, this.storage.countAhead(best) + 1);
      }
    }
    return { top, you };
  }

  /** A packed best line: the record holder's, or the player's own. */
  line(track: string, whose: LineOwner, keyHash: string): Uint8Array<ArrayBuffer> | undefined {
    this.track(track);
    const owner = whose === 'mine' ? keyHash : this.storage.board(track, 1)[0]?.keyHash;
    return owner === undefined ? undefined : this.storage.line(track, owner);
  }

  clear(track: string): void {
    this.track(track);
    if (!this.options.allowClear) throw new HttpError(403, 'Records cannot be cleared here');
    this.storage.clearTrack(track);
  }

  protected track(track: string): TrackInfo {
    const info = this.tracks.get(track);
    if (!info) throw new HttpError(404, 'No such track');
    return info;
  }

  protected unpackOnMap(packed: Uint8Array, info: TrackInfo): MarkSegment[] {
    let segments: MarkSegment[];
    try {
      segments = unpackSegments(packed);
    } catch {
      throw new HttpError(400, 'Those marks could not be read');
    }
    if (!checkSegmentsOnMap(segments, info))
      throw new HttpError(400, 'Those marks are off the map');
    return segments;
  }

  private ensurePlayer(keyHash: string): PlayerRow {
    const known = this.storage.player(keyHash);
    if (known) return known;
    const player = { keyHash, name: suggestName(this.options.random), chosenName: false };
    this.storage.savePlayer(player);
    return player;
  }
}
