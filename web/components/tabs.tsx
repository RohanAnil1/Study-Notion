'use client';

import { useId, useRef, useState } from 'react';
import styles from './panel.module.css';

export type Tab = { key: string; label: string; content: React.ReactNode };

/** Tabs with arrow-key movement. Hidden panels stay alive, so an answer keeps arriving while another tab is open. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const [open, setOpen] = useState(tabs[0]!.key);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const id = useId();

  function onKeyDown(event: React.KeyboardEvent) {
    const at = tabs.findIndex((t) => t.key === open);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const { key } = tabs[(to + tabs.length) % tabs.length]!;
    setOpen(key);
    buttons.current.get(key)?.focus();
  }

  return (
    <section className={styles.panel} aria-label={label}>
      <div role="tablist" aria-label={label} className={styles.tabs} onKeyDown={onKeyDown}>
        {tabs.map((t) => (
          <button
            key={t.key} type="button" role="tab" id={`${id}-${t.key}-tab`} aria-controls={`${id}-${t.key}`}
            aria-selected={t.key === open} tabIndex={t.key === open ? 0 : -1} onClick={() => setOpen(t.key)}
            ref={(element) => { if (element) buttons.current.set(t.key, element); else buttons.current.delete(t.key); }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" id={`${id}-${t.key}`} aria-labelledby={`${id}-${t.key}-tab`} hidden={t.key !== open} className={styles.body}>
          {t.content}
        </div>
      ))}
    </section>
  );
}
