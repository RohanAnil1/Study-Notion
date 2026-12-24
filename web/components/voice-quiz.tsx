'use client';

import { useEffect, useRef, useState } from 'react';
import type { QuizQuestion } from '@/lib/practice/quiz';
import type { SpokenMark, Verdict } from '@/lib/voice/grade';
import { MomentLink } from './moment-link';
import { TalkButton } from './talk-button';
import { useRecorder } from './use-recorder';
import { useSpeech } from './use-speech';
import styles from './voice.module.css';

/** On a phone the result lands below the fold, so bring it into view as it appears. */
const showWhole = (element: HTMLElement | null) => { element?.scrollIntoView({ block: 'nearest' }); }; // braces: a ref must not return anything

type Result = SpokenMark & { said: string };
const VERDICTS: Record<Verdict, { label: string; className?: string; mark: string }> = {
  right: { label: 'Right', className: styles.rightMark, mark: 'm3 10.5 4 4.5 10-11' },
  partly: { label: 'Partly right', mark: 'M3 10h14' },
  wrong: { label: 'Not quite', className: styles.wrongMark, mark: 'm4 4 12 12M16 4 4 16' },
};

/** The app asks aloud, the learner answers in their own words, and the answer is marked. */
export function VoiceQuiz({ questions, onLeave }: { questions: QuizQuestion[]; onLeave(): void }) {
  const [at, setAt] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [limited, setLimited] = useState(false); // today's answers are used up, which isn't a fault
  const { speaking, speak, stop } = useSpeech();
  const heading = useRef<HTMLHeadingElement>(null);
  const question = questions[at];
  const result = results[at];

  const recorder = useRecorder((audio) => void send({ audio }));

  useEffect(() => {
    heading.current?.focus();
    if (question) speak('question', question.prompt);
  }, [question, speak]);

  async function send(given: { audio: Blob } | { text: string }) {
    if (!question || busy) return;
    setBusy(true);
    setProblem('');
    const form = new FormData();
    form.set('questionId', String(question.id));
    if ('audio' in given) form.set('audio', given.audio, 'speech');
    else form.set('text', given.text);
    try {
      const response = await fetch('/api/spoken-answer', { method: 'POST', body: form });
      const reply = (await response.json().catch(() => null)) as (Result & { message?: string }) | null;
      setLimited(response.status === 429);
      if (!response.ok || !reply) setProblem(reply?.message ?? 'Your answer wasn’t marked. Please try again.');
      else {
        setResults((all) => [...all, reply]);
        speak('feedback', `${VERDICTS[reply.verdict].label}. ${reply.feedback}`);
      }
    } catch {
      setLimited(false);
      setProblem('You seem to be offline. Try again when you’re connected.');
    }
    setBusy(false);
  }

  if (!question) {
    const count = (v: Verdict) => results.filter((r) => r.verdict === v).length;
    return (
      <div className={styles.spoken}>
        <h2 ref={heading} tabIndex={-1} className={styles.score}>{count('right')} of {results.length} right{count('partly') ? `, ${count('partly')} partly` : ''}</h2>
        <p>Saying an answer in your own words is harder than picking one, so this is a good sign of what will stick.</p>
        <button type="button" className="button" onClick={onLeave}>Back to practice</button>
      </div>
    );
  }

  const verdict = result && VERDICTS[result.verdict];
  return (
    <div className={styles.spoken}>
      <h2 ref={heading} tabIndex={-1}>{question.prompt}</h2>
      <div className={styles.head}>
        <p className="muted figures">Question {at + 1} of {questions.length}</p>
        <button type="button" className="button" onClick={() => (speaking ? stop() : speak('question', question.prompt))}>{speaking ? 'Stop reading' : 'Read it again'}</button>
      </div>

      {!result && (
        <>
          <TalkButton wide recorder={recorder} busy={busy} label="Answer aloud" onStart={stop} />
          <p className="muted">Hold while you talk, or press once to start and again to stop. Recordings are sent to Groq to be written down, and aren’t kept by this app.</p>
          <form
            className={styles.typed}
            onSubmit={(e) => {
              e.preventDefault();
              const text = String(new FormData(e.currentTarget).get('answer')).trim();
              if (text) void send({ text });
            }}
          >
            <input key={at} name="answer" className="field" maxLength={1000} placeholder="Or type your answer" aria-label="Your answer" autoComplete="off" />
            <button className="button" disabled={busy}>Send</button>
          </form>
        </>
      )}
      {(problem || recorder.problem) && <p role="alert" className={problem && limited ? 'notice' : 'notice bad'}>{problem || recorder.problem}</p>}
      {problem && limited && <button type="button" className="button" onClick={() => { stop(); onLeave(); }}>Back to the saved quiz</button>}

      <div aria-live="polite">
        {result && verdict && (
          <div ref={showWhole} className={styles.result}>
            <p className="muted">You said: “{result.said}”</p>
            <p className={`${styles.verdict} ${verdict.className ?? ''}`}>
              <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true"><path d={verdict.mark} /></svg>
              {verdict.label}
            </p>
            <p>{result.feedback}</p>
            {result.verdict !== 'right' && <p><b>Answer:</b> {result.answer}</p>}
            <p><MomentLink lectureId={question.lectureId} lectureNumber={question.lectureNumber} start={result.start} /></p>
            <button type="button" className="button primary" onClick={() => { stop(); setAt(at + 1); }}>{at + 1 < questions.length ? 'Next question' : 'See how you did'}</button>
          </div>
        )}
      </div>
    </div>
  );
}
