import type { AdminAct, AdminLogEntry } from '../../shared/adminProtocol';
import { PATHS } from '../../shared/protocol';

/**
 * What the admin page says about each action: the request it makes, the confirmation it asks
 * for, and how the admin log reads.
 */

/** The player or track an action is about, as the page shows it. */
export interface Subject {
  /** The player's name and short id; empty for a track. */
  name: string;
  id: string;
  /** The best's time (removing a best), or the track's tiles (clearing marks), in words. */
  extra?: string;
}

export interface Confirmation {
  title: string;
  /** What will change, in a sentence or two. */
  text: string;
  /** The label of the button that does it. */
  button: string;
  /** Whether to ask for a new name. */
  asksName: boolean;
}

/** The request that does an action. */
export function actRequest(act: AdminAct): { method: string; path: string } {
  switch (act.action) {
    case 'rename':
      return { method: 'PUT', path: PATHS.adminName(act.id) };
    case 'hide':
    case 'unhide':
    case 'ban':
    case 'unban':
      return { method: 'POST', path: PATHS.adminStanding(act.id, act.action) };
    case 'deletePlayer':
      return { method: 'DELETE', path: PATHS.adminPlayer(act.id) };
    case 'removeBest':
      return { method: 'DELETE', path: PATHS.adminBest(act.track, act.id) };
    case 'clearMarks':
      return { method: 'DELETE', path: PATHS.adminMarks(act.track) };
  }
}

/** A player as the page names them: "Alice (0123abcd)". */
export function named(subject: { name: string; id: string }): string {
  return `${subject.name || '—'} (${subject.id})`;
}

/** What the page asks before doing an action, naming what it changes. */
export function confirmation(act: AdminAct, subject: Subject): Confirmation {
  const who = named(subject);
  const ask = (title: string, text: string, button: string): Confirmation => ({
    title,
    text,
    button,
    asksName: false,
  });
  switch (act.action) {
    case 'rename':
      return {
        title: `Rename ${who}`,
        text: 'Their new name shows on every leaderboard. They can still change it themselves.',
        button: 'Rename',
        asksName: true,
      };
    case 'hide':
      return ask(
        `Hide ${who}?`,
        'They play on and their runs are kept, but nobody else sees them on the leaderboards, ' +
          'and their times can never be the record.',
        'Hide',
      );
    case 'unhide':
      return ask(
        `Show ${who} again?`,
        'Their times go back on the leaderboards, and may be the record.',
        'Show',
      );
    case 'ban':
      return ask(
        `Ban ${who}?`,
        'The server refuses everything from them, and counts their tries. Their times leave ' +
          'the leaderboards. They play on with records kept in their own browser.',
        'Ban',
      );
    case 'unban':
      return ask(`Unban ${who}?`, 'The server serves them again.', 'Unban');
    case 'deletePlayer':
      return ask(
        `Delete ${who}?`,
        'Their name, bests and lines, run log and visits go; their tyre marks stay. If they ' +
          'come back, they start as a new player. Their bests are kept in the admin log.',
        'Delete',
      );
    case 'removeBest':
      return ask(
        `Remove ${who}’s best on ${act.track}, ${subject.extra ?? ''}?`,
        'Their time and line go, and the record passes to the next player. They have no time ' +
          'on this track until they finish again. The best is kept in the admin log.',
        'Remove',
      );
    case 'clearMarks':
      return ask(
        `Clear every tyre mark on ${act.track}?`,
        `${subject.extra ?? 'All its tiles'} go. Bests and their lines stay. Players see the ` +
          'clean ground at their next restart.',
        'Clear',
      );
  }
}

const DONE: Record<AdminAct['action'], string> = {
  rename: 'Renamed',
  hide: 'Hid',
  unhide: 'Showed again',
  ban: 'Banned',
  unban: 'Unbanned',
  deletePlayer: 'Deleted',
  removeBest: 'Removed the best of',
  clearMarks: 'Cleared the tyre marks',
};

/** What an admin log entry says was done: "Removed the best of Alice (0123abcd) on test1: 1:01.50". */
export function logWords(entry: AdminLogEntry): string {
  const words = [DONE[entry.action]];
  if (entry.id) words.push(named(entry));
  if (entry.track) words.push(`on ${entry.track}`);
  const said = words.join(' ');
  if (!entry.detail) return said;
  return entry.action === 'rename' ? `${said} ${entry.detail}` : `${said}: ${entry.detail}`;
}
