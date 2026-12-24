/**
 * Works out what a learner should watch next and what fits in one sitting.
 * Plain functions with no database access. Lengths are in seconds; 0 means not known.
 */

export const SITTINGS = [15, 30, 45, 60] as const; // minutes offered on Home
export const DEFAULT_SITTING = 45;
export const HOUR = 3600;
const UNKNOWN_WIDTH = 300; // grid space given to a lecture of unknown length
export const COURSE_COLOURS = 5; // defined in app/globals.css as [data-colour="0"] to "4"

/** One lecture as the guide sees it. */
export type Item = {
  id: number;
  number: number;
  title: string;
  seconds: number;
  watched: boolean;
};

/** A slice of a lecture on one hour row. `left` and `width` are percentages of the hour. */
export type Piece = { item: Item; left: number; width: number; starts: boolean };

/** Drop the emoji that video titles end with; keep the title if nothing else is left. */
export function tidyTitle(title: string): string {
  const tidy = title.replace(/[\s\p{Extended_Pictographic}\p{So}\p{Sk}\p{Mn}\p{Cf}]+$/u, '');
  return tidy || title;
}

/** 638 -> '10:38', 3725 -> '1:02:05'. */
export function clock(seconds: number): string {
  const s = Math.floor(seconds || 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(s / HOUR);
  const minutes = Math.floor((s % HOUR) / 60);
  return hours ? `${hours}:${pad(minutes)}:${pad(s % 60)}` : `${minutes}:${pad(s % 60)}`;
}

/** 36603 -> '10 h 11 min'. Rounds up so it never promises less than is left. */
export function hoursText(seconds: number): string {
  const total = Math.ceil(seconds / 60);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} min`;
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
}

/** The first unwatched lecture after the last one watched, else the first one skipped. */
export function nextItem(items: Item[], lastWatchedId?: number | null): Item | null {
  const start = items.findIndex((i) => i.id === lastWatchedId) + 1;
  return [...items.slice(start), ...items.slice(0, start)].find((i) => !i.watched) ?? null;
}

/** Unwatched lectures from `first` onwards that fit in `minutes`, in order. */
export function sitting(items: Item[], first: Item, minutes: number): Item[] {
  let room = minutes * 60;
  const chosen: Item[] = [];
  for (const item of items.slice(first.number - 1)) {
    if (item.watched) continue;
    if (!item.seconds || item.seconds > room) break;
    chosen.push(item);
    room -= item.seconds;
  }
  return chosen;
}

/** Lay lectures end to end on rows of one hour, splitting any that cross the hour. */
export function hourRows(items: Item[]): Piece[][] {
  const rows: Piece[][] = [];
  let at = 0;
  for (const item of items) {
    let left = item.seconds || UNKNOWN_WIDTH;
    let starts = true;
    while (left > 0) {
      const offset = at % HOUR;
      const width = Math.min(left, HOUR - offset);
      (rows[Math.floor(at / HOUR)] ??= []).push({
        item,
        left: (offset / HOUR) * 100,
        width: (width / HOUR) * 100,
        starts,
      });
      at += width;
      left -= width;
      starts = false;
    }
  }
  return rows;
}

export type Fit = { ids: number[]; headline: string; detail: string };

/** What one time choice gets you, in words. */
export function describeSitting(items: Item[], first: Item, minutes: number): Fit {
  const chosen = sitting(items, first, minutes);
  const [start] = chosen;
  const end = chosen.at(-1);
  if (!start || !end) {
    return first.seconds
      ? { ids: [], headline: `Lecture ${first.number} is longer than that.`, detail: `It runs ${clock(first.seconds)}. Watch part of it now, and it picks up where you stop.` }
      : { ids: [], headline: `Lecture ${first.number} has no listed length.`, detail: "We can't tell whether it fits." };
  }

  let headline: string;
  if (chosen.length === 1) headline = `Lecture ${start.number} fits.`;
  else if (end.number - start.number + 1 === chosen.length)
    headline = `Lectures ${start.number} to ${end.number} fit.`;
  else headline = `${chosen.length} lectures fit, from ${start.number} to ${end.number}.`;

  const done = items.filter((i) => i.watched).length + chosen.length;
  const outcome = done === items.length ? 'finishes the course' : `takes you to ${done} of ${items.length}`;
  const total = chosen.reduce((sum, i) => sum + i.seconds, 0);
  return {
    ids: chosen.map((i) => i.id),
    headline,
    detail: `That is ${clock(total)} of video and ${outcome}.`,
  };
}

/** When the learner last studied, by their own calendar. After a month it is a plain date, not a count of days missed. */
export function daysAgo(then: Date, now: Date, timeZone = 'UTC'): string {
  const day = (d: Date) => Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone }).format(d));
  const days = Math.round((day(now) - day(then)) / 86_400_000);
  if (days > 30) {
    const year = then.getUTCFullYear() === now.getUTCFullYear() ? undefined : 'numeric';
    return new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'long', year }).format(then);
  }
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}
