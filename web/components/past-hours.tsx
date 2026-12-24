'use client';

import { useState } from 'react';
import styles from './course-guide.module.css';

/** The hours already watched. On a phone they fold into one row, so the next lecture is close to the top. */
export function PastHours({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.past} data-open={open}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m3 5.5 5 5 5-5" /></svg>
      </button>
      {children}
    </div>
  );
}
