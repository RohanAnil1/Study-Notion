import type { Metadata } from 'next';
import { PlainFrame } from '@/components/plain-frame';
import styles from './privacy.module.css';

export const metadata: Metadata = { title: 'Privacy' };

export default function PrivacyPage() {
  const contact = process.env.CONTACT_EMAIL;
  return (
    <PlainFrame><div className={styles.page}>
      <h1>Privacy</h1>

      <h2>What is kept</h2>
      <ul>
        <li>Your name, email address and picture from Google, to sign you in.</li>
        <li>Your courses, how far you are in each video, quiz answers, card reviews and questions to the tutor.</li>
        <li>Your own AI keys, if you add them. They are encrypted and used only for your requests.</li>
      </ul>
      <p>There is no advertising and no tracking. The cookies keep you signed in and remember your theme, time zone and usual sitting.</p>

      <h2>Who else handles it</h2>
      <ul>
        <li><b>YouTube</b> plays the videos and provides playlist details through YouTube API Services. Your use of them falls under the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a> and the <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.</li>
        <li><b>Google Gemini</b> reads public lecture videos to write their text. If Groq is busy, it may also answer a question to the tutor or mark an answer. On its free plan, Google may use what is sent to improve its products, so don’t put anything private in a question.</li>
        <li><b>Groq</b> answers tutor questions, writes quizzes, marks answers and turns voice recordings into text. Recordings are not kept by this app.</li>
        <li><b>Vercel</b> and <b>Neon</b> run the site and store its data.</li>
      </ul>

      <h2>Who can see it</h2>
      <p>Only you, with two exceptions: a course you share shows your name, and so does a review you post.</p>

      <h2>Your choices</h2>
      <p>You can remove your keys or delete your account in Account. Deleting it removes everything listed above straight away. A course that other learners are studying stays for them, without your name. You can also remove this app’s access in your <a href="https://security.google.com/settings/security/permissions">Google security settings</a>.</p>
      <p>You must be 18 or over to use Study-Notion.{contact && <> Questions: <a href={`mailto:${contact}`}>{contact}</a>.</>}</p>
    </div></PlainFrame>
  );
}
