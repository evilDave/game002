import type { BoardAnswer, BoardEntry, PlayerAnswer, RecentRun } from '../../shared/protocol';
import { SERVER_CONFIG } from '../config/server';
import { onLocalClock } from '../hud/recentRuns';
import type { MarkSegment } from '../rules/marks';
import { BROWSER_PAGE, Heartbeat } from './heartbeat';
import { MarksOutbox } from './marksOutbox';
import type { BestRun } from './records';
import type { ServerClient, TileUpdate } from './serverClient';

/** What the server has for a track, as last fetched. */
export interface SharedView {
  /** The picture was cleared since the last fetch: wipe it before laying on `tiles`. */
  wipe: boolean;
  /** Tiles of the shared picture changed since the last fetch. */
  tiles: TileUpdate['tiles'];
  board: BoardAnswer;
  /** The record run's line, when someone other than the player holds the record. */
  recordLine: MarkSegment[] | null;
}

/** The record's splits, when someone other than the player holds it and it has them. */
export function recordSplits(board: BoardAnswer): number[] | null {
  const record = board.top[0];
  return record && !record.you ? record.splits : null;
}

/** One track's records on the server: the player, the board, both lines and the shared picture. */
export class SharedRecords {
  readonly outbox: MarksOutbox;
  player: PlayerAnswer | null = null;
  board: BoardAnswer = { top: [], you: null };
  private version = 0;
  /** The record the record line was fetched for, so it is fetched again only when it changes. */
  private recordShown: BoardEntry | null = null;
  private recordLine: MarkSegment[] | null = null;

  constructor(
    readonly client: ServerClient,
    readonly track: string,
  ) {
    this.outbox = new MarksOutbox((packed) => client.sendMarks(track, packed), {
      sendBytes: SERVER_CONFIG.marksSendBytes,
      maxHeldSends: SERVER_CONFIG.maxHeldSends,
    });
  }

  /**
   * Everything for the start: the player, the whole picture, the board, both lines and the
   * player's recent runs.
   */
  async load(): Promise<SharedView & { best: BestRun | null; recent: RecentRun[] }> {
    this.player = await this.client.player();
    const view = await this.fetchView();
    const mine = this.board.you ? await this.client.line(this.track, 'mine') : null;
    const you = this.board.you;
    const best =
      you && mine ? { timeSeconds: you.timeSeconds, segments: mine, splits: you.splits } : null;
    // The recent runs are only shown: without them the rest still plays.
    const recent = await this.client
      .recentRuns(this.track)
      .then((answer) => onLocalClock(answer, Date.now()))
      .catch(() => []);
    return { ...view, best, recent };
  }

  /** Sends the run's marks, then fetches what changed: tiles, the board and the record line. */
  async refresh(): Promise<SharedView> {
    await this.outbox.endRun();
    return this.fetchView();
  }

  /** Sends a finished run; the server keeps it if it is the player's fastest. */
  async submitRun(timeSeconds: number, line: MarkSegment[], splits: number[]): Promise<void> {
    await this.client.submitRun(this.track, timeSeconds, line, splits);
  }

  /** Fetches the board and the record line again (after a finish). */
  async refreshBoard(): Promise<Pick<SharedView, 'board' | 'recordLine'>> {
    this.board = await this.client.board(this.track);
    return { board: this.board, recordLine: await this.recordLineFor(this.board) };
  }

  private heartbeat: Heartbeat | undefined;

  /** Starts telling the server, every so often while the page is visible, that the player is here. */
  startHeartbeat(): void {
    this.heartbeat ??= new Heartbeat(
      () => this.client.here(this.track),
      SERVER_CONFIG.heartbeatSeconds * 1000,
      BROWSER_PAGE,
    );
    this.heartbeat.start();
  }

  /** Stops the heartbeat, when the player moves to another stage. */
  stopHeartbeat(): void {
    this.heartbeat?.stop();
  }

  /** Sends what is unsent as the page closes. */
  pageClosing(): void {
    const packed = this.outbox.takeUnsent();
    if (packed) this.client.sendMarksAsPageCloses(this.track, packed);
  }

  /** Clears the track's records (the local development server only). */
  async clear(): Promise<void> {
    await this.client.clear(this.track);
    // Marks laid before the clear are dropped with the rest.
    this.outbox.takeUnsent();
    this.version = 0;
    this.recordShown = null;
    this.recordLine = null;
  }

  /** Runs the track crew now (the local development server only), then fetches what changed. */
  async runCrew(): Promise<SharedView> {
    await this.client.runCrew();
    return this.fetchView();
  }

  private async fetchView(): Promise<SharedView> {
    const update = await this.client.tilesSince(this.track, this.version);
    this.version = update.version;
    const { board, recordLine } = await this.refreshBoard();
    return { wipe: update.wipe, tiles: update.tiles, board, recordLine };
  }

  private async recordLineFor(board: BoardAnswer): Promise<MarkSegment[] | null> {
    const record = board.top[0];
    if (!record || record.you) {
      this.recordShown = record ?? null;
      this.recordLine = null;
      return null;
    }
    const same =
      this.recordShown &&
      this.recordShown.timeSeconds === record.timeSeconds &&
      this.recordShown.name === record.name &&
      !this.recordShown.you;
    if (!same) {
      this.recordLine = await this.client.line(this.track, 'record');
      this.recordShown = record;
    }
    return this.recordLine;
  }
}
