import type { DevGate } from './devAccess';
import {
  applySavedDevSettings,
  forgetDevSettings,
  hasSavedDevSettings,
  loadDevSettings,
  saveDevSettings,
} from './devSettings';
import { STANDARD_VALUES, TUNABLES, type Tunable } from './tunables';

/** Typed anywhere, shows or hides the Dev button. */
const SECRET = 'dev';
/** Quick taps on the title that do the same on touch screens. */
const TITLE_TAPS = 5;

export interface DevActions {
  /**
   * Forget this track's tyre marks and times: the shared ones on a local records server, or those
   * kept in the browser without one. Rejects if the server refuses (the deployed one always does).
   */
  clearRecords(): Promise<void>;
  /** The menu opened or closed. */
  onOpenChange(open: boolean): void;
  /** A tunable was changed, for anything drawn from it that has to be drawn again. */
  onTuned(tunable: Tunable): void;
}

/**
 * The hidden menu for testing and tuning. The gate says whether it may open: freely, or behind the
 * admin password on the Cloudflare copy. Until it is open, kept settings are not applied and the
 * Dev button is not shown.
 */
export function createDevMenu(title: HTMLElement, actions: DevActions, gate: DevGate): void {
  const settings = loadDevSettings();
  const button = document.createElement('button');
  button.className = 'dev-button';
  button.textContent = 'Dev';
  const panel = document.createElement('div');
  panel.className = 'dev-panel';
  document.body.append(button, panel);

  let unlocked = false;
  const showButton = (visible: boolean) => {
    settings.visible = visible;
    button.style.display = visible ? 'block' : 'none';
    if (!visible) setOpen(false);
    saveDevSettings(settings);
  };
  /** Once the gate opens: the kept settings go into the config, and the tunables are listed. */
  const whenUnlocked = () => {
    if (unlocked) return;
    unlocked = true;
    applySavedDevSettings();
    listTunables();
  };
  /** Typed `dev` or tapped the title: hides the button, or shows it once the gate opens. */
  const toggle = async () => {
    if (settings.visible && unlocked) {
      showButton(false);
      return;
    }
    if (!(await gate.unlock())) return;
    whenUnlocked();
    showButton(true);
  };
  const setOpen = (open: boolean) => {
    panel.classList.toggle('open', open);
    actions.onOpenChange(open);
  };
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    setOpen(!panel.classList.contains('open'));
  });
  button.style.display = 'none';
  // Behind the password, the server is asked only when this browser keeps dev settings.
  if (hasSavedDevSettings()) {
    void gate.check().then((open) => {
      if (!open) return;
      whenUnlocked();
      showButton(settings.visible);
    });
  }

  let typed = '';
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
    typed = (typed + event.key.toLowerCase()).slice(-SECRET.length);
    if (typed === SECRET) void toggle();
  });
  let taps: number[] = [];
  title.addEventListener('touchend', () => {
    const now = performance.now();
    taps = [...taps.filter((t) => now - t < 2000), now];
    if (taps.length >= TITLE_TAPS) {
      taps = [];
      void toggle();
    }
  });

  panel.innerHTML = `
    <div class="dev-header"><b>Dev</b><button data-id="close">Close</button></div>
    <div class="dev-actions">
      <button data-id="clear">Clear tyre marks and times</button>
      <button data-id="reset">Reset everything</button>
    </div>
    <div data-id="tunables"></div>`;
  panel.addEventListener('keydown', (event) => event.stopPropagation());
  panel.querySelector('[data-id="close"]')!.addEventListener('click', () => setOpen(false));
  const clear = panel.querySelector<HTMLButtonElement>('[data-id="clear"]')!;
  clear.addEventListener('click', async () => {
    const label = clear.textContent;
    try {
      await actions.clearRecords();
      clear.textContent = 'Cleared';
    } catch {
      clear.textContent = 'This server keeps its records';
    }
    setTimeout(() => (clear.textContent = label), 2000);
  });
  panel.querySelector('[data-id="reset"]')!.addEventListener('click', () => {
    forgetDevSettings();
    location.reload();
  });

  const list = panel.querySelector('[data-id="tunables"]')!;
  /** Lists the tunables with their values now, once the kept settings have gone in. */
  function listTunables(): void {
    let section = '';
    for (const tunable of TUNABLES) {
      if (tunable.section !== section) {
        section = tunable.section;
        const heading = document.createElement('h3');
        heading.textContent = section;
        list.appendChild(heading);
      }
      const row = document.createElement('label');
      row.className = 'dev-row';
      const value = tunable.target[tunable.key] as number;
      row.innerHTML = `
      <span class="dev-label">${tunable.label} <small>(${tunable.units})</small></span>
      <input type="range" min="${tunable.min}" max="${tunable.max}" step="${tunable.step}" value="${value}">
      <input type="number" min="${tunable.min}" max="${tunable.max}" step="${tunable.step}" value="${value}">`;
      const [slider, box] = row.querySelectorAll('input');
      const standard = STANDARD_VALUES.get(tunable.id);
      const apply = (raw: string) => {
        const n = Number(raw);
        if (!Number.isFinite(n)) return;
        tunable.target[tunable.key] = n;
        slider.value = String(n);
        box.value = String(n);
        if (n === standard) delete settings.values[tunable.id];
        else settings.values[tunable.id] = n;
        row.classList.toggle('changed', n !== standard);
        saveDevSettings(settings);
        actions.onTuned(tunable);
      };
      slider.addEventListener('input', () => apply(slider.value));
      box.addEventListener('change', () => apply(box.value));
      row.classList.toggle('changed', value !== standard);
      list.appendChild(row);
    }
  }
}
