import Link from 'next/link';
import { signInWithGoogle } from '@/app/actions';
import course from '@/app/demo-course.json';
import { googleSignIn } from '@/lib/auth';
import type { Item } from '@/lib/study';
import { DemoGuide } from './demo-guide';
import styles from './public-home.module.css';
import { SubmitButton } from './submit-button';

const WATCHED = 31; // where the example learner is
const items: Item[] = (course as [string, number][]).map(([title, seconds], i) => ({ id: i + 1, number: i + 1, title, seconds, watched: i < WATCHED }));

const SITTING = [
  { at: '0:00', title: 'Press play where you stopped', text: 'The video opens at the second you left it. Tell it you have 45 minutes and the lectures that fit light up.' },
  { at: '0:12', title: 'Ask what that meant', text: 'The tutor sits beside the video and has read what was said in it. Type or talk. Each point links to the minute, so you can hear it for yourself.' },
  { at: '0:33', title: 'See if it stuck', text: 'A short quiz written from the lecture you just watched. Pick an answer, or say it in your own words and have it marked.' },
  { at: '0:41', title: 'Go over older cards', text: 'Every finished lecture leaves a few cards. Each one comes back around the time you’re likely to forget it.' },
];

function Start({ children }: { children: string }) {
  if (!googleSignIn) return <Link href="/sign-in" className={styles.start}>{children}</Link>;
  return <form action={signInWithGoogle}><SubmitButton className={styles.start} busy="Opening Google…">{children}</SubmitButton></form>;
}

export function PublicHome() {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <nav aria-label="Main">
          <span className={styles.logo}>Study-Notion</span>
          <Link href="/sign-in">Sign in</Link>
        </nav>
        <div className={styles.pitch}>
          <h1>Finish the playlist you started</h1>
          <div>
            <p>Paste a YouTube playlist and it becomes a course that keeps your place, fits the time you have, and helps you remember what you watched.</p>
            <Start>Start with your playlist</Start>
          </div>
        </div>
      </header>

      <main>
        <DemoGuide items={items} />
        <p className={styles.credit}>
          <span className={styles.wide}>A real course, drawn to scale: each block is a lecture, each row an hour.</span>
          <span className={styles.narrow}>A real course, up to hour 6 of 15. The line under each lecture shows its length.</span>
          {' '}The playlist is by <a href="https://www.youtube.com/@BroCodez" rel="noreferrer">Bro Code</a> on YouTube.
        </p>

        <section className={styles.sitting} aria-labelledby="sitting">
          <h2 id="sitting">What 45 minutes looks like</h2>
          <ol>
            {SITTING.map((s) => (
              <li key={s.at}><span className="figures">{s.at}</span><h3>{s.title}</h3><p>{s.text}</p></li>
            ))}
          </ol>
        </section>

        <section className={styles.end} aria-labelledby="end">
          <h2 id="end">Bring your own playlist</h2>
          <div>
            <p>Any public playlist works, from a ten-video intro to a 300-lecture degree course. It stays private to you unless you share it.</p>
            <p>The tutor and quizzes are written by AI and can be wrong, so they point to the minute in the video where you can check. For people aged 18 and over.</p>
            <Start>Start with your playlist</Start>
          </div>
        </section>
      </main>
      <footer className={styles.footer}><Link href="/privacy">Privacy</Link></footer>
    </div>
  );
}
