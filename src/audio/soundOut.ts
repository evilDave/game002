import { AUDIO_CONFIG } from '../config/audio';

/** Where the player's choice to mute is kept between visits. */
const MUTED_KEY = 'game002.muted';

/**
 * Where every sound goes: one overall volume, and the mute. The mute can be changed before sound
 * has started (browsers start it only after a click, tap or key), and is remembered between visits.
 */
export class SoundOut {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private mutedNow = localStorage.getItem(MUTED_KEY) === '1';
  /** Called whenever the mute changes, for the button. */
  onMutedChange: (muted: boolean) => void = () => {};

  constructor() {
    // A hidden page draws no frames, so its sounds would hang on their last note: pause them.
    document.addEventListener('visibilitychange', () => {
      if (!this.context) return;
      if (document.hidden) void this.context.suspend();
      else void this.context.resume();
    });
  }

  get muted(): boolean {
    return this.mutedNow;
  }

  set muted(muted: boolean) {
    this.mutedNow = muted;
    if (muted) localStorage.setItem(MUTED_KEY, '1');
    else localStorage.removeItem(MUTED_KEY);
    this.onMutedChange(muted);
  }

  /** Starts sound; call from a click, tap or key press, which is when browsers allow it. */
  start(): { context: AudioContext; destination: AudioNode } {
    if (!this.context || !this.master) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.context.destination);
    }
    void this.context.resume();
    return { context: this.context, destination: this.master };
  }

  /** Keeps the overall volume up to date (it can be tuned in the dev menu); call once a frame. */
  update(): void {
    if (!this.context || !this.master) return;
    const volume = this.mutedNow ? 0 : AUDIO_CONFIG.masterVolume;
    this.master.gain.setTargetAtTime(
      volume,
      this.context.currentTime,
      AUDIO_CONFIG.muteFadeSeconds,
    );
  }
}
