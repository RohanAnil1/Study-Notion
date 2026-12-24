'use client';

import { useEffect, useRef, useState } from 'react';
import { answerQuestion } from '@/app/actions';
import type { Marked, QuizQuestion } from '@/lib/practice/quiz';
import { MomentLink } from './moment-link';
import styles from './quiz.module.css';

type Result = Marked & { question: QuizQuestion };
type Props = { questions: QuizQuestion[]; /** Shown under the result. */ after?: React.ReactNode };

export function QuizRunner({ questions, after }: Props) {
  const [results, setResults] = useState<Result[]>([]);
  const [at, setAt] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [marked, setMarked] = useState<Marked | null>(null);
  const [problem, setProblem] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const verdict = useRef<HTMLDivElement>(null);
  const question = questions[at];

  // Move focus along with the quiz, so it can be done without a mouse. Not on first show: that would steal focus.
  const moved = useRef(false);
  useEffect(() => { if (moved.current) heading.current?.focus(); }, [at]);
  useEffect(() => {
    if (!marked) return;
    next.current?.focus({ preventScroll: true });
    verdict.current?.scrollIntoView({ block: 'nearest' }); // the explanation, not only the button
  }, [marked]);

  async function choose(option: number) {
    if (choice !== null || !question) return;
    setChoice(option);
    setProblem('');
    const reply = await answerQuestion(question.id, option).catch(() => undefined);
    if (!reply) {
      setChoice(null);
      setProblem(reply === null ? 'This question is no longer available. Reload the page.' : 'Your answer wasn’t saved. Check your connection and choose again.');
      return;
    }
    setMarked(reply);
    setResults((all) => [...all, { ...reply, question }]);
  }

  function advance() {
    moved.current = true;
    setAt(at + 1);
    setChoice(null);
    setMarked(null);
  }

  function restart() {
    setResults([]);
    advance();
    setAt(0);
  }

  if (!question) {
    const missed = results.filter((r) => !r.right);
    return (
      <div className={styles.quiz}>
        <h2 ref={heading} tabIndex={-1} className={styles.score}>{results.length - missed.length} of {results.length} right</h2>
        {missed.length ? (
          <>
            <p>These are worth another look:</p>
            <ul className={styles.missed}>
              {missed.map((r) => (
                <li key={r.question.id}>
                  <span><b>{r.question.topic}</b><br />{r.question.options[r.answer]}</span>
                  <MomentLink lectureId={r.question.lectureId} lectureNumber={r.question.lectureNumber} start={r.start} />
                </li>
              ))}
            </ul>
          </>
        ) : <p>Nothing missed. These topics will come back in a few weeks to check they stuck.</p>}
        <div className={styles.actions}>
          <button type="button" className="button" onClick={restart}>Do these again</button>
          {after}
        </div>
      </div>
    );
  }

  return (
    <div
      className={styles.quiz}
      onKeyDown={(e) => {
        const option = Number(e.key) - 1;
        if (!e.ctrlKey && !e.metaKey && !e.altKey && question.options[option]) void choose(option);
      }}
    >
      <h2 ref={heading} tabIndex={-1}>{question.prompt}</h2>
      <p className="muted figures">Question {at + 1} of {questions.length}, {question.topic}</p>
      <ol className={styles.options}>
        {question.options.map((option, i) => {
          const state = !marked ? (choice === i ? 'chosen' : '') : i === marked.answer ? 'right' : choice === i ? 'wrong' : 'other';
          return (
            <li key={option}>
              <button type="button" className={styles[state]} aria-disabled={choice !== null} onClick={() => void choose(i)}>
                <b aria-hidden="true">{state === 'right' ? <Tick /> : state === 'wrong' ? <Cross /> : i + 1}</b>
                <span>{option}{state === 'right' && <span className="visually-hidden"> (right answer)</span>}{state === 'wrong' && <span className="visually-hidden"> (your answer, wrong)</span>}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {problem && <p role="alert" className="notice bad">{problem}</p>}
      <div aria-live="polite">
        {marked && (
          <div ref={verdict} className={styles.verdict}>
            <p><b>{marked.right ? 'Right.' : 'Not quite.'}</b> {marked.explanation}</p>
            <div className={styles.actions}>
              <button ref={next} type="button" className="button primary" onClick={advance}>{at + 1 < questions.length ? 'Next question' : 'See how you did'}</button>
              <MomentLink lectureId={question.lectureId} lectureNumber={question.lectureNumber} start={marked.start} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const Tick = () => <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m2.5 8.5 3.5 4 7.5-9" /></svg>;
const Cross = () => <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m3 3 10 10M13 3 3 13" /></svg>;
