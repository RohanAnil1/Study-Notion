import { cookies } from 'next/headers';
import Link from 'next/link';
import { start } from '@/app/actions';
import { CourseGuide } from '@/components/course-guide';
import { CourseListing } from '@/components/course-listing';
import { PlanForm } from '@/components/plan-form';
import { PlaylistForm } from '@/components/playlist-form';
import { SubmitButton } from '@/components/submit-button';
import aside from '@/components/aside.module.css';
import { getGuides, getSuggestions, type Suggestion } from '@/lib/courses';
import { today } from '@/lib/plan';
import { getCardsForToday, getTimeZone, requireUser } from '@/lib/session';
import { COURSE_COLOURS, DEFAULT_SITTING, SITTINGS, daysAgo, nextItem } from '@/lib/study';
import styles from './home.module.css';

/** Home for someone who is signed in. */
export async function Home({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const user = await requireUser();
  const guides = (await getGuides(user.id)).map((g) => ({ ...g, next: nextItem(g.items, g.lastWatchedId) }));
  if (!guides.length) return <FirstCourse suggestions={await getSuggestions(user.id)} />;

  // The course asked for, else the most recent one still in progress, else the most recent
  const asked = Number((await searchParams).course);
  const guide = guides.find((g) => g.id === asked) ?? guides.find((g) => g.next) ?? guides[0]!;
  const others = guides.filter((g) => g !== guide);
  const onward = others.find((g) => g.next);

  const saved = Number((await cookies()).get('sitting')?.value);
  const minutes = SITTINGS.find((s) => s === saved) ?? DEFAULT_SITTING;
  const timeZone = await getTimeZone();
  const due = (await getCardsForToday()).length;
  const day = new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'long' });

  return (
    <CourseGuide
      key={guide.id}
      id={guide.id}
      title={guide.title}
      colour={guide.id % COURSE_COLOURS}
      items={guide.items}
      next={guide.next}
      minutes={minutes}
      onward={onward ? { href: `/?course=${onward.id}`, label: `Continue ${onward.title}` } : null}
      took={guide.finished ? day.formatRange(...guide.finished) : ''}
      aside={(guide.next || others.length > 0 || due > 0) && (
          <div className={aside.aside}>
            <h2>{others.length > 0 || due > 0 ? 'Also waiting' : 'Your pace'}</h2>
            <ul className="figures">
              {guide.next && (
                <li className={aside.plan}>
                  <PlanForm
                    courseId={guide.id}
                    plan={guide.plan}
                    secondsLeft={guide.items.reduce((sum, i) => sum + (i.watched ? 0 : i.seconds), 0)}
                    today={today(timeZone)}
                  />
                </li>
              )}
              {due > 0 && <li><Link href="/review">Cards for today</Link><b>{due}</b></li>}
              {others.map((g) => (
                <li key={g.id}>
                  <Link href={`/?course=${g.id}`}>{g.title}</Link>
                  <b>{g.items.filter((i) => i.watched).length} of {g.items.length}</b>
                </li>
              ))}
              {guide.lastStudiedAt && (
                <li><span>Last sitting</span><b>{daysAgo(guide.lastStudiedAt, new Date(), timeZone)}</b></li>
              )}
            </ul>
          </div>
      )}
    />
  );
}

function FirstCourse({ suggestions }: { suggestions: Suggestion[] }) {
  return (
    <div className={styles.first}>
      <h1>Start with your playlist</h1>
      <p>Paste the link of any YouTube playlist you want to finish. It becomes a course only you can see.</p>
      <PlaylistForm />
      {suggestions.length > 0 && (
        <>
          <h2>Or start one of these</h2>
          <p className="muted">Each block is one lecture, drawn as wide as it is long. One row is one hour.</p>
        </>
      )}
      {suggestions.map((s) => (
        <CourseListing key={s.id} id={s.id} title={<Link href={`/course/${s.id}`}>{s.title}</Link>} items={s.items}>
          <form action={start.bind(null, s.id)}>
            <SubmitButton busy="Starting…">Start this course</SubmitButton>
          </form>
        </CourseListing>
      ))}
    </div>
  );
}
