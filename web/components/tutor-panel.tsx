'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { forgetTutor } from '@/app/actions';
import type { Exchange } from '@/lib/tutor/history';
import { usePlayer } from './player';
import { TalkButton } from './talk-button';
import { TutorText } from './tutor-text';
import { useRecorder } from './use-recorder';
import { useSpeech } from './use-speech';
import styles from './panel.module.css';

const STARTERS = ['Explain what was just said', 'Give me a small example', 'Where else in the course is this used?'];

const OUT = 'You’ve used today’s tutor questions. You get more tomorrow, or add your own free Groq key in Account to keep going now.';

type Shown = Exchange & { state?: 'arriving' | 'cut-off' };
type Props = { lectureId: number; saved: Exchange[]; left: number | null };

export function TutorPanel({ lectureId, saved, left: leftAtStart }: Props) {
  const player = usePlayer();
  const [shown, setShown] = useState<Shown[]>(saved);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState('');
  const [limited, setLimited] = useState(false); // today's voice messages are used up; typing still works
  const [left, setLeft] = useState(leftAtStart);
  const [refused, setRefused] = useState(''); // why no more questions are taken today
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const [hearing, setHearing] = useState(false);
  const speech = useSpeech();
  const recorder = useRecorder((audio) => void askAloud(audio));

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); // returns a promise in newer browsers, which an effect must not
  }, [shown.length]);

  async function askAloud(audio: Blob) {
    setHearing(true);
    setProblem('');
    const form = new FormData();
    form.set('lectureId', String(lectureId));
    form.set('audio', audio, 'speech');
    try {
      const response = await fetch('/api/speech', { method: 'POST', body: form });
      const reply = (await response.json().catch(() => null)) as { text?: string; message?: string } | null;
      setHearing(false);
      setLimited(response.status === 429);
      if (response.ok && reply?.text) await ask(reply.text, true);
      else setProblem(reply?.message ?? 'Your voice message wasn’t understood. Please try again.');
    } catch {
      setHearing(false);
      setLimited(false);
      setProblem('You seem to be offline. Try again when you’re connected.');
    }
  }

  async function ask(question: string, aloud = false) {
    question = question.trim();
    if (!question || busy) return;
    const id = -Date.now(); // until the saved one is loaded
    const change = (set: Partial<Shown>) => setShown((all) => all.map((e) => (e.id === id ? { ...e, ...set } : e)));
    setBusy(true);
    setLimited(false);
    setProblem('');
    setDraft('');
    setShown((all) => [...all, { id, question, answer: '', state: 'arriving' }]);
    const abort = (request.current = new AbortController());
    let answer = '';
    try {
      const response = await fetch('/api/tutor', {
        method: 'POST', signal: abort.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lectureId, question, time: player.time() }),
      });
      if (!response.ok || !response.body) {
        const reply = (await response.json().catch(() => null)) as { message?: string } | null;
        if (response.status === 429) setRefused(reply?.message ?? OUT);
        throw new Error(reply?.message ?? 'The tutor didn’t answer. Please try again.');
      }
      setLeft((n) => (n === null ? null : Math.max(0, n - 1)));
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += value;
        change({ answer });
      }
      change({ state: undefined });
      if (aloud) speech.speak(String(id), answer);
    } catch (error) {
      if (answer) change({ state: 'cut-off' });
      else {
        // Nothing arrived: give the question back so it can be sent again
        setShown((all) => all.filter((e) => e.id !== id));
        if (!abort.signal.aborted) setProblem(error instanceof TypeError ? 'You seem to be offline. Your question is still here.' : (error as Error).message);
        setDraft((now) => now || question);
      }
    } finally {
      setBusy(false);
      request.current = null;
    }
  }

  const limit = refused || (left === 0 && !busy ? OUT : '');
  const clear = shown.length > 0 && !busy && (
    <button type="button" className={styles.link} onClick={() => { setShown([]); void forgetTutor(lectureId); }}>Clear</button>
  );

  return (
    <>
      <div ref={scroller} className={styles.scroll} tabIndex={0} role="log" aria-label="Questions and answers" aria-busy={busy}>
        {shown.length === 0 && (
          <div className={styles.empty}>
            <h2>Ask about this lecture</h2>
            <p>The tutor has read everything said in it. Answers link to the minute, so you can check them in the video.</p>
          </div>
        )}
        {shown.map((e) => (
          <article key={e.id} className={styles.exchange}>
            <p className={styles.asked}><span className="visually-hidden">You asked: </span>{e.question}</p>
            {e.answer ? <div className={styles.answer}><TutorText>{e.answer}</TutorText></div> : <p className={styles.thinking}>Looking through the lecture…</p>}
            {e.answer && !e.state && (
              <button type="button" className={styles.link} onClick={() => (speech.speaking === String(e.id) ? speech.stop() : speech.speak(String(e.id), e.answer))}>
                {speech.speaking === String(e.id) ? 'Stop reading' : 'Read aloud'}
              </button>
            )}
            {e.state === 'cut-off' && <p className={styles.thinking}>The answer was cut off. Ask again to get the rest.</p>}
          </article>
        ))}
      </div>
      {limit ? (
        <div className={styles.ask}>
          <div role="alert" className={`notice ${styles.limit}`}><p>{limit}</p><p>You can keep watching, and saved quizzes still work.</p></div>
          {draft.trim() && <p className="muted">Not sent: “{draft.trim()}”</p>}
          <div className={styles.under}><Link href="/account" className="button">Add your own key</Link>{clear}</div>
        </div>
      ) : (
      <form className={styles.ask} onSubmit={(e) => { e.preventDefault(); void ask(draft); }}>
        {(problem || recorder.problem) && <p role="alert" className={problem && limited ? 'notice' : 'notice bad'}>{problem || recorder.problem}</p>}
        <div className={styles.quick}>
          {(shown.length ? STARTERS.slice(0, 1) : STARTERS).map((s) => <button key={s} type="button" disabled={busy} onClick={() => void ask(s)}>{s}</button>)}
        </div>
        <div className={styles.row}>
          <textarea
            className="field" rows={1} maxLength={1000} value={draft} aria-label="Your question" placeholder="Ask a question"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              void ask(draft);
            }}
          />
          {busy
            ? <button type="button" className="button" onClick={() => request.current?.abort()}>Stop</button>
            : draft.trim()
              ? <button className="button primary">Ask</button>
              : <TalkButton recorder={recorder} busy={hearing} label="Hold to ask aloud" onStart={() => { speech.stop(); player.pause(); }} />}
        </div>
        <div className={styles.under}>
          <span role="status">{recorder.state === 'recording' ? 'Listening. Let go or press again to send.' : hearing ? 'Writing down what you said…' : left === null ? 'Using your own Groq key' : <>{left} left today. <Link href="/account">Get more</Link></>}</span>
          {clear}
        </div>
      </form>
      )}
    </>
  );
}
