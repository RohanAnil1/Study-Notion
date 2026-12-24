'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { reviewCard } from '@/app/actions';
import type { CardGrade, DueCard } from '@/lib/practice/cards';
import { MomentLink } from './moment-link';
import styles from './review.module.css';

const LABELS: { grade: CardGrade; label: string }[] = [
  { grade: 'again', label: 'Forgot' }, { grade: 'hard', label: 'Hard' }, { grade: 'good', label: 'Good' }, { grade: 'easy', label: 'Easy' },
];
const inDays = (n: number) => (n === 1 ? 'tomorrow' : n < 60 ? `${n} days` : `${Math.round(n / 30)} months`);

export function CardReview({ cards: due }: { cards: DueCard[] }) {
  const router = useRouter();
  const [cards] = useState(due); // stays as it was when the sitting began
  const [queue, setQueue] = useState(cards);
  const [repeats, setRepeats] = useState<ReadonlySet<number>>(new Set()); // forgotten earlier in this sitting
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState('');
  const front = useRef<HTMLHeadingElement>(null);
  const good = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  const card = queue[0];
  const done = cards.length - new Set(queue.map((c) => c.id)).size;

  useEffect(() => { if (moved.current) front.current?.focus(); }, [queue]);
  useEffect(() => { if (shown) good.current?.focus(); }, [shown]);

  function grade(value: CardGrade) {
    if (!card || !shown) return;
    moved.current = true;
    const rest = queue.slice(1);
    const before = { queue, repeats };
    setProblem('');
    setShown(false);
    setQueue(value === 'again' ? [...rest, card] : rest);
    if (value === 'again') setRepeats(new Set([...repeats, card.id]));
    if (repeats.has(card.id)) return; // its first grade today already set the schedule
    void reviewCard(card.id, value).catch(() => false).then((saved) => {
      if (saved) {
        if (value !== 'again' && !rest.length) router.refresh(); // the count in the bar
        return;
      }
      setQueue(before.queue);
      setRepeats(before.repeats);
      setProblem('That grade wasn’t saved. Check your connection and grade the card again.');
    });
  }

  if (!cards.length) {
    return (
      <div className={styles.done}>
        <p>None are due. Finish a lecture and its cards show up here, then each one comes back around the time you’re likely to forget it.</p>
        <p><Link href="/practice" className="button">Practise weak topics</Link></p>
      </div>
    );
  }
  if (!card) {
    return (
      <div className={styles.done}>
        <h2 ref={front} tabIndex={-1}>{cards.length === 1 ? 'That was today’s card' : `All ${cards.length} cards done`}</h2>
        <p>Each one comes back around the time you’re likely to forget it.</p>
        <p><Link href="/practice" className="button primary">Practise weak topics</Link></p>
      </div>
    );
  }

  return (
    <div
      className={styles.review}
      onKeyDown={(e) => {
        const chosen = LABELS[Number(e.key) - 1];
        if (shown && chosen && !e.ctrlKey && !e.metaKey && !e.altKey) grade(chosen.grade);
      }}
    >
      <progress max={cards.length} value={done} aria-label="Cards done" />
      <p className="muted figures">{cards.length - done} to go{repeats.has(card.id) ? '. You forgot this one earlier' : card.isNew ? '. New card' : ''}</p>
      <article className={styles.card}>
        <h2 ref={front} tabIndex={-1}>{card.front}</h2>
        <p className="muted">Lecture {card.lectureNumber}, {card.lectureTitle}</p>
        <div aria-live="polite">
          {shown && <div className={styles.back}><p>{card.back}</p><MomentLink lectureId={card.lectureId} start={card.start} /></div>}
        </div>
      </article>
      {problem && <p role="alert" className="notice bad">{problem}</p>}
      {shown ? (
        <div className={styles.grades} role="group" aria-label="How well did you remember it?">
          {LABELS.map(({ grade: g, label }) => (
            <button key={g} ref={g === 'good' ? good : undefined} type="button" className="button" onClick={() => grade(g)}>
              <b>{label}</b><span className="figures">{g === 'again' ? 'again today' : inDays(card.days[g])}</span>
            </button>
          ))}
        </div>
      ) : (
        <button type="button" className={`button primary ${styles.show}`} onClick={() => setShown(true)}>Show the answer</button>
      )}
    </div>
  );
}
