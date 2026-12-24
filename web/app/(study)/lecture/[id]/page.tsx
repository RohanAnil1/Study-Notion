import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { markFinished } from '@/app/actions';
import { MarkOpened } from '@/components/mark-opened';
import { Player, PlayerProvider } from '@/components/player';
import { PracticePanel } from '@/components/practice-panel';
import { SubmitButton } from '@/components/submit-button';
import { Tabs } from '@/components/tabs';
import { TextLater, TextNeeded, type TextState } from '@/components/text-needed';
import { TranscriptPanel } from '@/components/transcript-panel';
import { TutorPanel } from '@/components/tutor-panel';
import { ownKey, requestsLeft, siteKey } from '@/lib/ai/keys';
import { getGuides, getLecture } from '@/lib/courses';
import { getQuiz } from '@/lib/practice/quiz';
import { requireUser } from '@/lib/session';
import { COURSE_COLOURS, DEFAULT_SITTING, SITTINGS, clock, nextItem, sitting } from '@/lib/study';
import { findTranscript, getSegments } from '@/lib/transcripts/store';
import { getExchanges } from '@/lib/tutor/history';
import styles from './lecture.module.css';

export const maxDuration = 300; // opening a lecture also gets the next few read, after the page is sent

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> };

async function load({ params }: Pick<Props, 'params'>) {
  const user = await requireUser();
  const id = Number((await params).id);
  const lecture = Number.isSafeInteger(id) && id > 0 ? await getLecture(user.id, id) : null;
  if (!lecture) notFound();
  return { user, lecture };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lecture } = await load(props);
  return { title: `${lecture.number}. ${lecture.title}` };
}

export default async function LecturePage(props: Props) {
  const { user, lecture } = await load(props);
  const { items } = (await getGuides(user.id)).find((g) => g.id === lecture.courseId)!;
  const finished = lecture.finishedAt !== null;

  // A link to a moment wins; otherwise carry on where they stopped, unless that was the very end
  const asked = Number((await props.searchParams).t);
  const nearEnd = lecture.seconds > 0 && lecture.position > lecture.seconds - 15;
  const startAt = Number.isSafeInteger(asked) && asked > 0 ? asked : nearEnd ? 0 : lecture.position;
  const next = nextItem(items.map((i) => (i.id === lecture.id ? { ...i, watched: true } : i)), lecture.id);

  const saved = Number((await cookies()).get('sitting')?.value);
  const minutes = SITTINGS.find((s) => s === saved) ?? DEFAULT_SITTING;
  const upcoming = next ? sitting(items, next, minutes) : [];
  const queue = upcoming.length ? upcoming : next ? [next] : [];

  const transcript = await findTranscript(user.id, lecture.videoId);
  const ready = transcript?.status === 'ready' ? transcript : null;
  const [segments, quiz, exchanges, left, canRead] = await Promise.all([
    ready ? getSegments(ready.id) : [],
    ready?.studyStatus === 'ready' ? getQuiz(user.id, lecture.courseId, lecture.id) : [],
    getExchanges(user.id, lecture.id),
    requestsLeft(user.id, 'tutor'),
    siteKey('gemini') || ownKey(user.id, 'gemini'),
  ]);
  const waitingFor: TextState = transcript?.status === 'failed' ? 'failed' : !canRead ? 'off' : transcript?.status === 'working' ? 'working' : 'waiting';
  const textNeeded = <TextNeeded key={waitingFor} lectureId={lecture.id} state={waitingFor} problem={transcript?.problem ?? null} />;

  return (
    <PlayerProvider lectureId={lecture.id}>
    <div className={styles.page} data-colour={lecture.courseId % COURSE_COLOURS}>
      <div className={styles.main}>
        <Player key={`${lecture.id}-${asked || 0}`} videoId={lecture.videoId} title={lecture.title} lectureId={lecture.id} startAt={startAt} className={styles.video} />
        <div className={styles.about}>
          <span className={styles.number} aria-hidden="true">{lecture.number}</span>
          <div>
            <h1><span className="visually-hidden">Lecture {lecture.number}: </span>{lecture.title}</h1>
            <p className="muted figures">
              Lecture {lecture.number} of {items.length} in <Link href={`/course/${lecture.courseId}`}>{lecture.courseTitle}</Link>{lecture.seconds ? `, ${clock(lecture.seconds)} long` : ''}{startAt > 0 && !finished ? `. Starts at ${clock(startAt)}` : ''}
            </p>
            <div className={styles.actions} aria-live="polite">
              {finished ? (
                <>
                  <p><b>Finished.</b> {next ? '' : 'That was the last one. You reached the end of the course.'}</p>
                  {next
                    ? <Link href={`/lecture/${next.id}`} className="button primary">Play lecture {next.number}</Link>
                    : <Link href={`/course/${lecture.courseId}/certificate`} className="button primary">See your certificate</Link>}
                  <form action={markFinished.bind(null, lecture.id, false)}>
                    <SubmitButton busy="Undoing…">Mark as not finished</SubmitButton>
                  </form>
                </>
              ) : (
                <form action={markFinished.bind(null, lecture.id, true)}>
                  <SubmitButton className="button primary" busy="Saving…">Finish lecture {lecture.number}</SubmitButton>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
      <Tabs
        key={lecture.id}
        label="Study tools"
        tabs={[
          { key: 'tutor', label: 'Tutor', content: ready ? <TutorPanel lectureId={lecture.id} saved={exchanges} left={left} /> : textNeeded },
          {
            key: 'practice', label: 'Practice',
            content: ready
              ? <PracticePanel key={ready.studyStatus} lectureId={lecture.id} state={ready.studyStatus} summary={ready.summary} questions={quiz} finished={finished} />
              : <TextLater title="No practice for this lecture yet" state={waitingFor} />,
          },
          {
            key: 'transcript', label: 'Transcript',
            content: ready ? <TranscriptPanel segments={segments} own={ready.userId !== null} /> : <TextLater title="No transcript yet" state={waitingFor} />,
          },
        ]}
      />
      {queue.length > 0 && (
        <section className={styles.queue} aria-labelledby="queue-title">
          <h2 id="queue-title">After this one</h2>
          <ol className="figures">
            {queue.map((item) => (
              <li key={item.id}>
                <Link href={`/lecture/${item.id}`} prefetch={false}>
                  <b>{item.number}</b><span>{item.title}</span><span className="muted">{item.seconds ? clock(item.seconds) : ''}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
      <MarkOpened lectureId={lecture.id} />
    </div>
    </PlayerProvider>
  );
}
