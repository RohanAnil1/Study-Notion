'use client';

import Link from 'next/link';
import Markdown from 'react-markdown';
import { usePlayer } from './player';
import styles from './panel.module.css';

/** The tutor's answer. Only links to moments in lectures work; any other link shows as plain text. */
export function TutorText({ children }: { children: string }) {
  const player = usePlayer();
  return (
    <Markdown
      disallowedElements={['img']}
      components={{
        a({ href = '', children: text }) {
          const here = /^#t=(\d+)$/.exec(href);
          if (here) {
            return <button type="button" className={styles.time} onClick={() => player.seek(Number(here[1]))}><span className="visually-hidden">Play from </span>{text}</button>;
          }
          if (/^\/lecture\/\d+\?t=\d+$/.test(href)) return <Link href={href} className={styles.time} prefetch={false}>{text}</Link>;
          return <>{text}</>;
        },
      }}
    >
      {children}
    </Markdown>
  );
}
