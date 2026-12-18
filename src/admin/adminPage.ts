import type {
  AdminOverview,
  AdminPlayer,
  AdminSessionAnswer,
  AdminSignInRequest,
} from '../../shared/adminProtocol';
import { PATHS } from '../../shared/protocol';
import { formatTime } from '../hud/formatTime';
import { ago, place, when } from './format';

/**
 * The admin page: a password form, then everything the server knows about players, runs and the
 * leaderboards, read only. Player names are typed by players, so everything is written as text,
 * never as HTML.
 */

/** The server, from the admin page at `/admin/`. */
const API = '../api/';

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

async function api(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(API + path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function start(): Promise<void> {
  try {
    const response = await api('GET', PATHS.adminSession);
    if (!response.ok) throw new Error(String(response.status));
    const session = (await response.json()) as AdminSessionAnswer;
    if (session.signedIn) await showOverview();
    else showSignIn();
  } catch {
    showProblem('The server did not answer. This page works only where the game has its server.');
  }
}

function showProblem(text: string): void {
  root.replaceChildren(el('h1', { text: 'game002 admin' }), el('p', { className: 'error', text }));
}

function showSignIn(message = ''): void {
  const input = el('input');
  input.type = 'password';
  input.autocomplete = 'current-password';
  input.placeholder = 'Password';
  input.required = true;
  const button = el('button', { text: 'Sign in' });
  button.type = 'submit';
  const error = el('p', { className: 'error', text: message });
  const form = el('form', { className: 'sign-in' }, input, button, error);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    button.disabled = true;
    error.textContent = '';
    void signIn(input.value).then((problem) => {
      button.disabled = false;
      if (problem) {
        error.textContent = problem;
        input.select();
      }
    });
  });
  root.replaceChildren(el('h1', { text: 'game002 admin' }), form);
  input.focus();
}

/** Signs in; gives what went wrong, or null once signed in. */
async function signIn(password: string): Promise<string | null> {
  try {
    const body: AdminSignInRequest = { password };
    const response = await api('POST', PATHS.adminSession, body);
    if (response.ok) {
      await showOverview();
      return null;
    }
    const answer = (await response.json().catch(() => ({}))) as { error?: string };
    return answer.error ?? `Refused (${response.status})`;
  } catch {
    return 'The server did not answer.';
  }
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
  const signOut = el('button', { text: 'Sign out', className: 'quiet' });
  signOut.addEventListener('click', () => {
    void api('DELETE', PATHS.adminSession).then(() => showSignIn());
  });
  const header = el(
    'header',
    {},
    el('h1', { text: 'game002 admin' }),
    el('span', { className: 'as-of', text: `as of ${when(o.now, o.now)}` }),
    refresh,
    signOut,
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
  const playerRow = (p: AdminPlayer): Cell[] => [
    who(p.name, p.id),
    when(p.lastSeen, o.now),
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
        ['Track', 'Version', 'Players with a best', 'Record', 'Holder', 'Tiles'],
        o.tracks.map((t) => [
          t.track,
          t.version,
          t.bests,
          time(t.record?.timeSeconds ?? null),
          t.record ? who(t.record.name, t.record.id) : '—',
          t.tiles,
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
        ['Player', 'Last seen', 'First seen', 'Visits', 'Runs', 'Finishes', 'IP', 'Where', 'Track'],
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
          ['Place', 'Player', 'Time', 'Set'],
          board.entries.map((e) => [
            e.place,
            who(e.name, e.id),
            time(e.timeSeconds),
            when(e.achievedAt, o.now),
          ]),
          'No times yet.',
        ),
      ),
    ),
  );
}

void start();
