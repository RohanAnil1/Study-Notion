import Form from 'next/form';
import styles from './playlist-form.module.css';
import { SubmitButton } from './submit-button';

/** Takes a playlist link to the import page, which shows its videos. */
export function PlaylistForm({ link = '', problemId, primary = true }: { link?: string; problemId?: string; primary?: boolean }) {
  return (
    <Form action="/import" className={styles.form}>
      <label htmlFor="link">YouTube playlist link</label>
      <input
        id="link" name="link" className="field" defaultValue={link} required autoComplete="off" inputMode="url"
        placeholder="https://www.youtube.com/playlist?list=…" aria-describedby={problemId}
      />
      <SubmitButton className={primary ? 'button primary' : 'button'} busy="Reading the playlist…">Show videos</SubmitButton>
    </Form>
  );
}
