import { describe, expect, it } from 'vitest';
import { crewVisitsDue, nextCrewVisit, visitsMissed } from './crew';

const visit = { hour: 4, timeZone: 'Europe/London' };
const at = (iso: string) => Date.parse(iso);

describe('nextCrewVisit', () => {
  it('is 04:00 the same day before then', () => {
    expect(nextCrewVisit(at('2026-12-19T01:30:00Z'), visit)).toBe(at('2026-12-19T04:00:00Z'));
  });

  it('is 04:00 the next day after then', () => {
    expect(nextCrewVisit(at('2026-12-19T19:00:00Z'), visit)).toBe(at('2026-12-20T04:00:00Z'));
  });

  it('is the next day exactly at the visit time', () => {
    expect(nextCrewVisit(at('2026-12-19T04:00:00Z'), visit)).toBe(at('2026-12-20T04:00:00Z'));
  });

  it('keeps to UK time in summer, an hour ahead of UTC', () => {
    expect(nextCrewVisit(at('2026-07-01T12:00:00Z'), visit)).toBe(at('2026-07-02T03:00:00Z'));
  });

  it('crosses the change to summer time', () => {
    // Clocks go forward at 01:00 UTC on 29 March 2026.
    expect(nextCrewVisit(at('2026-03-28T12:00:00Z'), visit)).toBe(at('2026-03-29T03:00:00Z'));
  });

  it('crosses the change back to winter time', () => {
    // Clocks go back at 01:00 UTC on 25 October 2026.
    expect(nextCrewVisit(at('2026-10-24T12:00:00Z'), visit)).toBe(at('2026-10-25T04:00:00Z'));
  });
});

describe('visitsMissed', () => {
  it('counts the visit times passed since the last visit', () => {
    expect(visitsMissed(at('2026-12-16T12:00:00Z'), at('2026-12-19T12:00:00Z'), visit, 8)).toBe(3);
  });

  it('is none within the same day before the visit time', () => {
    expect(visitsMissed(at('2026-12-19T05:00:00Z'), at('2026-12-19T23:00:00Z'), visit, 8)).toBe(0);
  });

  it('stops at the most it may catch up on', () => {
    expect(visitsMissed(at('2026-01-01T12:00:00Z'), at('2026-12-19T12:00:00Z'), visit, 8)).toBe(8);
  });
});

describe('crewVisitsDue', () => {
  const settings = { visitHour: 4, visitTimeZone: 'Europe/London', maxCatchUpVisits: 8 };

  it('is one the first time, so marks from before the crew come down at once', () => {
    expect(crewVisitsDue(undefined, at('2026-12-19T12:00:00Z'), settings)).toBe(1);
  });

  it('is the visits missed since the last one', () => {
    expect(crewVisitsDue(at('2026-12-17T12:00:00Z'), at('2026-12-19T12:00:00Z'), settings)).toBe(2);
  });
});
