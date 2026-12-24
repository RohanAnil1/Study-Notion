'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { remember } from '@/lib/remember';
import { clock, describeSitting, hoursText, type Item } from '@/lib/study';
import { GuideGrid } from './guide-grid';
import { TimeChoice, choice } from './time-choice';
import styles from './course-guide.module.css';

type Props = {
  id: number;
  title: string;
  colour: number;
  items: Item[];
  next: Item | null;
  minutes: number;
  /** What else is waiting, shown beside the time choice. */
  aside: React.ReactNode;
  /** Where to go once this course is finished. */
  onward: { href: string; label: string } | null;
  /** The days between the first and last lecture of a finished course. */
  took: string;
};

export function CourseGuide({ id, title, colour, items, next, minutes: initial, aside, onward, took }: Props) {
  const [minutes, setMinutes] = useState(initial);
  const [chosen, setChosen] = useState(false); // the effect plays only once a time is picked
  const fit = useMemo(() => (next ? describeSitting(items, next, minutes) : null), [items, next, minutes]);

  const watched = items.filter((i) => i.watched).length;
  const left = items.reduce((sum, i) => sum + (i.watched ? 0 : i.seconds), 0);
  const unknown = items.filter((i) => !i.watched && !i.seconds).length;

  function choose(value: number) {
    setMinutes(value);
    setChosen(true);
    remember('sitting', String(value));
  }

  return (
    <div data-colour={colour}>
      <section className={styles.top}>
        <div className={styles.next}>
          <span className={styles.number} aria-hidden="true">{next ? next.number : items.length}</span>
          <div>
            {next ? (
              <>
                <h1><span className="visually-hidden">Lecture {next.number}: </span>{next.title}</h1>
                <p className="muted figures">
                  {watched ? 'Next' : 'First'} in {title}{next.seconds ? `, ${clock(next.seconds)} long` : ''}.{' '}
                  You have watched {watched} of {items.length} lectures, with {hoursText(left)} to go
                  {unknown ? `, plus ${unknown} of unknown length` : ''}.
                </p>
                <p className={styles.actions}>
                  <Link href={`/lecture/${next.id}`} className="button primary">Play lecture {next.number}</Link>
                  <Link href={`/course/${id}`} className="button">Open course</Link>
                </p>
              </>
            ) : (
              <>
                <h1>You reached the end of {title}</h1>
                <p className="muted figures">
                  All {items.length} lectures, {hoursText(items.reduce((sum, i) => sum + i.seconds, 0))} of video, watched {took}.
                </p>
                <p className={styles.actions}>
                  <Link href={`/course/${id}/certificate`} className="button primary">See your certificate</Link>
                  <Link href={onward?.href ?? '/import'} className="button">{onward?.label ?? 'Import another playlist'}</Link>
                </p>
              </>
            )}
          </div>
        </div>

        {fit && (
          <div>
            <TimeChoice minutes={minutes} onChoose={choose} />
            <p className={`figures ${styles.fit}`} aria-live="polite"><b>{fit.headline}</b> {fit.detail}</p>
          </div>
        )}
        {aside}
      </section>

      <GuideGrid
        id="guide-title"
        title={<Link href={`/course/${id}`}>{title}</Link>}
        items={items}
        className={chosen ? styles.chosen : ''}
        legend={[
          { state: 'watched', label: 'Watched' },
          ...(next ? [{ state: 'upNext' as const, label: 'Next' }, ...(fit?.ids.length ? [{ state: 'fits' as const, label: `Fits in ${choice(minutes)}` }] : []), { state: 'todo' as const, label: 'To go' }] : []),
        ]}
        look={(item) => {
          const order = fit?.ids.indexOf(item.id) ?? -1;
          if (item.watched) return { state: 'watched', says: 'watched' };
          if (item.id === next?.id) return { state: 'upNext', says: 'next' };
          return order >= 0 ? { state: 'fits', says: 'fits in this sitting', order } : { state: 'todo', says: 'to go' };
        }}
      />
    </div>
  );
}
