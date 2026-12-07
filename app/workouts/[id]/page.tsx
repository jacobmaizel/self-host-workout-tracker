import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { addExercise, addSet, arrangeExercise, correctSet, endWorkout, saveExerciseNotes, saveWorkoutNotes } from '@/app/actions';
import { ExerciseSearch } from '@/components/exercise-search';
import { ActionForm, SetEntry, WarmupField } from '@/components/forms';
import { getStore } from '@/lib/db';
import { displayDate, loadInput, setLabel, workoutName } from '@/lib/format';
import type { LoggedSet, Workout } from '@/lib/store';

function SetList({ sets, workoutId, rowId, mode, editing, unit }: {
  sets: LoggedSet[]; workoutId: string; rowId: string; mode: 'draft' | 'completed'; editing: boolean; unit: string;
}) {
  if (!sets.length) return null;
  return <ol className="logged-sets">
    {sets.map((set, index) => <li key={set.id}>
      <span className="set-number">Set {index + 1}</span><strong>{setLabel(set, unit)}</strong>
      {editing && <details className="set-edit">
        <summary aria-label={`Edit set ${index + 1}`}>Edit</summary>
        <ActionForm key={`${set.id}-${set.load}-${set.reps}-${set.warmup}`} action={correctSet.bind(null, workoutId, rowId, set.id, mode)}>
          <div className="form-stack">
            <div className="input-pair">
              <label className="field">Weight ({unit})<input name="load" inputMode="decimal" defaultValue={loadInput(set.load)} placeholder="—" /></label>
              <label className="field">Reps<input name="reps" inputMode="numeric" defaultValue={set.reps} required /></label>
            </div>
            <WarmupField defaultChecked={set.warmup} />
            <div className="actions"><button className="button">Save set</button><button className="button subtle danger" name="remove" value="1" formNoValidate>Remove</button></div>
          </div>
        </ActionForm>
      </details>}
    </li>)}
  </ol>;
}

function WorkoutNotes({ workout, mode }: { workout: Workout; mode: 'completed' | 'draft' }) {
  return <details className="disclosure" open={mode === 'completed' || undefined}>
    <summary>Workout details</summary>
    <ActionForm key={JSON.stringify([workout.title, workout.workoutDate, workout.notes])} action={saveWorkoutNotes.bind(null, workout.id, mode)} saved>
      <div className="form-stack">
        <label className="field">Title<input name="title" defaultValue={workout.title ?? ''} maxLength={80} /></label>
        <label className="field">Workout date<input type="date" name="workoutDate" defaultValue={workout.workoutDate} required /></label>
        <label className="field">Workout notes<textarea name="notes" defaultValue={workout.notes ?? ''} maxLength={2500} rows={3} /></label>
        <button className="button">Save details</button>
      </div>
    </ActionForm>
  </details>;
}

export default async function WorkoutPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  await connection();
  const [{ id }, { edit }] = await Promise.all([params, searchParams]);
  const store = getStore();
  const workout = store.workout(id);
  if (!workout) notFound();
  const draft = !workout.completedAt;
  const mode = draft ? 'draft' : 'completed';
  const editing = draft || edit === '1';
  const previous = draft ? store.previousFor(workout) : undefined;
  const available = draft ? store.exerciseList().filter((exercise) => !workout.exercises.some((row) => row.exerciseId === exercise.id)) : [];
  const unit = store.unit();

  return <div className="page stack">
    <Link className="back" href="/">‹ Workouts</Link>
    <div className="page-heading">
      <div><h1>{workoutName(workout)}</h1><div className="muted heading-detail">
        <time dateTime={workout.workoutDate}>{displayDate(workout.workoutDate)}</time>
        {workout.title && workout.typeName ? ` · ${workout.typeName}` : ''}{draft ? ' · In progress' : ''}
      </div></div>
      {!draft && <Link className="button" href={editing ? `/workouts/${id}` : `/workouts/${id}?edit=1`}>{editing ? 'Done editing' : 'Edit workout'}</Link>}
    </div>
    {editing ? <WorkoutNotes workout={workout} mode={mode} /> : workout.notes && <p className="preserve">{workout.notes}</p>}

    {workout.exercises.map((exercise, index) => {
      const reference = previous?.get(exercise.id);
      const lastNote = draft ? store.lastExerciseNote(exercise.exerciseId) : undefined;
      return <section className="exercise-section stack" key={exercise.id} id={`exercise-${exercise.id}`}>
        <h2><Link href={`/exercises/${exercise.exerciseId}`}>{exercise.name}</Link></h2>
        {draft && <div className="previous">
          {reference ? <>
            <Link href={`/workouts/${reference.id}`}>
              {reference.fromType ? `Last ${reference.typeName} workout` : `Last time · ${workoutName(reference)}`}</Link>
            <span className="muted"> · {displayDate(reference.workoutDate, true)}</span>
            <p>{reference.sets.map((set) => setLabel(set, unit)).join(' · ')}</p>
          </> : <p className="muted">No previous sets</p>}
        </div>}
        {lastNote?.notes && <div className="previous">
          <Link href={`/workouts/${lastNote.id}`}>Last exercise note</Link>
          <span className="muted"> · {displayDate(lastNote.workoutDate, true)}</span>
          <p className="preserve">{lastNote.notes}</p>
        </div>}
        <SetList sets={exercise.sets} workoutId={id} rowId={exercise.id} mode={mode} editing={editing} unit={unit} />
        {draft && <SetEntry action={addSet.bind(null, id, exercise.id)} initialId={randomUUID()}
          seed={exercise.sets.at(-1) ?? reference?.sets[0]} unit={unit} repsByLoad={store.repsByLoad(exercise.exerciseId)} />}
        {editing ? <details className="disclosure exercise-options">
          <summary>{draft ? 'Exercise notes and order' : 'Exercise notes'}</summary>
          <ActionForm key={exercise.notes ?? ''} saved action={saveExerciseNotes.bind(null, id, exercise.id, mode)}>
            <div className="form-stack">
              <label className="field">Exercise notes<textarea name="notes" defaultValue={exercise.notes ?? ''} maxLength={2500} rows={2} /></label>
              <button className="button">Save notes</button>
            </div>
          </ActionForm>
          {draft && <div className="actions">
            {workout.exercises.length > 1 && <ActionForm action={arrangeExercise.bind(null, id, exercise.id)}>
              <div className="actions"><button className="button subtle" name="move" value="up" disabled={index === 0}>Move up</button>
                <button className="button subtle" name="move" value="down" disabled={index === workout.exercises.length - 1}>Move down</button></div>
            </ActionForm>}
            <ActionForm action={arrangeExercise.bind(null, id, exercise.id)} confirm="Remove this exercise and its logged sets?">
              <button className="button subtle danger" name="move" value="remove">Remove exercise</button>
            </ActionForm>
          </div>}
        </details> : exercise.notes && <p className="muted preserve">{exercise.notes}</p>}
      </section>;
    })}

    {draft && <>
      <section className="exercise-section stack">
        <h2>Add exercise</h2>
        <ExerciseSearch exercises={available} action={addExercise.bind(null, id)} />
      </section>
      <div className="actions workout-actions">
        <ActionForm action={endWorkout.bind(null, id, 'finish')}><button className="button primary">Finish workout</button></ActionForm>
        <ActionForm action={endWorkout.bind(null, id, 'discard')} confirm="Discard this workout and all its logged sets?">
          <button className="button subtle danger">Discard workout</button>
        </ActionForm>
      </div>
    </>}
  </div>;
}
