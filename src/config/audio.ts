/** Generated sounds. */
export const AUDIO_CONFIG = {
  /** Overall loudness, 0 to 1. */
  masterVolume: 0.5,
  /** How quickly the sound fades out and in when muted or unmuted, seconds (time constant). */
  muteFadeSeconds: 0.05,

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

  /** How quickly each sound follows the car, seconds (time constant): smooths frame-to-frame steps. */
  followSeconds: 0.03,

  engine: {
    /** Engine speed at idle, revolutions per minute. */
    idleRpm: 950,
    /** Highest engine speed, revolutions per minute. */
    redlineRpm: 7200,
    /** Engine speed the throttle revs to with no gear in (the countdown), revolutions per minute. */
    freeRevRpm: 5200,
    /** Pulling away with the throttle down, the engine runs ahead of the road speed as if the clutch were slipping: this far ahead at a standstill, revolutions per minute. */
    pullAwayRpm: 5400,
    /** Road speed by which the engine has settled back to the road-speed note after pulling away, metres per second (the top of first gear is `gearTopSpeedsMps[0]`). */
    pullAwayEndMps: 14,
    /** Road speed at the red line in each of the imagined gears, first to top, metres per second. Reverse uses first. These gears exist only in the sound. */
    gearTopSpeedsMps: [14, 23, 32, 42, 56],
    /** Change up a gear above this engine speed, revolutions per minute. */
    shiftUpRpm: 6700,
    /** Change down a gear below this engine speed, revolutions per minute. */
    shiftDownRpm: 3400,
    /** How fast the engine speed rises towards where it is going, revolutions per minute per second. */
    riseRpmPerS: 14000,
    /** How fast the engine speed falls in gear (a gear change), revolutions per minute per second. */
    fallRpmPerS: 20000,
    /** How fast the engine speed falls with no gear in (lifting off in the countdown, settling after the finish), revolutions per minute per second. */
    neutralFallRpmPerS: 5000,
    /** Firing pulses per revolution: the note's pitch in hertz is the engine speed in rpm / 60 times this (2 for a four-cylinder engine; lower is a deeper note). */
    pulsesPerRev: 1.6,
    /** Loudness at the red line with the throttle down, 0 to 1. */
    volume: 0.3,
    /** Loudness at idle as a share of the loudness at the red line, 0 to 1. */
    idleVolumeShare: 0.35,
    /** Loudness with the throttle released, as a share of the loudness with it down, 0 to 1. */
    offThrottleVolumeShare: 0.5,
    /** Brightness: low-pass filter at idle, hertz. */
    filterIdleHz: 220,
    /** Brightness: low-pass filter at the red line with the throttle down, hertz. */
    filterRedlineHz: 1600,
    /** Brightness with the throttle released, as a share of the filter with it down, 0 to 1. */
    offThrottleFilterShare: 0.55,
    /** Sharpness of the low-pass filter's peak, a ring near the cut-off, unitless (Q: 0.7 has no peak). */
    filterQ: 0.7,
    /** Pitch of a second, buzzy note slightly out of tune with the main one, as a ratio of its pitch. The two beat together, which can sound like an echo. */
    detuneRatio: 1.003,
    /** Loudness of the second, out-of-tune note, as a share of the main note, 0 and up. */
    secondNoteShare: 0.25,
    /** Loudness of a pure note at the main note's pitch, which strengthens its lowest harmonic, as a share of the main note, 0 and up. */
    fundamentalShare: 0.9,
    /** Loudness of a soft note an octave below, which gives the engine body, as a share of the main note, 0 and up. */
    subOctaveShare: 1,
  },

  squeal: {
    /** Tyre sliding speed on tarmac at which the squeal starts, metres per second (averaged over the four wheels). */
    startSlipMps: 0.8,
    /** Tyre sliding speed on tarmac at which the squeal is at its loudest, metres per second. */
    fullSlipMps: 5,
    /** Loudness at its loudest, 0 to 1. */
    volume: 0.1,
    /** Pitch as the squeal starts, hertz. */
    startHz: 1150,
    /** Pitch at its loudest, hertz. */
    fullHz: 1500,
    /** Loudness of the main note, a bright sawtooth at the squeal's pitch, 0 and up. */
    toneShare: 1,
    /** Pitch of a second note above the main one, as a ratio of its pitch: an uneven ratio sounds harsh and metallic. */
    secondToneRatio: 1.47,
    /** Loudness of the second note, as a share of the main note's loudness, 0 and up. */
    secondToneShare: 0.45,
    /** How far the notes' pitch is shaken at random, as a share of it, 0 to 1. */
    jitterShare: 0.04,
    /** How often the shaking picks a new pitch, per second. */
    jitterPointsPerSecond: 28,
    /** Loudness of a band of noise at the squeal's pitch, the tyre's scrub, 0 and up. */
    noiseShare: 2,
    /** Width of the band of noise, unitless (Q: higher is narrower and more like a note). */
    noiseQ: 6,
    /** Rasp: how far the loudness flutters, 0 (steady) to 1 (fully on and off). */
    roughness: 0.3,
    /** How fast the loudness flutters, hertz. */
    roughnessHz: 47,
  },

  gravel: {
    /** Loudness of the crunch with all four wheels rolling on gravel at `fullSpeedMps`, 0 to 1. */
    rollVolume: 0.16,
    /** Road speed at which the rolling crunch is at its loudest, metres per second. */
    fullSpeedMps: 25,
    /** Extra loudness with the tyres on gravel sliding at `fullSlipMps`, 0 to 1. */
    slideVolume: 0.22,
    /** Tyre sliding speed on gravel for the loudest crunch, metres per second (averaged over the four wheels). */
    fullSlipMps: 6,
    /** How fast the crunch plays at a standstill, as a share of its own speed. */
    baseRate: 0.6,
    /** How much faster the crunch plays per metre per second of road speed, per (metre per second). */
    ratePerMps: 0.025,
    /** Stones per second in the baked crunch, at its own speed. */
    stonesPerSecond: 260,
    /** Length of one stone's click, seconds. */
    stoneSeconds: 0.004,
    /** The crunch's band: centre, hertz. */
    bandHz: 2200,
    /** Width of the crunch's band, unitless (Q). */
    bandQ: 0.8,
  },

  grass: {
    /** Loudness of the swish with all four wheels rolling on grass at `fullSpeedMps`, 0 to 1. */
    rollVolume: 0.1,
    /** Road speed at which the rolling swish is at its loudest, metres per second. */
    fullSpeedMps: 25,
    /** Extra loudness with the tyres on grass sliding at `fullSlipMps`, 0 to 1. */
    slideVolume: 0.12,
    /** Tyre sliding speed on grass for the loudest swish, metres per second (averaged over the four wheels). */
    fullSlipMps: 6,
    /** The swish's low-pass filter at a standstill, hertz. */
    filterHz: 500,
    /** How much brighter the swish gets per metre per second of road speed, hertz per (metre per second). */
    filterHzPerMps: 25,
  },

  /** As the car moves off with the throttle down, the tyres sound as if they spin briefly (a chirp on tarmac, a scrabble on gravel, a swish on grass), though the car's own tyres grip. Sound only. */
  pullAwaySpin: {
    /** How hard the tyres sound as if they slide as the car starts to move, metres per second (heard through each surface's own slide sound). */
    slipMps: 3,
    /** Road speed at which it starts: below this the car counts as standing still, so pushing against the fence stays quiet, metres per second. */
    startMps: 0.5,
    /** Road speed by which it has faded away, metres per second. */
    endMps: 8,
  },

  /** Length of each baked loop of noise, seconds. */
  noiseLoopSeconds: 2,
};

export type AudioConfig = typeof AUDIO_CONFIG;
export type EngineSoundConfig = AudioConfig['engine'];
