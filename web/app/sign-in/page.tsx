import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { signInAsTestUser, signInWithGoogle } from '@/app/actions';
import Link from 'next/link';
import { PlainFrame } from '@/components/plain-frame';
import { SubmitButton } from '@/components/submit-button';
import { googleSignIn, testSignIn } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getUser } from '@/lib/session';
import { TEST_USERS } from '@/lib/test-users';
import styles from '../plain.module.css';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignIn() {
  if (await getUser()) redirect('/');
  const known = testSignIn ? await (await getDb()).query.user.findMany({ columns: { email: true } }) : [];
  const testers = TEST_USERS.filter((t) => known.some((k) => k.email === t.email)); // some may have been deleted
  return (
    <PlainFrame>
      <h1>Sign in to Study-Notion</h1>
      <p>Study-Notion turns a long YouTube playlist into a course. It keeps your place, shows what fits in the time you have, and how much is left.</p>
      {googleSignIn ? (
        <form action={signInWithGoogle}>
          <SubmitButton className="button primary" busy="Opening Google…">Continue with Google</SubmitButton>
        </form>
      ) : (
        !testSignIn && <p role="status">Sign-in isn’t available right now. Please try again later.</p>
      )}
      <p className="muted">For people aged 18 and over. <Link href="/privacy">Privacy</Link></p>
      {testSignIn && (
        <section className={styles.tests} aria-labelledby="tests">
          <h2 id="tests">Test accounts, on this computer only</h2>
          <form action={signInAsTestUser}>
            {testers.map((u) => (
              <button key={u.key} name="key" value={u.key}>
                <b>{u.name}</b><span className="muted">{u.about}</span>
              </button>
            ))}
          </form>
          {testers.length < TEST_USERS.length && <p className="muted">To bring back the missing ones, stop the server and run: npm run db:seed -- --reset. This erases everything saved on this computer.</p>}
        </section>
      )}
    </PlainFrame>
  );
}
