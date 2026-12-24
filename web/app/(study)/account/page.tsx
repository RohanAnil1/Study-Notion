import type { Metadata } from 'next';
import { removeKey } from '@/app/actions';
import { DeleteAccount, KeyForm } from '@/components/account-forms';
import { SubmitButton } from '@/components/submit-button';
import { listKeys, type Provider } from '@/lib/ai/keys';
import { LIMITS, usedToday } from '@/lib/ai/usage';
import type { AiKind } from '@/lib/db/schema';
import { requireUser } from '@/lib/session';
import styles from './account.module.css';

export const metadata: Metadata = { title: 'Account' };

const KINDS: { kind: AiKind; label: string }[] = [
  { kind: 'tutor', label: 'Tutor questions' },
  { kind: 'practice', label: 'New quizzes and spoken answers' },
  { kind: 'speech', label: 'Voice messages' },
];
const PROVIDERS: { provider: Provider; name: string; what: string; where: string; link: string }[] = [
  { provider: 'groq', name: 'Groq', what: 'Answers questions, makes quizzes and listens to your voice. Your own key removes the daily limits above.', where: 'console.groq.com', link: 'https://console.groq.com/keys' },
  { provider: 'gemini', name: 'Gemini', what: 'Reads lectures from their videos. With your own key, your lectures don’t wait for the site’s daily limit.', where: 'aistudio.google.com', link: 'https://aistudio.google.com/apikey' },
];

export default async function AccountPage() {
  const user = await requireUser();
  const [keys, used] = await Promise.all([listKeys(user.id), usedToday(user.id)]);
  const ownGroq = keys.some((k) => k.provider === 'groq');

  return (
    <div className={styles.page}>
      <h1>Account</h1>
      <p className="muted">{user.name}, {user.email}</p>

      <section>
        <h2>Today’s AI allowance</h2>
        {ownGroq ? <p>You use your own Groq key, so this site doesn’t limit you. Groq’s own limits still apply.</p> : (
          <dl className={`figures ${styles.allowance}`}>
            {KINDS.map(({ kind, label }) => (
              <div key={kind}><dt>{label}</dt><dd>{Math.max(0, LIMITS[kind].learner - (used[kind] ?? 0))} of {LIMITS[kind].learner} left</dd></div>
            ))}
          </dl>
        )}
      </section>

      <section>
        <h2>Your own AI keys</h2>
        <p>Optional and free. Keys are encrypted, never shown again, and used only for your own requests.</p>
        {PROVIDERS.map((p) => {
          const saved = keys.find((k) => k.provider === p.provider);
          return (
            <div key={p.provider} className={styles.key}>
              <h3>{p.name}</h3>
              <p className="muted">{p.what}</p>
              {saved ? (
                <form action={removeKey.bind(null, p.provider)} className={styles.saved}>
                  <p>Key ending <b>{saved.lastFour}</b></p>
                  <SubmitButton busy="Removing…">Remove {p.name} key</SubmitButton>
                </form>
              ) : (
                <KeyForm provider={p.provider} name={p.name}>
                  Get one at <a href={p.link} target="_blank" rel="noreferrer">{p.where}</a>.
                </KeyForm>
              )}
            </div>
          );
        })}
      </section>

      <section>
        <h2>Delete account</h2>
        <p>Removes your account, courses, progress, cards, questions and keys. This can’t be undone. Courses other learners are studying stay for them, without your name.</p>
        <DeleteAccount />
      </section>
    </div>
  );
}
