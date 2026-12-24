'use client';

import { useState } from 'react';
import { planCourse } from '@/app/actions';
import { PLAN_MINUTES, WEEK, dateText, dayName, finishDate, type Plan } from '@/lib/plan';
import { SubmitButton } from './submit-button';
import styles from './aside.module.css';

export function PlanForm({ courseId, plan, secondsLeft, today }: { courseId: number; plan: Plan | null; secondsLeft: number; today: string }) {
  const [draft, setDraft] = useState<Plan>(plan ?? { days: [1, 3, 5], minutes: 45 });
  const saved = plan && finishDate(secondsLeft, plan, today);
  const expected = finishDate(secondsLeft, draft, today);

  return (
    <details>
      <summary><span>Finish date</span><b>{saved ? dateText(saved, today) : 'Pick your days'}</b></summary>
      <form action={planCourse.bind(null, courseId)}>
        <fieldset>
          <legend>Days you study</legend>
          <div className={styles.days}>
            {WEEK.map((day) => (
              <label key={day}>
                <input
                  type="checkbox"
                  name="day"
                  value={day}
                  aria-label={dayName(day)}
                  checked={draft.days.includes(day)}
                  onChange={(e) => setDraft({ ...draft, days: e.target.checked ? [...draft.days, day] : draft.days.filter((d) => d !== day) })}
                />
                <span aria-hidden="true">{dayName(day).slice(0, 2)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className={styles.minutes}>
          Time each day
          <select name="minutes" className="field" value={draft.minutes} onChange={(e) => setDraft({ ...draft, minutes: Number(e.target.value) })}>
            {PLAN_MINUTES.map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
        <p aria-live="polite">{expected ? <>You would finish on <b>{dateText(expected, today)}</b>.</> : 'Pick at least one day.'}</p>
        <SubmitButton busy="Saving…">Save days</SubmitButton>
      </form>
    </details>
  );
}
