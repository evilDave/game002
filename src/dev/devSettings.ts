import { TUNABLES } from './tunables';

/**
 * Saved dev-menu changes. main.ts writes them into the config objects before it builds the stage,
 * and only once the browser is known to be signed in as admin (`applySavedDevSettings`); without a
 * dev menu never, so a value changed before cannot carry on.
 */
const STORAGE_KEY = 'game002.dev';

interface DevSettings {
  /** True when the handling readout is shown. */
  readout: boolean;
  /** True when the frame-rate readout is shown. */
  frameRate: boolean;
  /** Changed tunable values, by tunable id. */
  values: Record<string, number>;
  /** A track only for testing to play, by id, in place of the foyer's choice (see `devTrack`). */
  trackId?: string;
}

export function loadDevSettings(): DevSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<DevSettings>;
    return {
      readout: saved.readout ?? false,
      frameRate: saved.frameRate ?? false,
      values: saved.values ?? {},
      trackId: saved.trackId,
    };
  } catch {
    return { readout: false, frameRate: false, values: {} };
  }
}

export function saveDevSettings(settings: DevSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function forgetDevSettings(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/** Whether any dev settings are kept in this browser. */
export function hasSavedDevSettings(): boolean {
  const settings = loadDevSettings();
  return Object.keys(settings.values).length > 0 || settings.trackId !== undefined;
}

/** Writes the kept dev-menu changes into the config objects. */
export function applySavedDevSettings(): void {
  const settings = loadDevSettings();
  for (const tunable of TUNABLES) {
    const value = settings.values[tunable.id];
    if (typeof value === 'number') tunable.target[tunable.key] = value;
  }
}
