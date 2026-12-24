/** Working out when a learner will finish, from the days and minutes they plan to study. */

export const PLAN_MINUTES = [15, 30, 45, 60, 90, 120];
export const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first; 0 is Sunday
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayName = (day: number) => DAY_NAMES[day]!;

export type Plan = { days: number[]; minutes: number };

/** Today as YYYY-MM-DD in the learner's time zone. */
export function today(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
}

/** The study day on which the last minute is watched, as YYYY-MM-DD. Null when nothing is left or no day is picked. */
export function finishDate(secondsLeft: number, plan: Plan, from: string): string | null {
  if (secondsLeft <= 0 || !plan.days.length || plan.minutes <= 0) return null;
  let sittings = Math.ceil(secondsLeft / (plan.minutes * 60));
  const day = new Date(`${from}T00:00:00Z`);
  const step = () => day.setUTCDate(day.getUTCDate() + 1);

  const wholeWeeks = Math.floor((sittings - 1) / plan.days.length);
  sittings -= wholeWeeks * plan.days.length;
  day.setUTCDate(day.getUTCDate() + wholeWeeks * 7);
  for (;;) {
    if (plan.days.includes(day.getUTCDay()) && --sittings === 0) return day.toISOString().slice(0, 10);
    step();
  }
}

/** '2027-02-14' -> '14 February', with the year when it isn't this one. */
export function dateText(date: string, from: string): string {
  const year = date.slice(0, 4) === from.slice(0, 4) ? undefined : 'numeric';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year }).format(new Date(`${date}T00:00:00Z`));
}
