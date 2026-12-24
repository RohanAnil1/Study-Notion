import { COURSE_COLOURS, hourRows, hoursText, type Item } from '@/lib/study';
import styles from './course-listing.module.css';

type Props = { id: number; title: React.ReactNode; items: Item[]; details?: React.ReactNode; children: React.ReactNode };

/** A course drawn small: a row per hour, a block per lecture. Rows get thinner in very long courses. */
export function CourseShape({ items }: { items: Item[] }) {
  const rows = hourRows(items);
  const gap = rows.length > 16 ? 1 : 2;
  const height = Math.min(10, Math.max(2, Math.floor(200 / rows.length) - gap));
  return (
    <div className={styles.strip} style={{ gap }} aria-hidden="true">
      {rows.map((row, hour) => (
        <div key={hour} style={{ height }}>{row.map((p) => <i key={p.item.id} className={p.item.watched ? undefined : styles.left} style={{ width: `${p.width}%` }} />)}</div>
      ))}
    </div>
  );
}

/** One course in a list, with its shape: a row per hour, a block per lecture. */
export function CourseListing({ id, title, items, details, children }: Props) {
  return (
    <article data-colour={id % COURSE_COLOURS} className={styles.course}>
      <div>
        <h3>{title}</h3>
        <p className="muted figures">{items.length} {items.length === 1 ? 'lecture' : 'lectures'}, {hoursText(items.reduce((sum, i) => sum + i.seconds, 0))}{details}</p>
        <div className={styles.actions}>{children}</div>
      </div>
      <CourseShape items={items} />
    </article>
  );
}
