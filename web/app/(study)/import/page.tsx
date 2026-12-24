import type { Metadata } from 'next';
import Link from 'next/link';
import { ImportPicker } from '@/components/import-picker';
import { PlaylistForm } from '@/components/playlist-form';
import { findImported, previewPlaylist } from '@/lib/import';
import { explain } from '@/lib/problem';
import { requireUser } from '@/lib/session';
import { tidyTitle } from '@/lib/study';
import { parsePlaylistId, type Playlist } from '@/lib/youtube';
import styles from './import.module.css';

export const maxDuration = 300; // starting a course also gets its first lectures read, after the page is sent

export const metadata: Metadata = { title: 'Import a playlist' };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  const user = await requireUser();
  const { link = '' } = await searchParams;
  const playlistId = parsePlaylistId(link);

  let playlist: Playlist | null = null;
  let problem = link && !playlistId ? 'That isn’t a YouTube playlist link. It should contain “list=”.' : '';
  if (playlistId) {
    try {
      playlist = await previewPlaylist(user.id, playlistId);
    } catch (error) {
      problem = explain(error, 'YouTube didn’t answer. Please try again in a minute.');
    }
  }
  const already = playlistId ? await findImported(user.id, playlistId) : null;

  return (
    <div className={styles.page}>
      <h1>Import a playlist</h1>
      <p className="muted">Paste a public or unlisted YouTube playlist. The course stays private to you unless you share it.</p>
      <PlaylistForm link={link} problemId={problem ? 'link-problem' : undefined} primary={!playlist} />
      {problem && <p id="link-problem" role="alert" className="notice bad">{problem}</p>}
      {already && (
        <p className="notice">You already have this playlist as <Link href={`/?course=${already.id}`}>{tidyTitle(already.title)}</Link>. Importing again makes a second copy.</p>
      )}
      {playlist && <ImportPicker key={playlist.id} playlist={{ ...playlist, videos: playlist.videos.map(({ id, title, seconds }) => ({ id, title, seconds })) }} />}
    </div>
  );
}
