'use client';

import { useActionState, useState } from 'react';
import { importPlaylist } from '@/app/actions';
import styles from '@/app/(study)/import/import.module.css';
import { clock, hoursText, tidyTitle } from '@/lib/study';
import { CourseShape } from './course-listing';
import { SubmitButton } from './submit-button';

type Props = { playlist: { id: string; title: string; skipped: number; videos: { id: string; title: string; seconds: number }[] } };

export function ImportPicker({ playlist }: Props) {
  const { videos } = playlist;
  const [chosen, setChosen] = useState(() => new Set(videos.map((v) => v.id)));
  const [state, action] = useActionState(importPlaylist.bind(null, playlist.id), null);
  const all = chosen.size === videos.length;
  const seconds = videos.reduce((sum, v) => sum + (chosen.has(v.id) ? v.seconds : 0), 0);

  function toggle(id: string, on: boolean) {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    setChosen(next);
  }

  return (
    <form action={action} className={styles.picker}>
      <div className={styles.head}>
        <label>Course name<input name="title" className="field" defaultValue={tidyTitle(playlist.title)} maxLength={200} required /></label>
        <SubmitButton className="button primary" busy="Creating the course…">Start studying</SubmitButton>
      </div>
      {state && <p role="alert" className="notice bad">{state.message}</p>}
      <div className={styles.total}>
        <p className="figures" aria-live="polite">
          <b>{chosen.size} of {videos.length} videos, {hoursText(seconds)}</b>
          {playlist.skipped > 0 && <span className="muted"> ({playlist.skipped} left out: private, removed, or not allowed to play here)</span>}
        </p>
        <button type="button" onClick={() => setChosen(new Set(all ? [] : videos.map((v) => v.id)))}>{all ? 'Clear all' : 'Choose all'}</button>
      </div>
      <div className={styles.shape}>
        <CourseShape items={videos.filter((v) => chosen.has(v.id)).map((v, i) => ({ id: i, number: i + 1, title: v.title, seconds: v.seconds, watched: false }))} />
      </div>
      <ol className={`figures ${styles.list}`}>
        {videos.map((v, i) => (
          <li key={v.id}>
            <label>
              <input type="checkbox" name="video" value={v.id} checked={chosen.has(v.id)} onChange={(e) => toggle(v.id, e.target.checked)} />
              <b>{i + 1}</b><span className={styles.name}>{tidyTitle(v.title)}</span>
              <span className="muted">{v.seconds ? clock(v.seconds) : 'no length'}</span>
            </label>
          </li>
        ))}
      </ol>
    </form>
  );
}
