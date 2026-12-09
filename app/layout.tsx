import type { Metadata } from 'next';
import Link from 'next/link';
import { MainNavigation } from '@/components/main-navigation';
import './globals.css';

export const metadata: Metadata = { title: { default: 'Workout Log', template: '%s · Workout Log' }, description: 'A personal workout notebook.', robots: { index: false, follow: false } };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#content">Skip to content</a>
        <header className="site-header">
          <div className="shell site-header-inner">
            <Link className="wordmark" href="/"><span className="brand-mark" aria-hidden="true" />Workout Log</Link>
            <MainNavigation />
          </div>
        </header>
        <main className="shell" id="content">{children}</main>
      </body>
    </html>
  );
}
