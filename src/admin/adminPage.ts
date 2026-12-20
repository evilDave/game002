import type {
  AdminAct,
  AdminJoinRequest,
  AdminOverview,
  AdminPlayer,
  AdminRenameRequest,
} from '../../shared/adminProtocol';
import { MAX_NAME_LENGTH } from '../../shared/names';
import { PATHS } from '../../shared/protocol';
import { formatTime } from '../hud/formatTime';
import {
  actRequest,
  confirmation,
  joinCandidates,
  joinConfirmation,
  joinedBests,
  logWords,
  named,
  type Subject,
} from './actions';
import { ago, place, when } from './format';
import { adminSession, SIGNS_IN_IN_BROWSER } from './session';

/**
 * The admin page, where an admin signs in on every copy (decision 37): a password form, then
 * everything the server knows about players, runs and the leaderboards, with buttons to look after
 * them. Each action is confirmed first and kept in the admin log. Player names are typed by
 * players, so everything is written as text, never as HTML. The GitHub Pages copy has no server,
 * so there it only signs in and out. A sign-in lasts until "Sign out", and opens the foyer's Dev
 * and Admin buttons in the game.
 */

/** The server, from the admin page at `/admin/`. */
const API = '../api/';
/** The game, from the admin page: locally, over Tailscale, on Cloudflare and on Pages alike. */
const GAME = '../';
const TITLE = 'game002 admin';

const session = adminSession(API);

const root = document.getElementById('admin')!;

type Cell = string | number | Node;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { className?: string; text?: string } = {},
  ...children: (Node | null)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (props.className) element.className = props.className;
  if (props.text !== undefined) element.textContent = props.text;
  for (const child of children) if (child) element.append(child);
  return element;
}

function table(headings: string[], rows: Cell[][], empty: string): HTMLElement {
  if (rows.length === 0) return el('p', { className: 'empty', text: empty });
  const head = el('tr');
  for (const heading of headings) head.append(el('th', { text: heading }));
  const body = el('tbody');
  for (const row of rows) {
    const tr = el('tr');
    for (const cell of row) {
      const td = el('td');
      td.append(cell instanceof Node ? cell : String(cell));
      tr.append(td);
    }
    body.append(tr);
  }
  return el('div', { className: 'table-wrap' }, el('table', {}, el('thead', {}, head), body));
}

function section(title: string, ...content: Node[]): HTMLElement {
  return el('section', {}, el('h2', { text: title }), ...content);
}

/** A player's name with their short id beside it, to tell apart players of the same name. */
function who(name: string, id: string): Node {
  return el(
    'span',
    {},
    document.createTextNode(name || '—'),
    el('span', { className: 'id', text: ` ${id}` }),
  );
}

function button(text: string, onClick: () => void, className = ''): HTMLButtonElement {
  const b = el('button', { text, className });
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** Buttons side by side in one cell. */
function buttons(...list: HTMLButtonElement[]): HTMLElement {
  return el('span', { className: 'actions' }, ...list);
}

/**
 * Asks the admin to confirm an action, naming what it changes, then asks the server to do it and
 * shows the page again. A refusal is shown in the dialog.
 */
function ask(act: Exclude<AdminAct, { action: 'joinPlayer' }>, subject: Subject): void {
  const asked = confirmation(act, subject);
  let input: HTMLInputElement | null = null;
  if (asked.asksName) {
    input = el('input');
    input.value = subject.name;
    input.maxLength = MAX_NAME_LENGTH;
    input.required = true;
    input.setAttribute('aria-label', 'New name');
  }
  const body = (): AdminRenameRequest | undefined => (input ? { name: input.value } : undefined);
  const { go } = openDialog(
    asked.title,
    [el('p', { text: asked.text }), input],
    asked.button,
    () => ({
      act,
      body: body(),
    }),
  );
  go.disabled = false;
  input?.select();
}

/**
 * Joins duplicates to a main player: lists the other players, those of the main player's name
 * first and then last seen first, with what tells them apart, to tick the ones that are really
 * the main player. Once any are ticked, it shows the leaderboard lines the joined player will
 * have and what else the join changes, and joins them all at once.
 */
function joinOthers(main: AdminPlayer, o: AdminOverview): void {
  const ticked = new Set<AdminPlayer>();
  const changes = el('div', { className: 'join-changes' });
  const candidates = joinCandidates(main, o.players);
  const showChanges = () => {
    go.disabled = ticked.size === 0;
    if (ticked.size === 0) {
      changes.replaceChildren(
        el('p', { className: 'empty', text: 'Tick the players that are really this one.' }),
      );
      return;
    }
    const duplicates = candidates.filter((p) => ticked.has(p));
    const asked = joinConfirmation(main, duplicates);
    const points = el('ul');
    for (const point of asked.points) points.append(el('li', { text: point }));
    const lines = joinedBests(main, duplicates, o.boards);
    changes.replaceChildren(
      el('h3', { text: asked.title }),
      el('p', { text: `${main.name || '—'} on the leaderboards afterwards:` }),
      table(
        ['Track', 'Place', 'Player', 'Time', 'Set', 'Was', 'Set aside'],
        lines.map((line) => [
          line.track,
          line.place ?? (main.banned ? 'banned' : 'hidden'),
          who(main.name, main.id),
          formatTime(line.timeSeconds),
          when(line.achievedAt, o.now),
          line.from,
          line.setAside.join(', ') || '—',
        ]),
        'None of them has a best.',
      ),
      points,
      el('p', { text: asked.text }),
    );
  };
  const rows = candidates.map((p): Cell[] => {
    const box = el('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => {
      if (box.checked) ticked.add(p);
      else ticked.delete(p);
      showChanges();
    });
    return [
      el('label', {}, box, who(p.name, p.id)),
      el('b', { text: when(p.lastSeen, o.now) }),
      p.firstSeen === null ? 'before logging' : when(p.firstSeen, o.now),
      p.runs,
      p.bests.map((b) => `${b.track} ${formatTime(b.timeSeconds)}`).join(', ') || '—',
      place(p.city, p.country),
      standingWords(p, o.now) || '—',
    ];
  });
  const { go, dialog } = openDialog(
    `Join players to ${named(main)}`,
    [
      el('p', {
        text:
          `Tick each player that is really ${main.name || 'this one'}: they join it, and it goes ` +
          'on with its own name. Players of the same name first, then last seen first.',
      }),
      table(
        ['Player', 'Last seen', 'First seen', 'Runs', 'Bests', 'Where', 'Standing'],
        rows,
        'There is no other player.',
      ),
      changes,
    ],
    'Join',
    () => {
      if (ticked.size === 0) return null;
      const body: AdminJoinRequest = { ids: [...ticked].map((p) => p.id) };
      return { act: { action: 'joinPlayer', id: main.id }, body };
    },
  );
  dialog.classList.add('wide');
  showChanges();
}

/**
 * Opens a dialog with a title, what it says, and a button that sends the action `send` gives
 * (none while it gives null). The button starts disabled.
 */
function openDialog(
  title: string,
  content: (Node | null)[],
  label: string,
  send: () => { act: AdminAct; body?: unknown } | null,
): { dialog: HTMLDialogElement; go: HTMLButtonElement } {
  const dialog = el('dialog', { className: 'confirm' });
  const error = el('p', { className: 'error' });
  const go = el('button', { text: label, className: 'danger' });
  go.type = 'submit';
  go.disabled = true;
  const cancel = button('Cancel', () => dialog.close(), 'quiet');
  const form = el(
    'form',
    {},
    el('h2', { text: title }),
    ...content,
    error,
    el('div', { className: 'dialog-buttons' }, cancel, go),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const sending = send();
    if (!sending) return;
    go.disabled = true;
    error.textContent = '';
    const { method, path } = actRequest(sending.act);
    void api(method, path, sending.body)
      .then(async (response) => {
        if (response.status === 401) {
          dialog.close();
          showSignIn('Signed out: sign in again.');
          return;
        }
        if (!response.ok) {
          const answer = (await response.json().catch(() => ({}))) as { error?: string };
          error.textContent = answer.error ?? `Refused (${response.status})`;
          go.disabled = false;
          return;
        }
        dialog.close();
        await showOverview();
      })
      .catch(() => {
        error.textContent = 'The server did not answer.';
        go.disabled = false;
      });
  });
  dialog.append(form);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, go };
}

/** A player's standing in words: "hidden · banned · refused 3, last 2 h ago". */
function standingWords(p: AdminPlayer, now: number): string {
  return [
    p.hidden ? 'hidden' : '',
    p.banned ? 'banned' : '',
    p.refused > 0
      ? `refused ${p.refused}${p.lastRefused === null ? '' : `, last ${ago(p.lastRefused, now)}`}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

async function api(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(API + path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function start(): Promise<void> {
  let signedIn: boolean;
  try {
    signedIn = await session.signedIn();
  } catch {
    showProblem('The server did not answer. This page works only where the game has its server.');
    return;
  }
  if (signedIn) await showSignedIn();
  else showSignIn();
}

/** What a signed-in admin sees: the overview, or on Pages, which has no server, only a note. */
async function showSignedIn(): Promise<void> {
  if (SIGNS_IN_IN_BROWSER) showPagesSignedIn();
  else await showOverview();
}

/** The page's heading, with "Back to game" and anything else at the top. */
function pageHeader(...extra: Node[]): HTMLElement {
  const back = el('a', { className: 'back', text: 'Back to game' });
  back.href = GAME;
  return el('header', {}, el('h1', { text: TITLE }), ...extra, back);
}

function signOutButton(): HTMLButtonElement {
  return button('Sign out', () => void session.signOut().then(() => showSignIn()), 'quiet');
}

function showProblem(text: string): void {
  root.replaceChildren(pageHeader(), el('p', { className: 'error', text }));
}

function showSignIn(message = ''): void {
  const input = el('input');
  input.type = 'password';
  input.autocomplete = 'current-password';
  input.placeholder = 'Password';
  input.required = true;
  const signIn = el('button', { text: 'Sign in' });
  signIn.type = 'submit';
  const error = el('p', { className: 'error', text: message });
  const form = el('form', { className: 'sign-in' }, input, signIn, error);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    signIn.disabled = true;
    error.textContent = '';
    void session.signIn(input.value).then(async (problem) => {
      signIn.disabled = false;
      if (problem === null) {
        await showSignedIn();
        return;
      }
      error.textContent = problem;
      input.select();
    });
  });
  root.replaceChildren(pageHeader(), form);
  input.focus();
}

/** Signed in on the GitHub Pages copy, whose records are kept in each browser. */
function showPagesSignedIn(): void {
  root.replaceChildren(
    pageHeader(el('span', { className: 'as-of' }), signOutButton()),
    el('p', {
      text:
        'Signed in. In the game, the foyer’s Dev button opens the dev menu. This copy keeps ' +
        'records in each browser, so there is nothing more to show here.',
    }),
  );
}

async function showOverview(): Promise<void> {
  const response = await api('GET', PATHS.adminOverview);
  if (response.status === 401) {
    showSignIn();
    return;
  }
  if (!response.ok) {
    showProblem(`The server refused (${response.status}).`);
    return;
  }
  render((await response.json()) as AdminOverview);
}

function render(o: AdminOverview): void {
  const refresh = el('button', { text: 'Refresh' });
  refresh.addEventListener('click', () => void showOverview());
  const header = pageHeader(
    el('span', { className: 'as-of', text: `as of ${when(o.now, o.now)}` }),
    refresh,
    signOutButton(),
  );

  const c = o.counts;
  const counts = el('div', { className: 'counts' });
  for (const [label, value] of [
    ['Players', c.players],
    ['Seen today', c.seenToday],
    ['Seen in 7 days', c.seenWeek],
    ['Playing now', c.online],
    ['Runs', c.runs],
    ['Finishes', c.finishes],
    ['Runs today', c.runsToday],
    ['Finishes today', c.finishesToday],
  ] as const) {
    counts.append(
      el(
        'div',
        { className: 'count' },
        el('b', { text: String(value) }),
        el('span', { text: label }),
      ),
    );
  }

  const time = (seconds: number | null) => (seconds === null ? '—' : formatTime(seconds));
  const playerActions = (p: AdminPlayer): HTMLElement => {
    const act = (action: 'rename' | 'hide' | 'unhide' | 'ban' | 'unban' | 'deletePlayer') => () =>
      ask({ action, id: p.id }, p);
    return buttons(
      button('Rename', act('rename')),
      p.hidden ? button('Show', act('unhide')) : button('Hide', act('hide')),
      p.banned ? button('Unban', act('unban')) : button('Ban', act('ban')),
      button('Join others…', () => joinOthers(p, o)),
      button('Delete', act('deletePlayer'), 'danger'),
    );
  };
  const playerRow = (p: AdminPlayer): Cell[] => [
    who(p.name, p.id),
    el('b', { text: when(p.lastSeen, o.now) }),
    playerActions(p),
    standingWords(p, o.now),
    p.firstSeen === null ? 'before logging' : when(p.firstSeen, o.now),
    p.visits,
    p.runs,
    p.finishes,
    p.ip || '—',
    place(p.city, p.country),
    p.track || '—',
  ];

  root.replaceChildren(
    header,
    counts,
    section(
      'Tracks',
      table(
        ['Track', 'Version', 'Players with a best', 'Record', 'Holder', 'Tiles', ''],
        o.tracks.map((t) => [
          t.track,
          t.version,
          t.bests,
          time(t.record?.timeSeconds ?? null),
          t.record ? who(t.record.name, t.record.id) : '—',
          t.tiles,
          button(
            'Clear marks',
            () =>
              ask(
                { action: 'clearMarks', track: t.track },
                { name: '', id: '', extra: `${t.tiles} ${t.tiles === 1 ? 'tile' : 'tiles'}` },
              ),
            'danger',
          ),
        ]),
        'No tracks.',
      ),
    ),
    section(
      'Playing now',
      table(
        ['Player', 'Track', 'Last heard', 'Where'],
        o.online.map((p) => [
          who(p.name, p.id),
          p.track || '—',
          p.lastSeen === null ? '—' : ago(p.lastSeen, o.now),
          place(p.city, p.country),
        ]),
        'Nobody is playing.',
      ),
    ),
    section(
      `Players (${o.players.length})`,
      table(
        [
          'Player',
          'Last seen',
          '',
          'Standing',
          'First seen',
          'Visits',
          'Runs',
          'Finishes',
          'IP',
          'Where',
          'Track',
        ],
        o.players.map(playerRow),
        'Nobody has played yet.',
      ),
    ),
    section(
      `Latest runs (${o.runs.length})`,
      table(
        ['Ended', 'Player', 'Track', 'How', 'Time', 'Gates', 'Tuned'],
        o.runs.map((r) => [
          when(r.endedAt, o.now),
          who(r.name, r.id),
          r.track,
          r.ending,
          r.ending === 'finished' ? time(r.timeSeconds) : time((r.endedAt - r.startedAt) / 1000),
          `${r.gatesCleared} / ${r.gatesTotal}`,
          r.tuned ? 'tuned' : '',
        ]),
        'No runs yet.',
      ),
    ),
    ...o.boards.map((board) =>
      section(
        `Leaderboard: ${board.track}`,
        table(
          ['Place', 'Player', 'Time', 'Set', ''],
          board.entries.map((e) => [
            e.place ?? (e.banned ? 'banned' : 'hidden'),
            who(e.name, e.id),
            time(e.timeSeconds),
            when(e.achievedAt, o.now),
            button(
              'Remove',
              () =>
                ask(
                  { action: 'removeBest', track: board.track, id: e.id },
                  { ...e, extra: formatTime(e.timeSeconds) },
                ),
              'danger',
            ),
          ]),
          'No times yet.',
        ),
      ),
    ),
    section(
      'Admin log',
      table(
        ['When', 'What', 'From'],
        o.log.map((entry) => [
          when(entry.at, o.now),
          logWords(entry),
          [entry.ip, place(entry.city, entry.country)].filter((x) => x && x !== '—').join(', ') ||
            '—',
        ]),
        'Nothing done yet.',
      ),
    ),
  );
}

void start();
