import Link from 'next/link';
import { connection } from 'next/server';
import { getStore } from '@/lib/db';
import { displayDate, workoutName } from '@/lib/format';

function historyHref(page: number, typeId?: string) {
  const params = new URLSearchParams();
  if (typeId) params.set('type', typeId);
  if (page > 1) params.set('page', String(page));
  return params.size ? `/?${params}` : '/';
}

export default async function Home({ searchParams }: { searchParams: Promise<{ page?: string; type?: string }> }) {
  await connection();
  const { page: param, type } = await searchParams;
  const page = /^\d{1,6}$/.test(param ?? '') ? Math.max(1, Number(param)) : 1;
  const store = getStore();
  const active = store.active();
  const types = store.types();
  const selected = types.find((item) => item.id === type);
  const perPage = 20;
  const workouts = store.history(page, perPage, selected?.id);
  return (
    <div className="stack page">
      <div className="page-heading workout-overview">
        <h1>Workouts</h1>
        <Link className="button primary" href={active ? `/workouts/${active}` : '/workouts/new'}>
          {active ? 'Resume workout' : 'Start workout'}
        </Link>
      </div>
      <section className="panel" aria-labelledby="history-heading">
        <div className="panel-header">
          <h2 id="history-heading">Workout history</h2>
          {types.length > 0 && <nav className="choices" aria-label="Filter workouts by type">
            <Link className="button compact" aria-current={!selected ? 'page' : undefined} href="/">All workouts</Link>
            {types.map((item) => <Link key={item.id} className="button compact"
              aria-current={selected?.id === item.id ? 'page' : undefined} href={historyHref(1, item.id)}>{item.name}</Link>)}
          </nav>}
        </div>
        {workouts.length ? <ul className="list dated-list history-list">
          {workouts.slice(0, perPage).map((workout) => (
            <li key={workout.id}>
              <Link href={`/workouts/${workout.id}`}>
                <strong>{workoutName(workout)}</strong>
                <span className="muted history-count">{workout.exerciseCount} {workout.exerciseCount === 1 ? 'exercise' : 'exercises'}</span>
                <time className="muted" dateTime={workout.workoutDate}>{displayDate(workout.workoutDate)}</time>
              </Link>
            </li>
          ))}
        </ul> : <p className="panel-body empty muted">{page > 1 ? 'No older workouts on this page.'
          : selected ? `No completed workouts for ${selected.name}.` : 'Your completed workouts will appear here.'}</p>}
        {(page > 1 || workouts.length > perPage) && <nav className="panel-footer actions" aria-label="Workout history pages">
          {page > 1 && <Link className="button compact" href={historyHref(page - 1, selected?.id)}>Newer workouts</Link>}
          {workouts.length > perPage && <Link className="button compact" href={historyHref(page + 1, selected?.id)}>Load older</Link>}
        </nav>}
      </section>
    </div>
  );
}
