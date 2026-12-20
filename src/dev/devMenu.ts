import { forgetDevSettings, loadDevSettings, saveDevSettings } from './devSettings';
import { FRAME_RATE_READOUT_CONFIG } from '../config/frameRateReadout';
import { RENDERING_CONFIG } from '../config/rendering';
import { TRACKS } from '../level/tracks';

/** Tracks only for testing, which the dev menu offers in place of the stage chosen in the foyer. */
const DEV_TRACKS = TRACKS.filter((entry) => entry.devOnly);
const STAGE_CHOSEN_IN_FOYER = 'The stage chosen in the foyer';
import type { SlideTest } from '../rules/slideTest';
import { STANDARD_VALUES, TUNABLES, type Tunable } from './tunables';

/** Pressed in a race, throws the car into the last slide test again. */
const REPEAT_SLIDE_KEY = 't';
/** The tunables section the slide test's buttons go under. */
const SLIDE_SECTION = 'Try a slide';

export interface DevActions {
  /**
   * Forget this track's tyre marks and times: the shared ones on a local records server, or those
   * kept in the browser without one. Rejects if the server refuses (the deployed one always does).
   */
  clearRecords(): Promise<void>;
  /**
   * The track crew visits now: on a local records server, or the picture kept in the browser
   * without one. Rejects if the server refuses (the deployed one always does).
   */
  runCrew(): Promise<void>;
  /** The menu opened or closed. */
  onOpenChange(open: boolean): void;
  /** A tunable was changed, for anything drawn from it that has to be drawn again. */
  onTuned(tunable: Tunable): void;
  /** Throws the car into a slide test; false if there is no such ground near it. */
  throwCar(where: SlideTest['where']): boolean;
  /** Shows or hides the handling readout. */
  showReadout(visible: boolean): void;
  /** Shows or hides the frame-rate readout. */
  showFrameRate(visible: boolean): void;
  /** Draws at this share of the device's pixels, 0 to 1. */
  setResolution(share: number): void;
  /** Shows or hides every tyre-mark layer. */
  showMarks(visible: boolean): void;
}

const SLIDE_BUTTONS: [SlideTest['where'], string][] = [
  ['here', 'Here'],
  ['grass', 'On grass'],
  ['gravel', 'On gravel'],
];

/** The dev menu, once made. */
export interface DevMenu {
  /** Opens the menu, or closes it if open. */
  toggle(): void;
}

/**
 * The menu for testing and tuning, made only for a browser signed in as admin (see `DevGate`).
 * Making it writes the kept settings into the config. It opens from the foyer's Dev button and,
 * in a race, from its own Dev button at the top right.
 */
export function createDevMenu(actions: DevActions): DevMenu {
  const settings = loadDevSettings();
  const button = document.createElement('button');
  button.className = 'dev-button';
  button.textContent = 'Dev';
  const panel = document.createElement('div');
  panel.className = 'dev-panel';
  document.body.append(button, panel);

  const setOpen = (open: boolean) => {
    panel.classList.toggle('open', open);
    actions.onOpenChange(open);
  };
  const toggle = () => setOpen(!panel.classList.contains('open'));
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    toggle();
  });

  let lastThrow: SlideTest['where'] | null = null;
  const throwCar = (where: SlideTest['where'], note?: HTMLElement) => {
    lastThrow = where;
    const thrown = actions.throwCar(where);
    if (note) note.textContent = thrown ? '' : `No ${where} near the car`;
    if (thrown) setOpen(false);
  };

  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key.toLowerCase() === REPEAT_SLIDE_KEY && lastThrow) throwCar(lastThrow);
  });

  panel.innerHTML = `
    <div class="dev-header"><b>Dev</b><button data-id="close">Close</button></div>
    <div class="dev-actions">
      <button data-id="clear">Clear tyre marks and times</button>
      <button data-id="reset">Reset everything</button>
      <button data-id="crew">Run the crew now</button>
    </div>
    <label class="dev-track">Track <select data-id="track"><option value="">${STAGE_CHOSEN_IN_FOYER}</option>${DEV_TRACKS.map(
      (entry) => `<option value="${entry.id}">${entry.name}</option>`,
    ).join('')}</select></label>
    <p class="dev-note">Choosing a track reloads the game on it. Players choose stages in the foyer.</p>
    <label class="dev-check"><input type="checkbox" data-id="readout"> Show the handling and page zoom readout</label>
    <label class="dev-check"><input type="checkbox" data-id="frame-rate"> Show the frame rate</label>
    <label class="dev-track">Drawing resolution <select data-id="resolution">${FRAME_RATE_READOUT_CONFIG.resolutionChoices
      .map((choice) => `<option value="${choice.share}">${choice.label}</option>`)
      .join('')}</select></label>
    <label class="dev-check"><input type="checkbox" data-id="hide-marks"> Hide the tyre marks</label>
    <p class="dev-note">The resolution and hidden marks last until the game reloads.</p>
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
  const crew = panel.querySelector<HTMLButtonElement>('[data-id="crew"]')!;
  crew.addEventListener('click', async () => {
    const label = crew.textContent;
    try {
      await actions.runCrew();
      crew.textContent = 'The crew has been';
    } catch {
      crew.textContent = 'This server keeps the crew’s hours';
    }
    setTimeout(() => (crew.textContent = label), 2000);
  });
  panel.querySelector('[data-id="reset"]')!.addEventListener('click', () => {
    forgetDevSettings();
    location.reload();
  });

  const track = panel.querySelector<HTMLSelectElement>('[data-id="track"]')!;
  track.value = DEV_TRACKS.some((entry) => entry.id === settings.trackId) ? settings.trackId! : '';
  track.addEventListener('change', () => {
    settings.trackId = track.value || undefined;
    saveDevSettings(settings);
    location.reload();
  });

  const readout = panel.querySelector<HTMLInputElement>('[data-id="readout"]')!;
  readout.checked = settings.readout;
  readout.addEventListener('change', () => {
    settings.readout = readout.checked;
    actions.showReadout(settings.readout);
    saveDevSettings(settings);
  });

  const frameRate = panel.querySelector<HTMLInputElement>('[data-id="frame-rate"]')!;
  frameRate.checked = settings.frameRate;
  frameRate.addEventListener('change', () => {
    settings.frameRate = frameRate.checked;
    actions.showFrameRate(settings.frameRate);
    saveDevSettings(settings);
  });

  const resolution = panel.querySelector<HTMLSelectElement>('[data-id="resolution"]')!;
  resolution.value = String(RENDERING_CONFIG.resolutionShare);
  resolution.addEventListener('change', () => actions.setResolution(Number(resolution.value)));

  const hideMarks = panel.querySelector<HTMLInputElement>('[data-id="hide-marks"]')!;
  hideMarks.addEventListener('change', () => actions.showMarks(!hideMarks.checked));

  const slideTest = document.createElement('div');
  slideTest.innerHTML = `
    <div class="dev-actions">${SLIDE_BUTTONS.map(([where, label]) => `<button data-where="${where}">${label}</button>`).join('')}</div>
    <p class="dev-note">Throws the car at the speed and slide angle below: where it is, or beside the nearest road, going the way the road runs. Then press ${REPEAT_SLIDE_KEY.toUpperCase()} to throw it the same way again. A run with a throw in it sets no best.</p>
    <p class="dev-note" data-id="slide-result"></p>`;
  const slideResult = slideTest.querySelector<HTMLElement>('[data-id="slide-result"]')!;
  for (const [where] of SLIDE_BUTTONS) {
    slideTest
      .querySelector(`[data-where="${where}"]`)!
      .addEventListener('click', () => throwCar(where, slideResult));
  }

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
        if (section === SLIDE_SECTION) list.appendChild(slideTest);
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

  listTunables();
  actions.showReadout(settings.readout);
  actions.showFrameRate(settings.frameRate);
  return { toggle };
}
