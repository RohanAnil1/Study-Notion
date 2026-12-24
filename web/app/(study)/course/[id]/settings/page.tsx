import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CourseSettings, DeleteCourse } from '@/components/course-forms';
import { CATEGORIES } from '@/lib/catalog';
import { loadCourse, type CourseParams } from '../load';
import styles from '../course.module.css';

export const metadata: Metadata = { title: 'Edit course' };

export default async function SettingsPage(props: CourseParams) {
  const { course } = await loadCourse(props);
  if (!course.mine) notFound();
  return (
    <div className={styles.settings}>
      <h1>Edit course</h1>
      <p><Link href={`/course/${course.id}`}>Back to {course.title}</Link></p>
      <CourseSettings
        course={{ id: course.id, title: course.title, description: course.description, category: course.category, isPublished: course.isPublished }}
        categories={[...new Set([...CATEGORIES, ...(course.category ? [course.category] : [])])]}
      />
      <section>
        <h2>Delete course</h2>
        {course.learners > 0
          ? <p>{course.learners} other {course.learners === 1 ? 'learner is' : 'learners are'} studying this course, so it can’t be deleted. You can stop sharing it above.</p>
          : <DeleteCourse courseId={course.id} />}
      </section>
    </div>
  );
}
