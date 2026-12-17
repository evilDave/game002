import { MAX_NAME_LENGTH } from '../../shared/names';
import { TEXTS } from '../config/texts';

export interface NameDialogOptions {
  /** The name to start from. */
  name: string;
  /** True after the first finish: the way out is "Skip" (keeping the suggested name). */
  firstTime: boolean;
  /** Saves the name; resolves with a reason to show if it was not saved, or null if it was. */
  save(name: string): Promise<string | null>;
  /** The dialog has closed, saved or not. */
  onClose(): void;
}

/** Asks the player for their name, over the game. Typing in it never drives the car. */
export function openNameDialog(options: NameDialogOptions): void {
  const overlay = document.createElement('div');
  overlay.className = 'name-dialog';
  overlay.innerHTML = `
    <form>
      <label for="name-input">${TEXTS.namePrompt}</label>
      <input id="name-input" name="name" autocomplete="off" maxlength="${MAX_NAME_LENGTH * 2}" spellcheck="false">
      <p class="name-error" aria-live="polite"></p>
      <div class="name-buttons">
        <button type="button" data-id="close">${options.firstTime ? TEXTS.nameSkip : TEXTS.nameCancel}</button>
        <button type="submit">${TEXTS.nameSave}</button>
      </div>
    </form>`;
  document.body.appendChild(overlay);
  const form = overlay.querySelector('form')!;
  const input = overlay.querySelector('input')!;
  const error = overlay.querySelector('.name-error')!;
  const saveButton = overlay.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  input.value = options.name;

  const close = () => {
    overlay.remove();
    options.onClose();
  };
  // Keys and clicks stay in the dialog: they must not steer, restart or start the game.
  for (const type of ['keydown', 'keyup', 'click', 'pointerdown']) {
    overlay.addEventListener(type, (event) => event.stopPropagation());
  }
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  overlay.querySelector('[data-id="close"]')!.addEventListener('click', close);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    saveButton.disabled = true;
    const problem = await options.save(input.value);
    saveButton.disabled = false;
    if (problem === null) close();
    else error.textContent = problem;
  });
  input.focus();
  input.select();
}
