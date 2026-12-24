import type { Metadata } from 'next';
import Link from 'next/link';
import { PrintButton } from '@/components/print-button';
import { getTimeZone } from '@/lib/session';
import { COURSE_COLOURS, hourRows, hoursText } from '@/lib/study';
import { loadCourse, type CourseParams } from '../load';
import styles from './certificate.module.css';

export const metadata: Metadata = { title: 'Certificate' };

export default async function CertificatePage(props: CourseParams) {
  const { user, course } = await loadCourse(props);
  const left = course.items.filter((i) => !i.watched).length;
  if (!course.enrolled || left || !course.lastFinishedAt) {
    return (
      <div className={styles.page}>
        <h1>Not yet</h1>
        <p>The certificate is ready once every lecture is watched. {course.enrolled && `You have ${left} to go.`}</p>
        <p><Link href={`/course/${course.id}`} className="button">Back to the course</Link></p>
      </div>
    );
  }
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: await getTimeZone(), dateStyle: 'long' }).format(course.lastFinishedAt);
  const length = hoursText(course.items.reduce((sum, i) => sum + i.seconds, 0));
  return (
    <div className={styles.page}>
      <article className={styles.certificate} data-colour={course.id % COURSE_COLOURS}>
        <p className={styles.logo}>Study-Notion</p>
        <p>{user.name} watched every lecture of</p>
        <h1>{course.title}</h1>
        <p className="figures">{course.items.length} lectures, {length} of video. Finished on {date}.</p>
        <div className={styles.shape} aria-hidden="true">
          {hourRows(course.items).map((row, hour) => <div key={hour}>{row.map((p) => <i key={p.item.id} style={{ width: `${p.width}%` }} />)}</div>)}
        </div>
        <p className={styles.small}>Each block is one lecture, as wide as it is long. One row is one hour. This is a record of progress in Study-Notion, not an accredited qualification.</p>
      </article>
      <PrintButton />
    </div>
  );
}
