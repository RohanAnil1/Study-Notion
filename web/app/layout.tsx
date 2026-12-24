import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { cookies } from 'next/headers';
import './globals.css';

const archivo = localFont({
  src: './fonts/archivo.woff2',
  weight: '100 900',
  declarations: [{ prop: 'font-stretch', value: '62% 125%' }],
  variable: '--font-archivo',
});

export const metadata: Metadata = {
  title: { default: 'Study-Notion', template: '%s · Study-Notion' },
  description: 'Turn a YouTube playlist into a course you can finish.',
};

export const viewport: Viewport = { themeColor: '#ffc51f', viewportFit: 'cover' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get('theme')?.value === 'dark' ? 'dark' : 'light';
  return (
    <html lang="en" data-theme={theme} className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
