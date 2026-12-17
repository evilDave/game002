import { packSegments } from '../../shared/segmentCodec';
import type { MarkSegment } from '../rules/marks';

/** Bytes a packed piece of mark takes (see shared/segmentCodec.ts), for judging when to send. */
const BYTES_PER_PIECE = 5;

export interface OutboxSettings {
  /** Send once the unsent marks would pack to about this many bytes. */
  sendBytes: number;
  /** Most failed sends kept to send again; the oldest are dropped beyond this. */
  maxHeldSends: number;
}

/**
 * Collects the marks the player lays and sends them to the server when a run ends, or sooner in
 * a long run once they reach the size limit. Sends go one at a time; a failed send is kept and
 * sent again, before newer marks, the next time.
 */
export class MarksOutbox {
  private pending: MarkSegment[] = [];
  /** Packed sends waiting to go (failed before, or queued behind another send). */
  private held: Uint8Array<ArrayBuffer>[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    /** Sends packed marks; true if the server took them. */
    private readonly send: (packed: Uint8Array<ArrayBuffer>) => Promise<boolean>,
    private readonly settings: OutboxSettings,
  ) {}

  add(segments: readonly MarkSegment[]): void {
    if (segments.length === 0) return;
    this.pending.push(...segments);
    if (this.pending.length * BYTES_PER_PIECE >= this.settings.sendBytes) void this.flush();
  }

  /** Sends everything not yet sent; resolves when the sends have been tried. */
  endRun(): Promise<void> {
    return this.flush();
  }

  /** Resolves when the sends already started have been tried. */
  settled(): Promise<void> {
    return this.queue;
  }

  /** The marks not yet sent, packed, for one last send as the page closes; null if none. */
  takeUnsent(): Uint8Array<ArrayBuffer> | null {
    if (this.pending.length === 0) return null;
    const packed = packSegments(this.pending);
    this.pending = [];
    return packed;
  }

  private flush(): Promise<void> {
    if (this.pending.length > 0) {
      this.held.push(packSegments(this.pending));
      this.pending = [];
      while (this.held.length > this.settings.maxHeldSends) this.held.shift();
    }
    this.queue = this.queue.then(() => this.sendHeld());
    return this.queue;
  }

  private async sendHeld(): Promise<void> {
    while (this.held.length > 0) {
      const sent = await this.send(this.held[0]).catch(() => false);
      if (!sent) return;
      this.held.shift();
    }
  }
}
