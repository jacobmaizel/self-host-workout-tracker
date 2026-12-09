'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function MainNavigation() {
  const path = usePathname();
  return <nav aria-label="Main navigation">
    <Link href="/" aria-current={path === '/' ? 'page' : path.startsWith('/workouts/') ? 'location' : undefined}>Workouts</Link>
    <Link href="/exercises" aria-current={path === '/exercises' ? 'page' : path.startsWith('/exercises/') ? 'location' : undefined}>Exercises</Link>
  </nav>;
}
