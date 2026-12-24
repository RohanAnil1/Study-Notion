import Link from 'next/link';
import { PlainFrame } from '@/components/plain-frame';

export default function NotFound() {
  return (
    <PlainFrame>
      <h1>We can’t find that page</h1>
      <p>It may have been removed, or it belongs to a course you haven’t started.</p>
      <Link href="/" className="button">Go to Home</Link>
    </PlainFrame>
  );
}
