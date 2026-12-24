'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { QuizQuestion } from '@/lib/practice/quiz';
import { usePlayer } from './player';
import { QuizRunner } from './quiz-runner';
import { VoiceQuiz } from './voice-quiz';
import panel from './panel.module.css';

type Props = { lectureId: number; state: 'none' | 'working' | 'ready' | 'failed'; summary: string; questions: QuizQuestion[]; finished: boolean };

export function PracticePanel({ lectureId, state, summary, questions, finished }: Props) {
  const router = useRouter();
  const [making, setMaking] = useState(state === 'working');
  const [elsewhere, setElsewhere] = useState(state === 'working'); // being made by another request
  const [started, setStarted] = useState<'choose' | 'aloud' | null>(null);
  const player = usePlayer();
  const [problem, setProblem] = useState('');
  const [limited, setLimited] = useState(false); // today's requests are used up, which isn't a fault

  // Someone else, or finishing the lecture, already set it going: wait for it
  useEffect(() => {
    if (!elsewhere) return;
    const timer = setInterval(async () => {
      const reply = await fetch(`/api/transcript?lecture=${lectureId}`).then((r) => (r.ok ? r.json() : null), () => null) as { study: string } | null;
      if (reply && reply.study !== 'working') router.refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [elsewhere, lectureId, router]);

  async function make() {
    setMaking(true);
    setProblem('');
    try {
      const response = await fetch('/api/practice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lectureId }) });
      if (response.ok) return router.refresh();
      if (response.status === 409) return setElsewhere(true);
      setLimited(response.status === 429);
      setProblem(((await response.json().catch(() => null)) as { message?: string } | null)?.message ?? 'The quiz didn’t come out right. Please try again.');
    } catch {
      setProblem('You seem to be offline. Try again when you’re connected.');
    }
    setMaking(false);
  }

  if (state === 'ready' && started) {
    return (
      <div className={panel.scroll}>
        {started === 'choose' ? <QuizRunner questions={questions} /> : <VoiceQuiz questions={questions} onLeave={() => setStarted(null)} />}
      </div>
    );
  }

  return (
    <div className={`${panel.scroll} ${panel.empty}`}>
      {state === 'ready' ? (
        <>
          <h2>In short</h2>
          <p>{summary}</p>
          <button type="button" className="button primary" onClick={() => setStarted('choose')}>Start the quiz ({questions.length} questions)</button>
          <button type="button" className="button" onClick={() => { player.pause(); setStarted('aloud'); }}>Answer aloud instead</button>
          <p className="muted">{finished ? 'This lecture’s cards are in your reviews.' : 'Its cards join your reviews when you finish the lecture.'}</p>
        </>
      ) : (
        <>
          <h2>Check what you remember</h2>
          <p>A short quiz and a few cards, written from what is said in this lecture. They take a few seconds to make, once.</p>
          {problem && <p role="alert" className={limited ? 'notice' : 'notice bad'}>{problem}</p>}
          <button type="button" className="button primary" disabled={making} onClick={() => void make()}>{making ? 'Writing questions…' : 'Make the quiz and cards'}</button>
        </>
      )}
    </div>
  );
}
