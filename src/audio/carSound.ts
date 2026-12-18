import { AUDIO_CONFIG } from '../config/audio';
import { createRandom } from '../random';
import type { SoundMix } from '../rules/carSound';
import { crunchSamples, jitterSamples, whiteNoiseSamples } from './noiseLoops';

/** Fixed seed for the baked noise, so the gravel sounds the same every visit. */
const NOISE_SEED = 3;

/**
 * Plays the car: the engine, the tyre squeal on tarmac, the gravel crunch and the grass swish.
 * Every sound runs all the time; `play` moves their volumes and pitches to a new mix.
 */
export class CarSound {
  /** The engine's layers, each a note at a multiple of the firing pitch with its own loudness. */
  private readonly engineLayers: { note: OscillatorNode; gain: GainNode; layer: EngineLayer }[];
  private readonly engineFilter: BiquadFilterNode;
  private readonly engineGain: GainNode;
  /** The squeal's two notes: the main one, and a second above it at an uneven ratio. */
  private readonly squealTones: {
    note: OscillatorNode;
    gain: GainNode;
    jitter: GainNode;
    ratio: () => number;
    share: () => number;
  }[];
  private readonly squealJitter: AudioBufferSourceNode;
  private readonly squealBand: BiquadFilterNode;
  private readonly squealNoiseGain: GainNode;
  private readonly squealRasp: GainNode;
  private readonly squealRaspDepth: GainNode;
  private readonly squealRaspSpeed: OscillatorNode;
  private readonly squealGain: GainNode;
  private readonly gravel: AudioBufferSourceNode;
  private readonly gravelBand: BiquadFilterNode;
  private readonly gravelGain: GainNode;
  private readonly grassFilter: BiquadFilterNode;
  private readonly grassGain: GainNode;

  constructor(
    private readonly audio: AudioContext,
    destination: AudioNode,
  ) {
    const c = AUDIO_CONFIG;
    const silent = () => {
      const gain = audio.createGain();
      gain.gain.value = 0;
      gain.connect(destination);
      return gain;
    };

    // Engine: a buzzy sawtooth note, a pure note at the same pitch and a soft one an octave below
    // for body, and a second sawtooth a hair out of tune, through a low-pass filter whose
    // cut-off opens with the revs and the throttle.
    this.engineGain = silent();
    this.engineFilter = audio.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.connect(this.engineGain);
    this.engineLayers = ENGINE_LAYERS.map((layer) => {
      const note = audio.createOscillator();
      note.type = layer.wave;
      const gain = audio.createGain();
      note.connect(gain).connect(this.engineFilter);
      note.start();
      return { note, gain, layer };
    });

    // Squeal: two bright notes, the main one and a second above it at an uneven ratio, whose
    // pitch is shaken unevenly (a smooth, steady wobble howls), over a band of noise at the same
    // pitch, its loudness fluttering for a rasp.
    const random = createRandom(NOISE_SEED);
    const loopLength = Math.round(audio.sampleRate * c.noiseLoopSeconds);
    const noise = loop(audio, whiteNoiseSamples(loopLength, random));
    this.squealGain = silent();
    this.squealRasp = audio.createGain();
    this.squealRasp.connect(this.squealGain);
    this.squealRaspSpeed = audio.createOscillator();
    this.squealRaspSpeed.type = 'square';
    this.squealRaspDepth = audio.createGain();
    this.squealRaspSpeed.connect(this.squealRaspDepth).connect(this.squealRasp.gain);
    this.squealJitter = loop(
      audio,
      jitterSamples(audio.sampleRate, c.noiseLoopSeconds, c.squeal.jitterPointsPerSecond, random),
    );
    const tone = (ratio: () => number, share: () => number) => {
      const note = audio.createOscillator();
      note.type = 'sawtooth';
      const gain = audio.createGain();
      note.connect(gain).connect(this.squealRasp);
      const jitter = audio.createGain();
      this.squealJitter.connect(jitter).connect(note.frequency);
      note.start();
      return { note, gain, jitter, ratio, share };
    };
    this.squealTones = [
      tone(
        () => 1,
        () => AUDIO_CONFIG.squeal.toneShare,
      ),
      tone(
        () => AUDIO_CONFIG.squeal.secondToneRatio,
        () => AUDIO_CONFIG.squeal.secondToneShare,
      ),
    ];
    this.squealBand = audio.createBiquadFilter();
    this.squealBand.type = 'bandpass';
    this.squealNoiseGain = audio.createGain();
    const squealNoise = loop(audio, whiteNoiseSamples(loopLength, random));
    squealNoise.connect(this.squealBand).connect(this.squealNoiseGain).connect(this.squealRasp);
    this.squealJitter.start();
    this.squealRaspSpeed.start();
    squealNoise.start();

    // Gravel: baked clicks of stones through a wide band, played faster with speed.
    this.gravelGain = silent();
    this.gravelBand = audio.createBiquadFilter();
    this.gravelBand.type = 'bandpass';
    this.gravel = loop(
      audio,
      crunchSamples(audio.sampleRate, c.noiseLoopSeconds, c.gravel, random),
    );
    this.gravel.connect(this.gravelBand).connect(this.gravelGain);
    this.gravel.start();

    // Grass: soft noise through a low-pass filter that opens with speed.
    this.grassGain = silent();
    this.grassFilter = audio.createBiquadFilter();
    this.grassFilter.type = 'lowpass';
    noise.connect(this.grassFilter).connect(this.grassGain);
    noise.start();
  }

  /** Fades every sound out, as in the foyer, where the car is put away; call once a frame. */
  silence(): void {
    const now = this.audio.currentTime;
    for (const gain of [this.engineGain, this.squealGain, this.gravelGain, this.grassGain]) {
      gain.gain.setTargetAtTime(0, now, AUDIO_CONFIG.followSeconds);
    }
  }

  /** Moves every sound towards `mix`; call once a frame. */
  play(mix: SoundMix): void {
    const c = AUDIO_CONFIG;
    const now = this.audio.currentTime;
    const follow = (param: AudioParam, value: number) => {
      // A value that is not a number would throw, or silence a filter for good: keep the last.
      if (Number.isFinite(value)) param.setTargetAtTime(value, now, c.followSeconds);
    };

    for (const { note, gain, layer } of this.engineLayers) {
      follow(note.frequency, mix.engine.hz * layer.pitch());
      gain.gain.value = layer.share();
    }
    follow(this.engineFilter.frequency, mix.engine.filterHz);
    this.engineFilter.Q.value = c.engine.filterQ;
    follow(this.engineGain.gain, mix.engine.volume);

    for (const { note, gain, jitter, ratio, share } of this.squealTones) {
      follow(note.frequency, mix.squeal.hz * ratio());
      follow(jitter.gain, mix.squeal.hz * ratio() * c.squeal.jitterShare);
      gain.gain.value = share();
    }
    follow(this.squealBand.frequency, mix.squeal.hz);
    this.squealBand.Q.value = c.squeal.noiseQ;
    this.squealNoiseGain.gain.value = c.squeal.noiseShare;
    // The rasp swings the loudness between 1 - roughness and 1.
    this.squealRasp.gain.value = 1 - c.squeal.roughness / 2;
    this.squealRaspDepth.gain.value = c.squeal.roughness / 2;
    this.squealRaspSpeed.frequency.value = c.squeal.roughnessHz;
    follow(this.squealGain.gain, mix.squeal.volume);

    follow(this.gravel.playbackRate, mix.gravel.rate);
    this.gravelBand.frequency.value = c.gravel.bandHz;
    this.gravelBand.Q.value = c.gravel.bandQ;
    follow(this.gravelGain.gain, mix.gravel.volume);

    follow(this.grassFilter.frequency, mix.grass.filterHz);
    follow(this.grassGain.gain, mix.grass.volume);
  }
}

interface EngineLayer {
  wave: OscillatorType;
  /** Pitch as a multiple of the firing pitch. */
  pitch: () => number;
  /** Loudness, as a share of the main note. */
  share: () => number;
}

/** Read each frame, so the dev menu's changes are heard at once. */
const ENGINE_LAYERS: EngineLayer[] = [
  { wave: 'sawtooth', pitch: () => 1, share: () => 1 },
  {
    wave: 'sawtooth',
    pitch: () => AUDIO_CONFIG.engine.detuneRatio,
    share: () => AUDIO_CONFIG.engine.secondNoteShare,
  },
  { wave: 'sine', pitch: () => 1, share: () => AUDIO_CONFIG.engine.fundamentalShare },
  { wave: 'triangle', pitch: () => 0.5, share: () => AUDIO_CONFIG.engine.subOctaveShare },
];

/** A buffer of samples played round and round. */
function loop(audio: AudioContext, samples: Float32Array): AudioBufferSourceNode {
  const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
  buffer.getChannelData(0).set(samples);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}
