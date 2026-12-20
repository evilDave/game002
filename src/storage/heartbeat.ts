/** Whether the page is visible, and news of when that changes. */
export interface Page {
  visible(): boolean;
  onVisibilityChange(listener: () => void): void;
}

/** The browser's page. */
export const BROWSER_PAGE: Page = {
  visible: () => document.visibilityState === 'visible',
  onVisibilityChange: (listener) => document.addEventListener('visibilitychange', listener),
};

/**
 * Tells the server the player is still playing: once on starting, then at a steady interval
 * while the page is visible, and at once whenever it becomes visible again.
 */
export class Heartbeat {
  private timer: ReturnType<typeof setInterval> | undefined;
  private started = false;

  constructor(
    private readonly beat: () => void,
    private readonly intervalMs: number,
    private readonly page: Page,
  ) {
    page.onVisibilityChange(() => {
      if (this.started) this.restart();
    });
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.restart();
  }

  /** Stops beating, as when the player moves to another stage. */
  stop(): void {
    this.started = false;
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private restart(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    if (!this.page.visible()) return;
    this.beat();
    this.timer = setInterval(() => {
      if (this.page.visible()) this.beat();
    }, this.intervalMs);
  }
}
