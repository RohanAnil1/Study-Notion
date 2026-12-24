'use client';

import { SITTINGS } from '@/lib/study';
import styles from './course-guide.module.css';

export const choice = (minutes: number) => (minutes === 60 ? '1 hour' : `${minutes} min`);

/** How long the learner has. A real radio group, drawn as one control. */
export function TimeChoice({ minutes, onChoose, legend = 'How long have you got?' }: { minutes: number; onChoose(minutes: number): void; legend?: string }) {
  return (
    <fieldset className={styles.times}>
      <legend>{legend}</legend>
      {SITTINGS.map((option) => (
        <label key={option}>
          <input type="radio" name="sitting" value={option} checked={option === minutes} onChange={() => onChoose(option)} />
          <span>{choice(option)}</span>
        </label>
      ))}
    </fieldset>
  );
}
