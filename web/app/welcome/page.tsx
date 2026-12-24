import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { confirmAdult } from '@/app/actions';
import { PlainFrame } from '@/components/plain-frame';
import { SubmitButton } from '@/components/submit-button';
import { getUser } from '@/lib/session';
import styles from '../plain.module.css';

export const metadata: Metadata = { title: 'Before you start' };

export default async function Welcome() {
  const user = await getUser();
  if (!user) redirect('/sign-in');
  if (user.adultConfirmedAt) redirect('/');
  return (
    <PlainFrame>
      <h1>Before you start</h1>
      <p>
        Google’s Gemini and Groq power the study tools. Questions you ask are sent to them, and Google may use what it
        receives to improve its products. Please don’t include private details in your questions.
      </p>
      <form action={confirmAdult} className={styles.adult}>
        <label><input type="checkbox" name="adult" required /> I am 18 or older</label>
        <SubmitButton className="button primary" busy="Saving…">Start studying</SubmitButton>
      </form>
    </PlainFrame>
  );
}
