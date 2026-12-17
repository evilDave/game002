/** Generated sounds. */
export const AUDIO_CONFIG = {
  /** Overall loudness, 0 to 1. */
  masterVolume: 0.5,
  /** Pitch of the 3, 2, 1 beeps, hertz. */
  countBeepHz: 660,
  /** Length of the 3, 2, 1 beeps, seconds. */
  countBeepSeconds: 0.16,
  /** Pitch of the start beep, hertz. */
  goBeepHz: 1320,
  /** Length of the start beep, seconds. */
  goBeepSeconds: 0.55,
  /** Loudness of the beeps, 0 to 1. */
  beepVolume: 0.22,
  /** Waveform of the beeps. */
  beepWaveform: 'square' as OscillatorType,
  /** Low-pass filter on the beeps, taking the edge off the square wave, hertz. */
  beepFilterHz: 3000,
};
