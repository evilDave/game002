import { afterEach, describe, expect, it } from 'vitest';
import { AUDIO_CONFIG } from '../config/audio';
import { CAMERA_CONFIG } from '../config/camera';
import { CAR_CONFIG } from '../config/car';
import { CONTROLS_CONFIG } from '../config/controls';
import { EFFECTS_CONFIG } from '../config/effects';
import { SURFACE_CONFIG } from '../config/surfaces';
import { STANDARD_VALUES, TUNABLES, isCarTuned } from './tunables';

afterEach(() => {
  for (const tunable of TUNABLES) tunable.target[tunable.key] = STANDARD_VALUES.get(tunable.id);
});

describe('isCarTuned', () => {
  it('is false with every setting at its config value', () => {
    expect(isCarTuned()).toBe(false);
  });

  it('is true when a car setting is changed', () => {
    CAR_CONFIG.enginePowerW += 5000;
    expect(isCarTuned()).toBe(true);
  });

  it('is true when a surface setting is changed', () => {
    SURFACE_CONFIG.grass.grip += 0.05;
    expect(isCarTuned()).toBe(true);
  });

  it('is false when only camera or controls settings are changed', () => {
    CAMERA_CONFIG.viewShortSideM += 1;
    CONTROLS_CONFIG.mouseSteerPerPx += 0.0001;
    expect(isCarTuned()).toBe(false);
  });

  it('is false when only sound settings are changed', () => {
    AUDIO_CONFIG.engine.volume += 0.1;
    AUDIO_CONFIG.engine.gearTopSpeedsMps[0] += 1;
    expect(isCarTuned()).toBe(false);
  });

  it('is false when only the dust, smoke and stones are changed', () => {
    EFFECTS_CONFIG.phoneRateShare = 0.2;
    EFFECTS_CONFIG.kinds.dust.slipRatePerS += 5;
    EFFECTS_CONFIG.kinds.smoke.colour[0] -= 10;
    expect(isCarTuned()).toBe(false);
  });
});
