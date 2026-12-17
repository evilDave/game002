import type { BoardAnswer, BoardEntry } from '../../shared/protocol';
import { TEXTS } from '../config/texts';
import { formatTime } from './formatTime';

/** Makes text safe to put in HTML: names come from other players. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The leaderboard as an HTML table: the top times, then the player's own if further down. */
export function boardHtml(board: BoardAnswer): string {
  if (board.top.length === 0) return `<p class="board-empty">${TEXTS.noTimes}</p>`;
  const row = (e: BoardEntry) =>
    `<tr${e.you ? ' class="you"' : ''}><td>${e.place}</td><td>${escapeHtml(e.name)}</td><td>${formatTime(e.timeSeconds)}</td></tr>`;
  const rows = board.top.map(row);
  if (board.you && !board.top.some((e) => e.you)) {
    rows.push('<tr class="gap"><td colspan="3">⋯</td></tr>', row(board.you));
  }
  return `<table class="board">${rows.join('')}</table>`;
}
