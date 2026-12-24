'use client';

import Link from 'next/link';
import { clock } from '@/lib/study';
import { usePlayerOf } from './player';
import styles from './panel.module.css';

type Props = { lectureId: number; start: number; lectureNumber?: number };

/** Goes to a moment in a lecture. Moves the video if it's on this page, otherwise opens the lecture there. */
export function MomentLink({ lectureId, start, lectureNumber }: Props) {
  const player = usePlayerOf(lectureId);
  if (player) return <button type="button" className={`${styles.time} ${styles.moment}`} onClick={() => player.seek(start)}>Rewatch {clock(start)}</button>;
  return (
    <Link href={`/lecture/${lectureId}?t=${start}`} className={`${styles.time} ${styles.moment}`} prefetch={false}>
      Rewatch {lectureNumber ? `lecture ${lectureNumber}, ` : ''}{clock(start)}
    </Link>
  );
}
