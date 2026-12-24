import type { Metadata } from 'next';
import Form from 'next/form';
import Link from 'next/link';
import { start } from '@/app/actions';
import { CourseListing } from '@/components/course-listing';
import { SubmitButton } from '@/components/submit-button';
import { searchCourses, usedCategories } from '@/lib/catalog';
import { getGuides } from '@/lib/courses';
import { requireUser } from '@/lib/session';
import { nextItem } from '@/lib/study';
import styles from './library.module.css';

export const metadata: Metadata = { title: 'Library' };
export const maxDuration = 300; // starting a course also gets its first lectures read, after the page is sent

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; category?: string | string[] }> }) {
  const user = await requireUser();
  const asked = await searchParams;
  const q = String(asked.q ?? '').slice(0, 100);
  const category = String(asked.category ?? '').slice(0, 100);
  const [guides, found, categories] = await Promise.all([getGuides(user.id), searchCourses(user.id, { q, category }), usedCategories()]);
  const filtered = Boolean(q || category);
  const link = (c: string) => `/library?${new URLSearchParams({ ...(q && { q }), ...(c && { category: c }) })}`;

  return (
    <div className={styles.page}>
      <h1>Library</h1>

      <section aria-labelledby="yours">
        <h2 id="yours">Your courses</h2>
        {guides.length === 0 && <p>None yet. <Link href="/import">Import a playlist</Link>, or start one below.</p>}
        {guides.map((g) => {
          const next = nextItem(g.items, g.lastWatchedId);
          const watched = g.items.filter((i) => i.watched).length;
          return (
            <CourseListing key={g.id} id={g.id} title={<Link href={`/course/${g.id}`}>{g.title}</Link>} items={g.items} details={`. ${next ? `${watched} watched` : 'Finished'}`}>
              {next ? <Link href={`/lecture/${next.id}`} className="button primary">Play lecture {next.number}</Link> : <Link href={`/course/${g.id}/certificate`} className="button">Certificate</Link>}
            </CourseListing>
          );
        })}
      </section>

      <section aria-labelledby="published">
        <h2 id="published">Shared by other learners</h2>
        <Form action="/library" className={styles.search} role="search">
          {category && <input type="hidden" name="category" value={category} />}
          <input type="search" name="q" className="field" defaultValue={q} placeholder="Search courses and lectures" aria-label="Search courses and lectures" />
          <SubmitButton busy="Searching…">Search</SubmitButton>
        </Form>
        {categories.length > 1 && (
          <nav className={styles.categories} aria-label="Categories">
            {['', ...categories].map((c) => <Link key={c} href={link(c)} aria-current={c === category ? 'true' : undefined}>{c || 'All'}</Link>)}
          </nav>
        )}
        {found.length === 0 && (
          <p>{filtered ? <>Nothing matches. <Link href="/library">Show everything</Link>.</> : 'No other courses are shared right now.'}</p>
        )}
        {found.map((c) => (
          <CourseListing
            key={c.id} id={c.id} title={<Link href={`/course/${c.id}`}>{c.title}</Link>} items={c.items}
            details={`${c.ownerName ? `. Shared by ${c.ownerName}` : ''}${c.rating === null ? '' : `. Rated ${c.rating.toFixed(1)} of 5 by ${c.reviews}`}`}
          >
            <form action={start.bind(null, c.id)}><SubmitButton className="button primary" busy="Starting…">Start this course</SubmitButton></form>
          </CourseListing>
        ))}
      </section>
    </div>
  );
}
