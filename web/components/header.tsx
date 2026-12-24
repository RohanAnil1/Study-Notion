import Link from 'next/link';
import { cookies } from 'next/headers';
import { signOut } from '@/app/actions';
import { NavLink } from './nav-link';
import { ThemeToggle } from './theme-toggle';
import styles from './header.module.css';

export async function Header({ name, email, due }: { name: string; email: string; due: number }) {
  const dark = (await cookies()).get('theme')?.value === 'dark';
  return (
    <header className={styles.bar} data-no-print>
      <Link href="/" className={styles.logo}>Study-Notion</Link>
      <nav aria-label="Main" className={styles.nav}>
        <NavLink href="/">Home</NavLink>
        <NavLink href="/library">Library</NavLink>
        <NavLink href="/review">Review{due > 0 && ` (${due})`}</NavLink>
        <span className={styles.phoneOnly}><NavLink href="/import">Import</NavLink></span>
      </nav>
      <Link href="/import" className={styles.import}>Import a playlist</Link>
      <ThemeToggle dark={dark} />
      <button type="button" className={styles.account} popoverTarget="account-menu">{name}</button>
      <div id="account-menu" popover="auto" className={styles.menu}>
        <p><b>{name}</b></p>
        <p className="muted">{email}</p>
        <p><Link href="/account">Account and AI keys</Link></p>
        <form action={signOut}>
          <button className="button">Sign out</button>
        </form>
      </div>
    </header>
  );
}
