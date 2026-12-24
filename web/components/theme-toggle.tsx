'use client';

import { useState } from 'react';
import { remember } from '@/lib/remember';
import styles from './header.module.css';

export function ThemeToggle({ dark: initial }: { dark: boolean }) {
  const [dark, setDark] = useState(initial);
  function toggle() {
    const theme = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    remember('theme', theme);
    setDark(!dark);
  }
  return (
    <button type="button" className={styles.icon} onClick={toggle} aria-pressed={dark} aria-label="Dark theme" title="Dark theme">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark
          ? <><circle cx="10" cy="10" r="3.5" /><path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6 16 16M16 4l-1.4 1.4M5.4 14.6 4 16" /></>
          : <path d="M17 11.8A7.5 7.5 0 0 1 8.2 3 7.5 7.5 0 1 0 17 11.8Z" />}
      </svg>
    </button>
  );
}
