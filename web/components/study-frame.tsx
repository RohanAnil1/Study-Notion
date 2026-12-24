import { getCardsForToday, requireUser } from '@/lib/session';
import { Header } from './header';
import { RememberTimeZone } from './remember-time-zone';

/** What surrounds every page for a signed-in learner. */
export async function StudyFrame({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const due = (await getCardsForToday()).length;
  return (
    <>
      <a href="#main" className="visually-hidden skip-link">Skip to the page</a>
      <Header name={user.name} email={user.email} due={due} />
      <main id="main">{children}</main>
      <RememberTimeZone />
    </>
  );
}
