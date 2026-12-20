import type { RecentRun, RecentRunsAnswer } from '../../shared/protocol';
import { TEXTS } from '../config/texts';
import { formatTime } from './formatTime';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** How long ago, in plain words: "just now", "3 min ago", "2 hours ago", "5 days ago". */
export function timeAgo(ms: number): string {
  if (ms < MINUTE_MS) return TEXTS.justNow;
  if (ms < HOUR_MS) return `${Math.floor(ms / MINUTE_MS)} min ago`;
  const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'} ago`;
  if (ms < DAY_MS) return plural(Math.floor(ms / HOUR_MS), 'hour');
  return plural(Math.floor(ms / DAY_MS), 'day');
}

/** A finish's time, or how a run that did not finish ended and how far it got. */
export function runResult(run: RecentRun): string {
  if (run.ending === 'finished' && run.timeSeconds !== null) return formatTime(run.timeSeconds);
  const ending = run.ending === 'finished' ? TEXTS.finished : TEXTS.endings[run.ending];
  return `${ending} ${TEXTS.gatesReached} ${run.gatesCleared} / ${run.gatesTotal} ${TEXTS.gatesWord}`;
}

/** The recent runs as an HTML table, in the order given (newest first), timed from `nowMs`. */
export function recentRunsHtml(runs: readonly RecentRun[], nowMs: number): string {
  if (runs.length === 0) return `<p class="recent-empty">${TEXTS.noRuns}</p>`;
  const row = (run: RecentRun) => {
    const mark = run.newBest ? TEXTS.newBestMark : run.tuned ? TEXTS.tunedMark : '';
    const kind = run.newBest ? ' class="best"' : run.tuned ? ' class="tuned"' : '';
    return `<tr${kind}><td>${timeAgo(nowMs - run.endedAt)}</td><td>${runResult(run)}</td><td>${mark}</td></tr>`;
  };
  return `<table class="recent-runs">${runs.map(row).join('')}</table>`;
}

/** The runs with a new one first, keeping no more than `limit`. */
export function addRecentRun(
  runs: readonly RecentRun[],
  run: RecentRun,
  limit: number,
): RecentRun[] {
  return [run, ...runs].slice(0, limit);
}

/** The server's recent runs with their times moved onto this device's clock. */
export function onLocalClock(answer: RecentRunsAnswer, localNowMs: number): RecentRun[] {
  const offset = localNowMs - answer.now;
  return answer.runs.map((run) => ({ ...run, endedAt: run.endedAt + offset }));
}
