import { describe, expect, it } from 'vitest';
import type { BoardAnswer, BoardEntry } from '../../shared/protocol';
import { boardHtml, escapeHtml } from './board';

const entry = (place: number, name: string, timeSeconds: number, you = false): BoardEntry => ({
  place,
  name,
  timeSeconds,
  you,
  splits: null,
});

const unescape = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

/** The text of each row as the player reads it: its cells joined by " | ". */
function rows(html: string): string[] {
  return (html.match(/<tr[^>]*>.*?<\/tr>/gs) ?? []).map((row) =>
    [...row.matchAll(/<td[^>]*>(.*?)<\/td>/gs)]
      .map(([, cell]) => unescape(cell.replace(/<[^>]*>/g, '')))
      .join(' | '),
  );
}

describe('boardHtml', () => {
  it('lists the top times, fastest first, with places, names and times', () => {
    const board: BoardAnswer = {
      top: [entry(1, 'Sam', 50.5), entry(2, 'Alex', 61.237)],
      you: null,
    };
    expect(rows(boardHtml(board))).toEqual(['1 | Sam | 0:50.50', '2 | Alex | 1:01.23']);
  });

  it('marks the player’s own entry', () => {
    const you = entry(2, 'Alex', 61, true);
    const html = boardHtml({ top: [entry(1, 'Sam', 50), you], you });
    const marked = html.match(/<tr class="you">.*?<\/tr>/gs) ?? [];
    expect(marked).toHaveLength(1);
    expect(marked[0]).toContain('Alex');
  });

  it('adds the player below the top when they are further down', () => {
    const top = Array.from({ length: 10 }, (_, i) => entry(i + 1, `P${i + 1}`, 50 + i));
    const you = entry(12, 'Alex', 70, true);
    const lines = rows(boardHtml({ top, you }));
    expect(lines).toHaveLength(12);
    expect(lines[10]).toBe('⋯');
    expect(lines[11]).toBe('12 | Alex | 1:10.00');
  });

  it('says so when nobody has a time yet', () => {
    expect(boardHtml({ top: [], you: null })).toContain('No times yet');
  });

  it('shows names as text, never as page code', () => {
    const name = '<img src=x onerror=alert(1)>';
    const html = boardHtml({ top: [entry(1, name, 50)], you: null });
    expect(html).not.toContain('<img');
    expect(rows(html)[0]).toBe(`1 | ${name} | 0:50.00`);
  });
});

describe('escapeHtml', () => {
  it('escapes the characters that mean something in HTML', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
