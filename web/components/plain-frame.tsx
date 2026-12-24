import Link from 'next/link';
import styles from './plain-frame.module.css';

/** What surrounds pages outside the study app: sign-in, privacy, and pages that are missing or broke. */
export function PlainFrame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className={styles.bar}><Link href="/">Study-Notion</Link></header>
      <main className={styles.page}>{children}</main>
    </>
  );
}
