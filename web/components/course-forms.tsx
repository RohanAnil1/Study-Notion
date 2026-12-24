'use client';

import { useActionState } from 'react';
import { removeCourse, reviewCourse, saveCourse } from '@/app/actions';
import { SubmitButton } from './submit-button';
import styles from './course-forms.module.css';

export function ReviewForm({ courseId, mine }: { courseId: number; mine: { rating: number; body: string } | null }) {
  const [state, action] = useActionState(reviewCourse.bind(null, courseId), null);
  return (
    <form action={action} className={styles.form}>
      <fieldset className={styles.rating}>
        <legend>{mine ? 'Your review' : 'Review this course'}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n}><input type="radio" name="rating" value={n} defaultChecked={mine?.rating === n} required /><span>{n}</span></label>
        ))}
        <span className="muted">5 is best</span>
      </fieldset>
      <label>What should others know? (optional)<textarea name="body" className="field" rows={3} maxLength={1000} defaultValue={mine?.body} /></label>
      {state && <p role="alert" className="notice bad">{state.message}</p>}
      <SubmitButton busy="Saving…">{mine ? 'Update review' : 'Post review'}</SubmitButton>
    </form>
  );
}

type Settings = { id: number; title: string; description: string; category: string | null; isPublished: boolean };

export function CourseSettings({ course, categories }: { course: Settings; categories: string[] }) {
  const [state, action] = useActionState(saveCourse.bind(null, course.id), null);
  return (
    <form action={action} className={styles.form}>
      <label>Course name<input name="title" className="field" defaultValue={course.title} maxLength={200} required /></label>
      <label>Description<textarea name="description" className="field" rows={6} maxLength={5000} defaultValue={course.description} /></label>
      <label>
        Category
        <select name="category" className="field" defaultValue={course.category ?? ''}>
          <option value="">None</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className={styles.check}>
        <input type="checkbox" name="published" defaultChecked={course.isPublished} />
        <span>Share this course in the library<br /><span className="muted">Any learner can start it, and sees your name. Your progress stays private.</span></span>
      </label>
      {state && <p role="alert" className="notice bad">{state.message}</p>}
      <SubmitButton className="button primary" busy="Saving…">Save course</SubmitButton>
    </form>
  );
}

export function DeleteCourse({ courseId }: { courseId: number }) {
  const [state, action] = useActionState(removeCourse.bind(null, courseId), null);
  return (
    <form action={action} className={styles.form}>
      <label className={styles.check}><input type="checkbox" required /><span>Delete the course and my progress in it</span></label>
      {state && <p role="alert" className="notice bad">{state.message}</p>}
      <SubmitButton className={`button ${styles.danger}`} busy="Deleting…">Delete course</SubmitButton>
    </form>
  );
}
