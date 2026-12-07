import Link from 'next/link';

export default function NotFound() {
  return <div className="page stack"><h1>Page not found</h1><p className="muted">This workout or exercise may have been removed.</p><Link href="/">Back to workouts</Link></div>;
}
