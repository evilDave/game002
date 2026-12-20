import { DEV_MENU_ACCESS } from './devAccess';
import { TUNABLES } from './tunables';

/**
 * Saved dev-menu changes, written into the config objects as this module loads where the dev menu
 * is open to all. main.ts imports it before anything else, so every part of the game sees the
 * changed values. Behind the admin password they are written in only once the browser's admin
 * session is confirmed (`applySavedDevSettings`), and without a dev menu never, so a value changed
 * before cannot carry on.
 */
const STORAGE_KEY = 'game002.dev';

interface DevSettings {
  /** True when the Dev button is shown. */
  visible: boolean;
  /** True when the handling readout is shown. */
  readout: boolean;
  /** True when the frame-rate readout is shown. */
  frameRate: boolean;
  /** Changed tunable values, by tunable id. */
  values: Record<string, number>;
  /** The track to play, by id, when not the first (see `devTrack`). */
  trackId?: string;
}

export function loadDevSettings(): DevSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<DevSettings>;
    return {
      visible: saved.visible ?? false,
      readout: saved.readout ?? false,
      frameRate: saved.frameRate ?? false,
      values: saved.values ?? {},
      trackId: saved.trackId,
    };
  } catch {
    return { visible: false, readout: false, frameRate: false, values: {} };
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
  return (
    settings.visible || Object.keys(settings.values).length > 0 || settings.trackId !== undefined
  );
}

/** Writes the kept dev-menu changes into the config objects. */
export function applySavedDevSettings(): void {
  const settings = loadDevSettings();
  for (const tunable of TUNABLES) {
    const value = settings.values[tunable.id];
    if (typeof value === 'number') tunable.target[tunable.key] = value;
  }
}

if (DEV_MENU_ACCESS === 'open') applySavedDevSettings();
