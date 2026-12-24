import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAuth } from './auth.ts';
import { getDueCards } from './practice/cards.ts';

export const getUser = cache(async () => {
  const auth = await getAuth();
  const found = await auth.api.getSession({ headers: await headers() });
  return found?.user ?? null;
});

/** The signed-in learner. Sends everyone else to sign in, or to the age check. */
export async function requireUser() {
  const user = await getUser();
  if (!user) redirect('/sign-in');
  if (!user.adultConfirmedAt) redirect('/welcome');
  return user;
}

/** Cards the learner should review today. Read once per page, for the bar and the page itself. */
export const getCardsForToday = cache(async () => getDueCards((await requireUser()).id, await getTimeZone()));

/** The learner's time zone, saved by their browser on an earlier visit. */
export async function getTimeZone(): Promise<string> {
  const zone = decodeURIComponent((await cookies()).get('tz')?.value ?? 'UTC');
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}
