'use client';

import { PlainFrame } from '@/components/plain-frame';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <PlainFrame>
      <h1>This page didn’t load</h1>
      <p>Your progress is saved. Try again, and if it keeps happening come back in a few minutes.</p>
      <button type="button" className="button" onClick={reset}>Try again</button>
    </PlainFrame>
  );
}
