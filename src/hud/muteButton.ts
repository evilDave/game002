import type { SoundOut } from '../audio/soundOut';
import { TEXTS } from '../config/texts';

/**
 * The speaker button in the top corner, shown at all times (on the start screen too), which turns
 * every sound off and on. The M key does the same (see `Controls.onMute`).
 */
export function createMuteButton(sound: SoundOut): void {
  const button = document.createElement('button');
  button.className = 'mute-button';
  button.title = TEXTS.muteHelp;
  button.setAttribute('aria-label', TEXTS.muteHelp);
  const show = (muted: boolean) => {
    button.textContent = muted ? TEXTS.soundOff : TEXTS.soundOn;
    button.setAttribute('aria-pressed', String(muted));
  };
  show(sound.muted);
  sound.onMutedChange = show;
  // Never takes the keyboard's focus, so Space (the handbrake) or Enter (restart) cannot press it.
  button.tabIndex = -1;
  // Not a press for the game: neither steering nor starting it.
  button.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    event.preventDefault();
  });
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    // A click made by a key (detail 0) is not the player's: only the mouse or a finger counts.
    if (event.detail === 0) return;
    sound.muted = !sound.muted;
  });
  document.body.appendChild(button);
}
