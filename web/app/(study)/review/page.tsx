import type { Metadata } from 'next';
import { CardReview } from '@/components/card-review';
import styles from '@/components/review.module.css';
import { getCardsForToday } from '@/lib/session';

export const metadata: Metadata = { title: 'Review' };

export default async function ReviewPage() {
  return (
    <div className={styles.page}>
      <h1>Cards for today</h1>
      <div className={styles.body}><CardReview cards={await getCardsForToday()} /></div>
    </div>
  );
}
