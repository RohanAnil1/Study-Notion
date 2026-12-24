'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { addTranscript } from '@/app/actions';
import { SubmitButton } from './submit-button';
import styles from './panel.module.css';

export type TextState = 'working' | 'waiting' | 'failed' | 'off';

const SAY: Record<TextState, { title: string; text: string }> = {
  working: { title: 'Reading this lecture', text: 'Gemini is listening to the video. A short lecture takes under a minute, a long one a few minutes. You can keep watching.' },
  waiting: { title: 'The tutor isn’t ready for this lecture yet', text: 'It needs the lecture’s text first. That usually arrives soon, or tomorrow on a busy day. You can watch now.' },
  failed: { title: 'This lecture couldn’t be read', text: '' },
  off: { title: 'Automatic reading is off', text: 'This site has no Gemini key yet. You can add your own in Account, or add the lecture’s text here.' },
};

/** Stands in for the other study tools until the lecture has its text. */
export function TextLater({ title, state }: { title: string; state: TextState }) {
  const coming = state === 'working' || state === 'waiting';
  return (
    <div className={`${styles.scroll} ${styles.empty}`}>
      <h2>{title}</h2>
      <p>{coming ? 'It opens here once the lecture’s text has arrived. You can watch now.' : 'It needs the lecture’s text, which couldn’t be read automatically. You can add it in the Tutor tab.'}</p>
    </div>
  );
}

/** Shown while a lecture has no text. Checks until it's ready, and offers a way to add the text by hand. */
export function TextNeeded({ lectureId, state, problem }: { lectureId: number; state: TextState; problem: string | null }) {
  const router = useRouter();
  const [result, action] = useActionState(addTranscript.bind(null, lectureId), null);
  const [text, setText] = useState('');
  const waiting = state === 'working' || state === 'waiting';

  useEffect(() => {
    if (!waiting) return;
    const began = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      const reply = await fetch(`/api/transcript?lecture=${lectureId}`).then((r) => (r.ok ? r.json() : null), () => null) as { status: string } | null;
      if (reply && reply.status !== state) return router.refresh();
      if (Date.now() - began < 15 * 60_000) timer = setTimeout(check, Date.now() - began < 60_000 ? 3000 : 10_000);
    }
    timer = setTimeout(check, 2000);
    return () => clearTimeout(timer);
  }, [lectureId, router, state, waiting]);

  return (
    <div className={`${styles.scroll} ${styles.empty}`}>
      <div role="status" className={styles.empty}>
        <h2>{SAY[state].title}</h2>
        <p>{state === 'failed' ? (problem ?? 'Something went wrong while reading it.') : SAY[state].text}</p>
      </div>
      <details open={!waiting}>
        <summary className={styles.link}>Add the text yourself</summary>
        <form action={action} className={styles.paste}>
          <p className="muted">On YouTube, open the video’s description, choose “Show transcript”, and copy it with its times. An .srt or .vtt file works too. Only you will see it.</p>
          {result && <p role="alert" className="notice bad">{result.message}</p>}
          <label>Transcript<textarea name="text" className="field" required value={text} onChange={(e) => setText(e.target.value)} placeholder={'0:00\nHello, and welcome…'} /></label>
          <label>Or choose a file<input type="file" accept=".srt,.vtt,.txt" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setText(await file.text()); }} /></label>
          <SubmitButton busy="Saving…">Save text</SubmitButton>
        </form>
      </details>
    </div>
  );
}
