import type { Metadata } from 'next';
import { Home } from '@/components/home';
import { PublicHome } from '@/components/public-home';
import { StudyFrame } from '@/components/study-frame';
import { getUser } from '@/lib/session';

export const maxDuration = 300; // starting a course also gets its first lectures read, after the page is sent

export async function generateMetadata(): Promise<Metadata> {
  return (await getUser()) ? { title: 'Home' } : { title: { absolute: 'Study-Notion: finish the playlist you started' } };
}

export default async function FrontPage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  return (await getUser()) ? <StudyFrame><Home searchParams={searchParams} /></StudyFrame> : <PublicHome />;
}
