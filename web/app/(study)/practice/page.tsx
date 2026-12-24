import type { Metadata } from 'next';
import Link from 'next/link';
import { QuizRunner } from '@/components/quiz-runner';
import styles from '@/components/review.module.css';
import { pickPractice } from '@/lib/practice/quiz';
import { requireUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Practise weak topics' };

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const user = await requireUser();
  const course = Number((await searchParams).course);
  const questions = await pickPractice(user.id, { courseId: Number.isSafeInteger(course) && course > 0 ? course : undefined });
  return (
    <div className={styles.page}>
      <h1>{questions.length ? 'Practise weak topics' : 'Nothing to practise right now'}</h1>
      <p className="muted">
        {questions.length
          ? 'Questions you missed or haven’t tried come first.'
          : 'Questions come from lectures you’ve finished, once their quiz is made. Ones you just got right rest for a day.'}
      </p>
      <div className={styles.body}>
        {questions.length ? <QuizRunner key={questions[0]!.id} questions={questions} after={<Link href="/review">Review cards</Link>} /> : <Link href="/" className="button">Back to your course</Link>}
      </div>
    </div>
  );
}
