'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { markFinished } from '@/app/actions';

type YouTubePlayer = {
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  getCurrentTime(): number;
  destroy(): void;
};
type YouTubeApi = { Player: new (element: HTMLElement, options: object) => YouTubePlayer };
declare global {
  interface Window { YT?: YouTubeApi & { loaded?: number }; onYouTubeIframeAPIReady?: () => void }
}
const PLAYING = 1;
const ENDED = 0;

let loading: Promise<YouTubeApi> | undefined;
function loadYouTube(): Promise<YouTubeApi> {
  return (loading ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      loading = undefined;
      reject(new Error('YouTube did not load'));
    };
    document.head.append(script);
  }));
}

type Controls = { seek(seconds: number): void; pause(): void; time(): number };
const PlayerContext = createContext<{ lectureId: number; controls: Controls; attach(player: YouTubePlayer | null): void } | null>(null);

/** Lets anything beside the video jump to a moment in it. */
export function PlayerProvider({ lectureId, children }: { lectureId: number; children: React.ReactNode }) {
  const player = useRef<YouTubePlayer | null>(null);
  const value = useMemo(() => ({
    lectureId,
    attach: (p: YouTubePlayer | null) => void (player.current = p),
    controls: {
      seek(seconds: number) {
        player.current?.seekTo(seconds, true);
        player.current?.playVideo();
        document.getElementById('video')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      },
      pause: () => player.current?.pauseVideo(),
      time: () => Math.floor(player.current?.getCurrentTime() ?? 0),
    },
  }), [lectureId]);
  return <PlayerContext value={value}>{children}</PlayerContext>;
}

function usePlayerContext() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error('This needs a PlayerProvider around it.');
  return context;
}
export const usePlayer = () => usePlayerContext().controls;

/** The player for this lecture, if its video is on the page. */
export function usePlayerOf(lectureId: number): Controls | null {
  const context = useContext(PlayerContext);
  return context?.lectureId === lectureId ? context.controls : null;
}

type Props = { videoId: string; title: string; lectureId: number; startAt: number; className?: string };

export function Player({ videoId, title, lectureId, startAt, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const { attach } = usePlayerContext();
  const [problem, setProblem] = useState('');
  const [from] = useState(startAt); // later saves must not restart the video

  useEffect(() => {
    let player: YouTubePlayer | null = null;
    let playing = false;
    let ended = false;
    let closed = false;
    let saved = -1;

    function save(position = Math.floor(player?.getCurrentTime?.() ?? 0)) {
      if (position === saved || (position === 0 && !ended)) return;
      saved = position;
      void fetch('/api/position', {
        method: 'POST',
        keepalive: true, // still sent if the page is closing
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lectureId, position }),
      }).catch(() => (saved = -1));
    }

    loadYouTube().then((youtube) => {
      if (closed || !box.current) return;
      const target = document.createElement('div');
      box.current.replaceChildren(target);
      player = new youtube.Player(target, {
        host: 'https://www.youtube-nocookie.com',
        videoId,
        width: '100%',
        height: '100%',
        playerVars: { start: from, rel: 0, playsinline: 1 },
        events: {
          onReady: () => {
            box.current?.querySelector('iframe')?.setAttribute('title', title);
            attach(player);
          },
          onStateChange: ({ data }: { data: number }) => {
            if (playing && data !== PLAYING) save();
            playing = data === PLAYING;
            if (playing) ended = false;
            if (data === ENDED && !ended) {
              ended = true;
              save(0); // next time, start from the beginning
              void markFinished(lectureId, true);
            }
          },
          onError: ({ data }: { data: number }) =>
            setProblem(data === 100 ? 'This video was removed or made private.' : data === 101 || data === 150 ? 'The owner doesn’t allow this video to play on other sites.' : 'YouTube couldn’t play this video.'),
        },
      });
    }, () => setProblem('YouTube didn’t load. Check your connection, or whether something is blocking it.'));

    const timer = setInterval(() => playing && save(), 10_000);
    const leave = () => save();
    window.addEventListener('pagehide', leave);
    return () => {
      closed = true;
      clearInterval(timer);
      window.removeEventListener('pagehide', leave);
      if (player) save();
      attach(null);
      player?.destroy?.();
    };
  }, [attach, from, lectureId, title, videoId]);

  return (
    <div id="video">
      <div ref={box} className={className} />
      {problem && (
        <p role="alert" className="notice bad" style={{ marginTop: '0.75rem' }}>
          {problem} <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`} target="_blank" rel="noreferrer">Open it on YouTube</a>
        </p>
      )}
    </div>
  );
}
