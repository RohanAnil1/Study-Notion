'use client';

import { useEffect, useState } from 'react';
import { clock } from '@/lib/study';
import type { Segment } from '@/lib/transcripts/segments';
import { usePlayer } from './player';
import styles from './panel.module.css';

export function TranscriptPanel({ segments, own }: { segments: Segment[]; own: boolean }) {
  const player = usePlayer();
  const [find, setFind] = useState('');
  const [now, setNow] = useState(-1);

  useEffect(() => {
    const timer = setInterval(() => setNow(segments.findLast((s) => s.start <= player.time())?.start ?? -1), 1000);
    return () => clearInterval(timer);
  }, [player, segments]);

  const wanted = find.trim().toLowerCase();
  const shown = wanted ? segments.filter((s) => s.text.toLowerCase().includes(wanted)) : segments;

  function highlight(text: string) {
    const at = wanted ? text.toLowerCase().indexOf(wanted) : -1;
    return at < 0 ? text : <>{text.slice(0, at)}<mark>{text.slice(at, at + wanted.length)}</mark>{text.slice(at + wanted.length)}</>;
  }

  return (
    <>
      <div className={styles.find}>
        <input type="search" className="field" placeholder="Find words in this lecture" aria-label="Find words in this lecture" value={find} onChange={(e) => setFind(e.target.value)} />
      </div>
      <div className={styles.scroll}>
        <p className="muted" aria-live="polite">
          {wanted ? `Found in ${shown.length} ${shown.length === 1 ? 'place' : 'places'}` : own ? 'The text you added. Only you see it.' : 'Written by Gemini from the video. It can contain mistakes.'}
        </p>
        <ol className={styles.lines}>
          {shown.map((s) => (
            <li key={s.start}>
              <button type="button" onClick={() => player.seek(s.start)} aria-current={s.start === now ? 'true' : undefined}>
                <b><span className="visually-hidden">Play from </span>{clock(s.start)}</b><span>{highlight(s.text)}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
