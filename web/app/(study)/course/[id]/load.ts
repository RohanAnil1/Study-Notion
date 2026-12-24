import { cache } from 'react';
import { notFound } from 'next/navigation';
import { getCoursePage } from '@/lib/catalog';
import { requireUser } from '@/lib/session';

export type CourseParams = { params: Promise<{ id: string }> };

const find = cache(getCoursePage);

/** The course in the address, or a 404 if this learner may not see it. */
export async function loadCourse({ params }: CourseParams) {
  const user = await requireUser();
  const id = Number((await params).id);
  const course = Number.isSafeInteger(id) && id > 0 ? await find(user.id, id) : null;
  if (!course) notFound();
  return { user, course };
}
