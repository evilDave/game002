/** When the track crew visits: at an hour of the day in a time zone. */
export interface VisitTime {
  /** 0 to 23. */
  hour: number;
  /** An IANA time zone, such as Europe/London. */
  timeZone: string;
}

/** The first visit time after `now`, milliseconds since 1970. */
export function nextCrewVisit(now: number, visit: VisitTime): number {
  const today = localDate(now, visit.timeZone);
  for (let days = 0; days < 3; days++) {
    const date = new Date(Date.UTC(today.year, today.month - 1, today.day + days));
    const time = zonedTime(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
      visit.hour,
      visit.timeZone,
    );
    if (time > now) return time;
  }
  throw new Error('No visit time found');
}

/** How many visit times passed after `last` up to `now`, at most `limit`. */
export function visitsMissed(last: number, now: number, visit: VisitTime, limit: number): number {
  let count = 0;
  for (let time = nextCrewVisit(last, visit); time <= now && count < limit; count++) {
    time = nextCrewVisit(time, visit);
  }
  return count;
}

/** When the crew visits, and how many visits a picture may catch up on at once. */
export interface CrewTimes {
  visitHour: number;
  visitTimeZone: string;
  maxCatchUpVisits: number;
}

/**
 * How many visits a picture kept in the browser has to catch up on: those missed since the last
 * one, or one if the crew has never been, so marks laid before the crew existed come down at once.
 */
export function crewVisitsDue(last: number | undefined, now: number, times: CrewTimes): number {
  if (last === undefined) return 1;
  const visit = { hour: times.visitHour, timeZone: times.visitTimeZone };
  return visitsMissed(last, now, visit, times.maxCatchUpVisits);
}

/** The date in a time zone at an instant. */
function localDate(at: number, timeZone: string): { year: number; month: number; day: number } {
  const parts = partsAt(at, timeZone);
  return { year: parts.year, month: parts.month, day: parts.day };
}

/** The instant that is `hour`:00 on a date in a time zone. */
function zonedTime(year: number, month: number, day: number, hour: number, timeZone: string) {
  const wall = Date.UTC(year, month - 1, day, hour);
  // The zone's offset from UTC at about that time, then again at the guess, for the clock changes.
  let guess = wall - offsetAt(wall, timeZone);
  guess = wall - offsetAt(guess, timeZone);
  return guess;
}

/** How far a time zone's clocks are ahead of UTC at an instant, milliseconds. */
function offsetAt(at: number, timeZone: string): number {
  const p = partsAt(at, timeZone);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return wall - Math.floor(at / 1000) * 1000;
}

function partsAt(at: number, timeZone: string) {
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const parts: Record<string, number> = {};
  for (const part of format.formatToParts(at)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return parts as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
}
