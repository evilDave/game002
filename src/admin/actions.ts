import {
  fastestBest,
  type AdminAct,
  type AdminLogEntry,
  type AdminOverview,
  type AdminPlayer,
} from '../../shared/adminProtocol';
import { PATHS } from '../../shared/protocol';
import { formatTime } from '../hud/formatTime';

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
  /** What will change, point by point, before the text; empty for most actions. */
  points: string[];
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
    case 'joinPlayer':
      return { method: 'POST', path: PATHS.adminJoin(act.id) };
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

/** What the page asks before doing an action, naming what it changes (joins: `joinConfirmation`). */
export function confirmation(
  act: Exclude<AdminAct, { action: 'joinPlayer' }>,
  subject: Subject,
): Confirmation {
  const who = named(subject);
  const ask = (title: string, text: string, button: string): Confirmation => ({
    title,
    text,
    points: [],
    button,
    asksName: false,
  });
  switch (act.action) {
    case 'rename':
      return {
        title: `Rename ${who}`,
        text: 'Their new name shows on every leaderboard. They can still change it themselves.',
        points: [],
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

/**
 * What the page asks before joining duplicate players to their main player: what moves, and whose
 * standing goes on. The leaderboard lines the joined player will have are `joinedBests`.
 */
export function joinConfirmation(main: AdminPlayer, duplicates: AdminPlayer[]): Confirmation {
  const call = caller([main, ...duplicates]);
  const m = call(main);
  const names = listed(duplicates.map(call));
  const one = duplicates.length === 1;
  const points = duplicates.map(
    (d) => `${call(d)}’s ${count(d.runs, 'run')} and ${count(d.visits, 'visit')} join ${m}’s.`,
  );
  points.push(
    `${names} ${one ? 'leaves' : 'leave'} the players list, and a browser with ` +
      `${one ? 'its id' : 'any of their ids'} plays as ${m} from now on, under the name ` +
      `${main.name || '—'}.`,
  );
  for (const d of duplicates)
    if (d.hidden || d.banned)
      points.push(`${call(d)} is ${standing(d)}; ${m} stays ${standing(main)}, as it is now.`);
  return {
    title: `Join ${listed(duplicates.map(named))} to ${named(main)}?`,
    text:
      'This cannot be undone. A best set aside is kept in the admin log, so it could be put ' +
      'back by hand.',
    points,
    button: 'Join',
    asksName: false,
  };
}

/** The joined player's line on one track's leaderboard. */
export interface JoinedBest {
  track: string;
  /** The place others will see it at, among the leaderboard shown; null if hidden or banned. */
  place: number | null;
  timeSeconds: number;
  achievedAt: number;
  /** Whose time it was. */
  from: string;
  /** The times set aside, in words: "dkc’s 1:10.00". */
  setAside: string[];
}

/**
 * The leaderboard lines the main player will have once the duplicates are joined to it, on each
 * track where any of them has a best: the fastest of their times, the place it will have among
 * the others on the leaderboard, and the times set aside.
 */
export function joinedBests(
  main: AdminPlayer,
  duplicates: AdminPlayer[],
  boards: AdminOverview['boards'],
): JoinedBest[] {
  const group = [main, ...duplicates];
  const call = caller(group);
  const ids = new Set(group.map((p) => p.id));
  const rows: JoinedBest[] = [];
  for (const { track, entries } of boards) {
    const bests = group.flatMap((p) => {
      const best = p.bests.find((b) => b.track === track);
      return best ? [{ ...best, who: call(p) }] : [];
    });
    if (bests.length === 0) continue;
    const stays = fastestBest(bests);
    const ahead = entries.filter(
      (e) =>
        e.place !== null &&
        !ids.has(e.id) &&
        (e.timeSeconds < stays.timeSeconds ||
          (e.timeSeconds === stays.timeSeconds && e.achievedAt < stays.achievedAt)),
    ).length;
    rows.push({
      track,
      place: main.hidden || main.banned ? null : ahead + 1,
      timeSeconds: stays.timeSeconds,
      achievedAt: stays.achievedAt,
      from: stays.who,
      setAside: bests
        .filter((b) => b !== stays)
        .map((b) => `${b.who}’s ${formatTime(b.timeSeconds)}`),
    });
  }
  return rows;
}

/**
 * The players that could be joined to the main player: the others, those with the main player's
 * name (ignoring case and spaces) first, as likely duplicates, each group in the order given.
 */
export function joinCandidates<T extends { id: string; name: string }>(main: T, players: T[]): T[] {
  const key = (p: T) => p.name.trim().toLowerCase();
  const others = players.filter((p) => p.id !== main.id);
  return [
    ...others.filter((p) => key(p) === key(main)),
    ...others.filter((p) => key(p) !== key(main)),
  ];
}

/**
 * How the join's wording calls each player: by name, and by id too where two share a name, or
 * differ only in case or spaces (DKC and dkc).
 */
function caller(group: AdminPlayer[]): (p: AdminPlayer) => string {
  const shared = new Set(group.map((p) => p.name.trim().toLowerCase())).size < group.length;
  return (p) => (shared ? named(p) : p.name || '—');
}

/** "Alice", "Alice and Bob", "Alice, Bob and Carol". */
function listed(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** "hidden and banned", "hidden", "banned" or "shown". */
function standing(p: AdminPlayer): string {
  return (
    [p.hidden ? 'hidden' : '', p.banned ? 'banned' : ''].filter(Boolean).join(' and ') || 'shown'
  );
}

/** "1 run", "12 runs". */
function count(n: number, thing: string): string {
  return `${n} ${thing}${n === 1 ? '' : 's'}`;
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
  joinPlayer: 'Joined to',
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
