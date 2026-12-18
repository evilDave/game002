import { AUDIO_CONFIG } from '../config/audio';

/** The start-light beeps: a short beep for 3, 2 and 1, and a long, higher one for go. */
export class CountdownBeep {
  constructor(
    private readonly audio: AudioContext,
    private readonly destination: AudioNode,
  ) {}

  play(kind: 'count' | 'go'): void {
    const c = AUDIO_CONFIG;
    const now = this.audio.currentTime;
    const seconds = kind === 'go' ? c.goBeepSeconds : c.countBeepSeconds;
    const oscillator = this.audio.createOscillator();
    oscillator.type = c.beepWaveform;
    oscillator.frequency.value = kind === 'go' ? c.goBeepHz : c.countBeepHz;
    const filter = this.audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = c.beepFilterHz;
    const gain = this.audio.createGain();
    const volume = c.beepVolume;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.005);
    gain.gain.setValueAtTime(volume, now + seconds - 0.03);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    oscillator.connect(filter).connect(gain).connect(this.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.01);
  }
}
