'use client';

import { useEffect } from 'react';
import { markOpened } from '@/app/actions';

/** Records the visit after the page shows, so a prefetch or a crawler never counts as studying. */
export function MarkOpened({ lectureId }: { lectureId: number }) {
  useEffect(() => void markOpened(lectureId), [lectureId]);
  return null;
}
