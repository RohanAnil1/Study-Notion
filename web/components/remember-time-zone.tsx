'use client';

import { useEffect } from 'react';
import { remember } from '@/lib/remember';

/** Lets the server say "yesterday" by the learner's own calendar. */
export function RememberTimeZone() {
  useEffect(() => remember('tz', Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  return null;
}
