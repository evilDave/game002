import { DEV_MENU_ACCESS } from './devAccess';
import { TUNABLES } from './tunables';

/**
 * Saved dev-menu changes, written into the config objects as this module loads. main.ts imports
 * it before anything else, so every part of the game sees the changed values. A build without the
 * dev menu ignores them, so a value changed there before cannot carry on.
 */
const STORAGE_KEY = 'game002.dev';

interface DevSettings {
  /** True when the Dev button is shown. */
  visible: boolean;
  /** Changed tunable values, by tunable id. */
  values: Record<string, number>;
}

export function loadDevSettings(): DevSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<DevSettings>;
    return { visible: saved.visible ?? false, values: saved.values ?? {} };
  } catch {
    return { visible: false, values: {} };
  }
}

export function saveDevSettings(settings: DevSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function forgetDevSettings(): void {
  localStorage.removeItem(STORAGE_KEY);
}

if (DEV_MENU_ACCESS === 'open') {
  const settings = loadDevSettings();
  for (const tunable of TUNABLES) {
    const value = settings.values[tunable.id];
    if (typeof value === 'number') tunable.target[tunable.key] = value;
  }
}
