'use client';

import { useRef } from 'react';
import type { useRecorder } from './use-recorder';
import styles from './voice.module.css';

type Props = { recorder: ReturnType<typeof useRecorder>; busy: boolean; label: string; onStart?: () => void; wide?: boolean };

/** Hold to talk, or press once to start and again to stop. Works the same from the keyboard. */
export function TalkButton({ recorder, busy, label, onStart, wide = false }: Props) {
  const pressedAt = useRef(0);
  const startedByPress = useRef(false);
  const active = recorder.state !== 'idle';

  function begin() {
    onStart?.();
    void recorder.start();
  }

  return (
    <button
      type="button"
      className={`button ${styles.talk} ${wide ? styles.wide : ''} ${active ? styles.on : ''}`}
      disabled={busy}
      aria-pressed={active}
      aria-label={wide ? undefined : active ? 'Stop and send' : label}
      title={wide ? undefined : active ? 'Stop and send' : label}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        pressedAt.current = Date.now();
        startedByPress.current = !active;
        if (!active) begin();
      }}
      onPointerUp={() => { if (startedByPress.current && Date.now() - pressedAt.current > 400) recorder.stop(); }}
      onPointerCancel={() => { if (startedByPress.current) recorder.stop(); }}
      onClick={(e) => {
        const fromKeyboard = e.detail === 0;
        if (fromKeyboard) { if (active) recorder.stop(); else begin(); }
        else if (!startedByPress.current) recorder.stop(); // a second press ends it
      }}
      onContextMenu={(e) => e.preventDefault()} // a long press on a phone
    >
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        {active ? <rect x="5" y="5" width="10" height="10" fill="currentColor" /> : <path d="M10 2.5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0V5A2.5 2.5 0 0 1 10 2.5ZM4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v3" />}
      </svg>
      {wide && <span>{busy ? 'Listening back…' : recorder.state === 'starting' ? 'Opening the microphone…' : active ? 'Stop and send' : label}</span>}
    </button>
  );
}
