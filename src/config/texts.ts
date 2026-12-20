/** Words shown to the player. */
export const TEXTS = {
  title: 'game002',
  raceButton: 'Race',
  /** The foyer's buttons for choosing the stage, and their tooltips. */
  previousStage: '‹',
  nextStage: '›',
  previousStageHelp: 'Previous stage (,)',
  nextStageHelp: 'Next stage (.)',
  raceKeyHint: 'or press Enter',
  /** On the Race button while a stage chosen in the foyer is being put in place. */
  loadingStage: 'Loading…',
  lookHelp: 'Drag or use the arrow keys to look around · wheel or + − to zoom · Esc hides this',
  touchLookHelp: 'Drag to look around · pinch to zoom',
  controlsHelp: [
    'X accelerate · Z brake, hold to reverse',
    '← → steer',
    'Space handbrake · R restart · Esc back to the foyer · M sound on or off',
  ],
  touchHelp: [
    'Drag a thumb left and right on the left half to steer',
    'Right side: accelerate, brake (hold to reverse) and handbrake',
    '↻ restarts · ⌂ back to the foyer',
  ],
  accelerateButton: 'Go',
  brakeButton: 'Brake',
  handbrakeButton: 'Hand­brake',
  restartButton: '↻',
  foyerButton: '⌂',
  /** The mute button, with sound on and off, and its tooltip. */
  soundOn: '🔊',
  soundOff: '🔇',
  muteHelp: 'Sound on or off (M)',
  go: 'GO',
  time: 'Time',
  best: 'Best',
  gates: 'Gates',
  noBest: '—',
  finished: 'Finished',
  newBest: 'New best!',
  /** The foyer's buttons for a signed-in admin: the dev menu, and the admin page. */
  devButton: 'Dev',
  adminButton: 'Admin',
  /** Why signing in as admin failed. */
  adminRefused: 'The server did not sign you in',
  adminWrongPassword: 'Wrong password',
  adminNotSetUp: 'Admin is not set up',
  /** Shown at the finish when a dev-menu setting has changed the car (decision 23). */
  tunedNotKept: 'Car tuned in the dev menu: time not kept',
  record: 'Record',
  noTimes: 'No times yet',
  nameButton: 'Name:',
  namePrompt: 'Your name for the leaderboard',
  nameSave: 'Save',
  nameSkip: 'Skip',
  nameCancel: 'Cancel',
  nameRefused: 'That name can’t be used: 1 to 20 characters, please.',
  nameFailed: 'Couldn’t reach the server. Try again in a moment.',
  /** The player's place on the leaderboard, shown at the finish. */
  place: 'Leaderboard place',
  /** The player's recent runs in the foyer. */
  recentRuns: 'Recent runs',
  noRuns: 'No runs yet',
  /** How a run that did not finish ended: at a restart, or back to the foyer or the page closed. */
  endings: { restarted: 'Restarted', left: 'Left' },
  /** "Restarted at 3 / 9 gates". */
  gatesReached: 'at',
  gatesWord: 'gates',
  /** Marks on a recent run: a new best, and a run with the car tuned in the dev menu. */
  newBestMark: '★',
  tunedMark: 'tuned',
  justNow: 'just now',
  restartPrompt: 'Enter for the foyer · R to go again',
  touchRestartPrompt: 'Tap here for the foyer · ↻ to go again',
};
