import type { Metadata } from 'next';
import Form from 'next/form';
import Link from 'next/link';
import { leave, start } from '@/app/actions';
import { ReviewForm } from '@/components/course-forms';
import { GuideGrid, type Look } from '@/components/guide-grid';
import { MomentLink } from '@/components/moment-link';
import { SubmitButton } from '@/components/submit-button';
import { mayReview, type CoursePage as Course } from '@/lib/catalog';
import { getKnowledge, type Level } from '@/lib/practice/mastery';
import { getTimeZone } from '@/lib/session';
import { COURSE_COLOURS, clock, hoursText, nextItem, tidyTitle, type Item } from '@/lib/study';
import { findMoments } from '@/lib/tutor/context';
import { loadCourse, type CourseParams } from './load';
import styles from './course.module.css';

type Props = CourseParams & { searchParams: Promise<{ view?: string; find?: string | string[] }> };

export const maxDuration = 300; // starting a course also gets its first lectures read, after the page is sent

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await loadCourse(props)).course.title };
}

export default async function CoursePage(props: Props) {
  const { user, course } = await loadCourse(props);
  const asked = await props.searchParams;
  const find = String(asked.find ?? '').trim().slice(0, 200);
  const next = nextItem(course.items, course.lastWatchedId);
  const watched = course.items.filter((i) => i.watched).length;
  const length = hoursText(course.items.reduce((sum, i) => sum + i.seconds, 0));
  const rating = course.reviews.length ? course.reviews.reduce((sum, r) => sum + r.rating, 0) / course.reviews.length : null;

  return (
    <div data-colour={course.id % COURSE_COLOURS}>
      <header className={styles.top}>
        <div>
          <h1>{course.title}</h1>
          <p className="muted figures">
            {course.items.length} lectures, {length}. {course.enrolled ? `You have watched ${watched}. ` : ''}
            {course.mine ? (course.isPublished ? 'You share this in the library. ' : 'Private to you. ') : course.ownerName ? `Shared by ${course.ownerName}. ` : ''}
            {rating !== null && `Rated ${rating.toFixed(1)} of 5 by ${course.reviews.length}.`}
          </p>
          {course.description && <Description text={course.description} />}
        </div>
        <div className={styles.actions}>
          {!course.enrolled && <form action={start.bind(null, course.id)}><SubmitButton className="button primary" busy="Starting…">Start this course</SubmitButton></form>}
          {course.enrolled && next && <Link href={`/lecture/${next.id}`} className="button primary">Play lecture {next.number}</Link>}
          {course.enrolled && !next && course.items.length > 0 && <Link href={`/course/${course.id}/certificate`} className="button primary">Certificate</Link>}
          {course.mine && <Link href={`/course/${course.id}/settings`} className="button">Edit course</Link>}
        </div>
      </header>

      {course.enrolled && <Finder userId={user.id} courseId={course.id} find={find} />}

      {course.enrolled ? (
        <Views userId={user.id} course={course} next={next} view={asked.view === 'knowledge' ? 'knowledge' : 'progress'} />
      ) : (
        <GuideGrid id="grid" title="Every lecture" items={course.items} linked={false} legend={[]} look={() => ({ state: 'todo', says: '' })} />
      )}

      {course.isPublished && <Reviews userId={user.id} course={course} />}
      {course.enrolled && (
        <form action={leave.bind(null, course.id)} className={styles.leave}>
          <SubmitButton busy="Removing…">Take off my list</SubmitButton>
          <span className="muted">Your progress is kept in case you come back.</span>
        </form>
      )}
    </div>
  );
}

function Description({ text }: { text: string }) {
  if (text.length <= 240) return <p className={styles.description}>{text}</p>;
  return <details className={styles.description}><summary>About this course</summary><p>{text}</p></details>;
}

/** Finds where something was said in any lecture read so far. Uses no AI. */
async function Finder({ userId, courseId, find }: { userId: string; courseId: number; find: string }) {
  const moments = find ? await findMoments(userId, courseId, find, { limit: 12 }) : [];
  return (
    <section className={styles.finder} aria-label="Find a moment">
      <Form action={`/course/${courseId}`} role="search">
        <label htmlFor="find">Find where something was explained</label>
        <input id="find" type="search" name="find" className="field" defaultValue={find} placeholder="A few words or a question" required />
        <SubmitButton busy="Looking…">Find</SubmitButton>
      </Form>
      {find && (moments.length ? (
        <ol className="figures">
          {moments.map((m) => (
            <li key={`${m.lectureId}-${m.start}`}>
              <Link href={`/lecture/${m.lectureId}?t=${m.start}`} prefetch={false}>
                <b>Lecture {m.number}, {clock(m.start)}</b><span className="muted">{tidyTitle(m.title)}</span><span>{m.text}</span>
              </Link>
            </li>
          ))}
        </ol>
      ) : <p>Nobody says that in the lectures read so far. Lectures are read shortly before you get to them.</p>)}
    </section>
  );
}

const LEVELS: Record<Level, string> = { strong: 'Known well', fair: 'Getting there', weak: 'Needs work', none: 'Not practised' };

async function Views({ userId, course, next, view }: { userId: string; course: Course; next: Item | null; view: 'progress' | 'knowledge' }) {
  const tabs = (
    <nav className={styles.views} aria-label="Course views">
      <Link href={`/course/${course.id}`} aria-current={view === 'progress' ? 'page' : undefined}>What you’ve watched</Link>
      <Link href={`/course/${course.id}?view=knowledge`} aria-current={view === 'knowledge' ? 'page' : undefined}>What you know</Link>
    </nav>
  );
  if (view === 'progress') {
    return (
      <>
        {tabs}
        <GuideGrid
          id="grid" title="Every lecture" items={course.items}
          legend={[{ state: 'watched', label: 'Watched' }, ...(next ? [{ state: 'upNext' as const, label: 'Next' }, { state: 'todo' as const, label: 'To go' }] : [])]}
          look={(item): Look => (item.watched ? { state: 'watched', says: 'watched' } : item.id === next?.id ? { state: 'upNext', says: 'next' } : { state: 'todo', says: 'to go' })}
        />
      </>
    );
  }

  const knowledge = await getKnowledge(userId, course.id);
  const lectures = [...knowledge.values()];
  const weakest = lectures.flatMap((l) => l.topics).filter((t) => t.level === 'weak' || t.level === 'fair').sort((a, b) => a.score! - b.score!).slice(0, 6);
  return (
    <>
      {tabs}
      <section className={styles.weakest}>
        {weakest.length ? (
          <>
            <h2>Worth another look</h2>
            <ul>
              {weakest.map((t) => (
                <li key={t.id}>
                  <span><b>{t.name}</b><br /><span className="muted">{LEVELS[t.level]}</span></span>
                  <MomentLink lectureId={t.lectureId} lectureNumber={t.lectureNumber} start={t.start} />
                </li>
              ))}
            </ul>
            <Link href={`/practice?course=${course.id}`} className="button">Practise these</Link>
          </>
        ) : (
          <p>
            {lectures.some((l) => l.level === 'strong')
              ? 'Nothing needs work right now. Topics fade over time, so check back in a week or two.'
              : 'Take a lecture’s quiz or review its cards, and this map fills in with what you know and what needs work.'}
          </p>
        )}
      </section>
      <GuideGrid
        id="grid" title="What you know" items={course.items}
        legend={(['strong', 'fair', 'weak', 'none'] as const).map((state) => ({ state, label: LEVELS[state] }))}
        look={(item): Look => { const state = knowledge.get(item.id)?.level ?? 'none'; return { state, says: LEVELS[state].toLowerCase() }; }}
      />
    </>
  );
}

async function Reviews({ userId, course }: { userId: string; course: Course }) {
  const when = new Intl.DateTimeFormat('en-GB', { timeZone: await getTimeZone(), day: 'numeric', month: 'long', year: 'numeric' });
  const mine = course.reviews.find((r) => r.userId === userId) ?? null;
  const allowed = mayReview(course);
  if (!allowed && !course.reviews.length) return null;
  return (
    <section className={styles.reviews} aria-labelledby="reviews">
      <h2 id="reviews">Reviews</h2>
      {allowed && <ReviewForm key={mine?.createdAt.getTime()} courseId={course.id} mine={mine} />}
      <ul>
        {course.reviews.map((r) => (
          <li key={r.userId}>
            <p><b>{r.name}</b> rated it {r.rating} of 5 <span className="muted">on {when.format(r.createdAt)}</span></p>
            {r.body && <p>{r.body}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
