import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { startWorkout } from '@/app/actions';
import { ActionForm } from '@/components/forms';
import { getStore } from '@/lib/db';
import { displayDate, setLabel } from '@/lib/format';

export const metadata = { title: 'Start workout' };

export default async function NewWorkout({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await connection();
  const { type } = await searchParams;
  const store = getStore();
  const active = store.active();
  if (active) redirect(`/workouts/${active}`);
  const types = store.types();
  const selected = types.find((item) => item.id === type);
  const previous = selected ? store.latestWorkout(selected.id) : undefined;
  const unit = store.unit();
  const workoutDate = store.date();

  return (
    <div className="stack page">
      <Link className="back" href="/">‹ Workouts</Link>
      <h1>Start workout</h1>
      <section className="panel" aria-label="Workout setup">
        <nav className="panel-header choices" aria-label="Workout types">
          <Link className="button compact" aria-current={!selected ? 'page' : undefined} href="/workouts/new">Quick workout</Link>
          {types.map((item) => <Link key={item.id} className="button compact" aria-current={selected?.id === item.id ? 'page' : undefined}
            href={`/workouts/new?type=${item.id}`}>{item.name}</Link>)}
        </nav>
        <div className="panel-body workout-setup">
          {previous && <section className="stack prior-preview" aria-label={`Last ${selected?.name} workout`}>
            <div><h2>Last {selected?.name} workout</h2><time className="muted" dateTime={previous.workoutDate}>{displayDate(previous.workoutDate)}</time></div>
            <ul className="preview-list">
              {previous.exercises.map((exercise) => <li key={exercise.id}><strong>{exercise.name}</strong>
                <span className="muted">{exercise.sets.map((set) => setLabel(set, unit)).join(' · ')}</span>
              </li>)}
            </ul>
          </section>}
          <ActionForm key={selected?.id ?? 'quick'} action={startWorkout}>
            <div className="form-stack">
              <input type="hidden" name="typeId" value={selected?.id ?? ''} />
              <label className="field">Workout date<input type="date" name="workoutDate" defaultValue={workoutDate} required /></label>
              <div className="actions">
                {previous && <button className="button primary" name="sourceId" value={previous.id}>Start with these exercises</button>}
                <button className={`button ${previous ? '' : 'primary'}`}>{selected ? 'Start blank' : 'Start quick workout'}</button>
              </div>
            </div>
          </ActionForm>
        </div>
      </section>
      <details className="disclosure">
        <summary>Create a workout type</summary>
        <ActionForm action={startWorkout}>
          <div className="form-stack">
            <input type="hidden" name="createType" value="1" />
            <input type="hidden" name="workoutDate" value={workoutDate} />
            <label className="field">Type name<input name="typeName" placeholder="e.g. Arms" maxLength={80} required /></label>
            <button className="button primary">Create type and start</button>
          </div>
        </ActionForm>
      </details>
    </div>
  );
}
