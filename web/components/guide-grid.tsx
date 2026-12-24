import Link from 'next/link';
import { clock, hourRows, type Item, type Piece } from '@/lib/study';
import styles from './course-guide.module.css';
import { PastHours } from './past-hours';

/** How one lecture looks on the grid. `says` puts the same thing into words for screen readers. */
export type Look = { state: 'watched' | 'upNext' | 'fits' | 'todo' | 'strong' | 'fair' | 'weak' | 'none'; says: string; order?: number };

type Props = { id: string; title: React.ReactNode; items: Item[]; legend: { state: Look['state']; label: string }[]; look(item: Item): Look; className?: string; /** False where lectures can't be opened yet. */ linked?: boolean };

/** A course drawn as a programme guide: one row is one hour, each lecture is as wide as it is long. */
export function GuideGrid({ id, title, items, legend, look, className = '', linked = true }: Props) {
  const rows = hourRows(items);
  // A lecture that crosses the hour has two pieces. The wider one carries its title and is the one to click.
  const main = new Map<number, Piece>();
  for (const piece of rows.flat()) if (piece.width > (main.get(piece.item.id)?.width ?? 0)) main.set(piece.item.id, piece);

  // Full hours of watched lectures at the start. A finished course has no "past": the whole filled grid is the point.
  const open = rows.findIndex((row) => row.some((p) => main.get(p.item.id) === p && look(p.item).state !== 'watched'));
  const past = Math.max(open, 0);
  const pastLectures = rows.slice(0, past).flat().filter((p) => main.get(p.item.id) === p).length;
  const drawn = rows.map((row, hour) => (
    <div key={hour} className={styles.row} data-hour={hour + 1}>
      <h3 id={`${id}-hour-${hour + 1}`}>Hour {hour + 1}</h3>
      <ol className={styles.lane} aria-labelledby={`${id}-hour-${hour + 1}`}>
        {row.map((piece) => {
          const { item, left, width, starts } = piece;
          const isMain = main.get(item.id) === piece;
          const { state, says, order = 0 } = look(item);
          const length = item.seconds ? clock(item.seconds) : 'length not known';
          const style = { '--left': `${left}%`, '--width': `${width}%`, '--length': `${Math.min(item.seconds / 36, 100)}%`, '--order': order } as React.CSSProperties;
          return (
            <li key={item.id} className={`${styles.block} ${isMain ? '' : styles.part}`} style={style} aria-hidden={!isMain}>
              <Block href={linked ? `/lecture/${item.id}` : null} className={styles[state]!} isMain={isMain} title={`${item.number}. ${item.title} (${length})`}>
                {isMain && <span className="visually-hidden">Lecture </span>}
                <b>{item.number}</b>{' '}
                <span className={styles.name}>{isMain ? item.title : starts ? '' : 'continued'}</span>
                {isMain && <span className="visually-hidden">, {length}{says && `, ${says}`}</span>}
                <span className={`figures ${styles.length}`} aria-hidden="true">{item.seconds ? clock(item.seconds) : ''}</span>
              </Block>
            </li>
          );
        })}
      </ol>
    </div>
  ));

  return (
    <section className={`${styles.guide} ${className}`} aria-labelledby={id}>
      <div className={styles.heading}>
        <h2 id={id}>{title}</h2>
        <ul className={styles.key}>
          {legend.map((l) => <li key={l.state}><i className={styles[l.state]} />{l.label}</li>)}
        </ul>
      </div>
      <div className={styles.axis} aria-hidden="true">
        {[0, 10, 20, 30, 40, 50, 60].map((m) => <i key={m} style={{ left: `${(m / 60) * 100}%` }}>{m}</i>)}
      </div>
      {past > 0 && (
        <PastHours label={`${past === 1 ? 'Hour 1' : `Hours 1 to ${past}`}, ${pastLectures} ${pastLectures === 1 ? 'lecture' : 'lectures'} watched`}>
          {drawn.slice(0, past)}
        </PastHours>
      )}
      {drawn.slice(past)}
    </section>
  );
}

type BlockProps = { href: string | null; className: string; isMain: boolean; title: string; children: React.ReactNode };

function Block({ href, className, isMain, title, children }: BlockProps) {
  if (!href) return <div className={className} title={title}>{children}</div>;
  return <Link href={href} prefetch={false} className={className} title={title} tabIndex={isMain ? undefined : -1}>{children}</Link>;
}
