'use client';

import { useActionState } from 'react';
import { addKey, deleteAccount } from '@/app/actions';
import styles from '@/app/(study)/account/account.module.css';
import type { Provider } from '@/lib/ai/keys';
import { SubmitButton } from './submit-button';

export function KeyForm({ provider, name, children }: { provider: Provider; name: string; children: React.ReactNode }) {
  const [state, action] = useActionState(addKey.bind(null, provider), null);
  return (
    <form action={action} className={styles.form}>
      <label htmlFor={`key-${provider}`}>{name} API key</label>
      <div className={styles.row}>
        <input id={`key-${provider}`} name="key" type="password" className="field" required autoComplete="off" spellCheck={false} />
        <SubmitButton busy="Checking…">Save {name} key</SubmitButton>
      </div>
      {state && <p role="alert" className="notice bad">{state.message}</p>}
      <p className="muted">{children}</p>
    </form>
  );
}

export function DeleteAccount() {
  const [state, action] = useActionState(deleteAccount, null);
  return (
    <form action={action} className={styles.form}>
      <label htmlFor="confirm-email">Type your email address to confirm</label>
      <div className={styles.row}>
        <input id="confirm-email" name="email" type="email" className="field" required autoComplete="off" />
        <SubmitButton className={`button ${styles.danger}`} busy="Deleting…">Delete my account</SubmitButton>
      </div>
      {state && <p role="alert" className="notice bad">{state.message}</p>}
    </form>
  );
}
