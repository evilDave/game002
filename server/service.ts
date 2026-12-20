import { gunzip, gzip } from '../shared/gzip';
import { MarkTiles } from '../shared/markRaster';
import { cleanName, suggestName } from '../shared/names';
import {
  LIMITS,
  RUN_ENDINGS,
  type BoardAnswer,
  type BoardEntry,
  type LineOwner,
  type MarksAnswer,
  type PlayerAnswer,
  type RecentRunsAnswer,
  type RunAnswer,
  type RunLogRequest,
} from '../shared/protocol';
import { unpackSegments } from '../shared/segmentCodec';
import { packTileBundle } from '../shared/tileBundle';
import { TRACK_CREW_CONFIG } from '../src/config/crew';
import { SURFACE_CONFIG } from '../src/config/surfaces';
import { checkSplits } from '../src/rules/splits';
import { nextCrewVisit } from '../src/rules/crew';
import type { MarkSegment } from '../src/rules/marks';
import type { BoardRow, PlayerRow, RecordsStorage } from './storage';
import { checkRunTime, checkSegmentsOnMap, type TrackInfo } from './tracks';
import type { Visitor } from './visitor';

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
  /** Mark sends waiting their turn (see `addMarks`). */
  private marksQueue: Promise<unknown> = Promise.resolve();

  constructor(
    protected readonly storage: RecordsStorage,
    protected readonly tracks: Map<string, TrackInfo>,
    protected readonly options: ServiceOptions,
  ) {}

  /**
   * The player a key's hash plays as: the main player it was joined to, or itself. Every request
   * from a player goes by this, so a joined key's runs, bests and name are the main player's.
   */
  mainKey(keyHash: string): string {
    return this.storage.mainKey(keyHash);
  }

  /** The player, made with a suggested name if new. */
  player(keyHash: string): PlayerAnswer {
    const { name, chosenName } = this.ensurePlayer(keyHash);
    return { name, chosenName };
  }

  /**
   * Notes a request from a player, making them if new: when and where from, and with `visit`,
   * one more load of the game.
   */
  see(keyHash: string, visitor: Visitor, { visit }: { visit: boolean }): void {
    this.ensurePlayer(keyHash);
    this.storage.seePlayer(keyHash, { at: this.options.now(), ...visitor, visit });
  }

  /**
   * Whether the player is banned, and so refused. A refused request is still noted, as `see`
   * does, and counted, so the admin sees a banned player's continued tries.
   */
  refuses(keyHash: string, visitor: Visitor, { visit }: { visit: boolean }): boolean {
    if (!this.storage.standing(keyHash).banned) return false;
    const at = this.options.now();
    this.storage.seePlayer(keyHash, { at, ...visitor, visit });
    this.storage.noteRefused(keyHash, at);
    return true;
  }

  /** The heartbeat: the player is still playing, on this track. */
  here(track: string, keyHash: string, visitor: Visitor): void {
    this.track(track);
    this.ensurePlayer(keyHash);
    this.storage.seePlayer(keyHash, { at: this.options.now(), ...visitor, visit: false, track });
  }

  /** Keeps a run's log, timed by the server's clock: it ended now, and started its time before. */
  logRun(track: string, keyHash: string, body: unknown): void {
    const info = this.track(track);
    const log = checkRunLog(body, info);
    if (!log) throw new HttpError(400, 'That run log cannot be read');
    this.ensurePlayer(keyHash);
    const endedAt = this.options.now();
    this.storage.addRun({
      keyHash,
      track,
      startedAt: endedAt - Math.round(log.elapsedSeconds * 1000),
      endedAt,
      ending: log.ending,
      timeSeconds: log.ending === 'finished' ? log.elapsedSeconds : null,
      gatesCleared: log.gatesCleared,
      gatesTotal: info.gates,
      tuned: log.tuned,
    });
  }

  /**
   * The player's own latest runs on the track, never anyone else's. A run is starred as a new
   * best when it was an untuned finish faster than every earlier one in the log, and than the
   * best kept before it ended (a best may be older than the log).
   */
  recentRuns(track: string, keyHash: string): RecentRunsAnswer {
    this.track(track);
    const kept = this.storage.best(track, keyHash);
    const runs = this.storage.playerRuns(track, keyHash, LIMITS.recentRuns).map((run) => {
      const time = run.timeSeconds;
      const beatsLog = run.fastestBefore === null || (time !== null && time < run.fastestBefore);
      const beatsKept =
        !kept || kept.achievedAt > run.endedAt || (time !== null && time < kept.timeSeconds);
      return {
        endedAt: run.endedAt,
        ending: run.ending,
        timeSeconds: time,
        gatesCleared: run.gatesCleared,
        gatesTotal: run.gatesTotal,
        tuned: run.tuned,
        newBest: run.ending === 'finished' && time !== null && !run.tuned && beatsLog && beatsKept,
      };
    });
    return { now: this.options.now(), runs };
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

  /** Keeps a finished run, with its splits if sent, if it is the player's fastest on the track. */
  run(
    track: string,
    keyHash: string,
    timeSeconds: number,
    line: Uint8Array<ArrayBuffer>,
    splits: number[] | null = null,
  ): RunAnswer {
    const info = this.track(track);
    if (!checkRunTime(timeSeconds, info)) throw new HttpError(400, 'That time is not believable');
    if (splits && !checkSplits(splits, info.gates, timeSeconds))
      throw new HttpError(400, 'Those splits are not believable');
    if (line.byteLength > LIMITS.maxLineBytes) throw new HttpError(413, 'That line is too long');
    this.unpackOnMap(line, info);
    this.ensurePlayer(keyHash);
    const kept = this.storage.best(track, keyHash);
    if (kept && kept.timeSeconds <= timeSeconds) return { best: false };
    this.storage.saveBest(
      { track, keyHash, timeSeconds, achievedAt: this.options.now(), splits },
      line,
    );
    return { best: true };
  }

  board(track: string, keyHash: string): BoardAnswer {
    this.track(track);
    const entry = (row: BoardRow, place: number): BoardEntry => ({
      place,
      name: row.name,
      timeSeconds: row.timeSeconds,
      you: row.keyHash === keyHash,
      splits: row.splits,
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

  /**
   * Adds marks to the track's shared picture: loads the tiles they may touch, draws them with the
   * game's own drawing code, and keeps the changed tiles under one new version of the track.
   */
  addMarks(track: string, packed: Uint8Array<ArrayBuffer>): Promise<MarksAnswer> {
    // One at a time: unzipping and zipping tiles lets other requests start meanwhile, and two
    // sends drawing on the same tile at once would lose one of them.
    const result = this.marksQueue.then(() => this.addMarksNow(track, packed));
    this.marksQueue = result.catch(() => undefined);
    return result;
  }

  private async addMarksNow(track: string, packed: Uint8Array<ArrayBuffer>): Promise<MarksAnswer> {
    const info = this.track(track);
    if (packed.byteLength > LIMITS.maxMarksBytes)
      throw new HttpError(413, 'Too many marks at once');
    const segments = this.unpackOnMap(packed, info);
    const tiles = this.markTiles(info);
    const loaded = new Set<number>();
    for (const segment of segments) {
      for (const index of tiles.tilesNear(segment)) {
        if (loaded.has(index)) continue;
        loaded.add(index);
        await this.loadTile(track, tiles, index);
      }
    }
    const changed = new Set<number>();
    for (const segment of segments) {
      const colour = SURFACE_CONFIG[segment.surface].markColour;
      for (const area of tiles.draw(segment, colour, segment.alpha)) changed.add(area.index);
    }
    return { version: await this.saveTiles(track, tiles, changed) };
  }

  /**
   * The track crew's visit: fades the marks on tarmac and gravel of every track that is due (never
   * visited, or a visit time passed since its last visit), or of every track when forced. It waits
   * its turn with the mark sends, so the two never draw on the same tile at once.
   */
  maintain({ force }: { force: boolean }): Promise<void> {
    const result = this.marksQueue.then(() => this.maintainNow(force));
    this.marksQueue = result.catch(() => undefined);
    return result;
  }

  /** Runs the crew now, from the dev menu: only where clearing is allowed (local development). */
  runCrewNow(): Promise<void> {
    if (!this.options.allowClear) throw new HttpError(403, 'The crew keeps its own hours here');
    return this.maintain({ force: true });
  }

  /** When the crew should next come: now if a track has never been visited. */
  nextVisitAt(): number {
    const now = this.options.now();
    let soonest = Infinity;
    for (const track of this.tracks.keys()) {
      const last = this.storage.crewVisit(track);
      soonest = Math.min(soonest, last === undefined ? now : this.nextVisitAfter(last));
    }
    return Math.max(now, soonest === Infinity ? this.nextVisitAfter(now) : soonest);
  }

  private async maintainNow(force: boolean): Promise<void> {
    const now = this.options.now();
    for (const [track, info] of this.tracks) {
      const last = this.storage.crewVisit(track);
      if (!force && last !== undefined && this.nextVisitAfter(last) > now) continue;
      if (info.surfaces) {
        const tiles = this.markTiles(info);
        for (const { index } of this.storage.tilesSince(track, 0)) {
          await this.loadTile(track, tiles, index);
        }
        await this.saveTiles(track, tiles, new Set(tiles.maintain(1)));
      }
      this.storage.saveCrewVisit(track, now);
    }
  }

  private nextVisitAfter(time: number): number {
    return nextCrewVisit(time, {
      hour: TRACK_CREW_CONFIG.visitHour,
      timeZone: TRACK_CREW_CONFIG.visitTimeZone,
    });
  }

  /** A track's tiles to draw on, looked after by the crew where its surfaces are known. */
  private markTiles(info: TrackInfo): MarkTiles {
    return new MarkTiles(
      info.tiles,
      info.surfaces && { surfaces: info.surfaces, settings: TRACK_CREW_CONFIG },
    );
  }

  private async loadTile(track: string, tiles: MarkTiles, index: number): Promise<void> {
    const kept = this.storage.tile(track, index);
    if (kept) tiles.setPixels(index, new Uint8ClampedArray((await gunzip(kept.pixels)).buffer));
  }

  /** Keeps the changed tiles under one new version of the track, and gives the track's version. */
  private async saveTiles(track: string, tiles: MarkTiles, changed: Set<number>): Promise<number> {
    let version = this.storage.trackVersion(track);
    if (changed.size === 0) return version;
    version += 1;
    for (const index of changed) {
      const pixels = new Uint8Array(tiles.pixels(index)!.buffer);
      this.storage.saveTile(track, { index, version, pixels: await gzip(pixels) });
    }
    this.storage.saveTrackVersion(track, version);
    return version;
  }

  /** The track's tiles changed after a version, gzipped, in one bundle with the latest version. */
  async tilesSince(track: string, since: number): Promise<Uint8Array<ArrayBuffer>> {
    this.track(track);
    const tiles = this.storage.tilesSince(track, since);
    return packTileBundle(
      this.storage.trackVersion(track),
      tiles.map((tile) => ({ index: tile.index, data: tile.pixels })),
    );
  }

  /**
   * Whether a game holding the picture as of `since` must wipe it before laying on the tiles
   * changed since: true when the admin cleared the picture after that version.
   */
  mustWipe(track: string, since: number): boolean {
    this.track(track);
    return since > 0 && since < this.storage.clearedVersion(track);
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

/** The run log, if it is one that could have happened on this track. */
function checkRunLog(body: unknown, track: TrackInfo): RunLogRequest | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const { ending, elapsedSeconds, gatesCleared, tuned } = body as Record<string, unknown>;
  const ok =
    RUN_ENDINGS.includes(ending as RunLogRequest['ending']) &&
    typeof elapsedSeconds === 'number' &&
    Number.isFinite(elapsedSeconds) &&
    elapsedSeconds >= 0 &&
    elapsedSeconds <= LIMITS.maxRunSeconds &&
    Number.isInteger(gatesCleared) &&
    (gatesCleared as number) >= 0 &&
    (gatesCleared as number) <= track.gates &&
    typeof tuned === 'boolean';
  return ok ? (body as RunLogRequest) : undefined;
}
