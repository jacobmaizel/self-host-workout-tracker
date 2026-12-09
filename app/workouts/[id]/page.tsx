import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { addExercise, addSet, arrangeExercise, correctSet, endWorkout, saveExerciseNotes, saveExerciseRest, saveWorkoutNotes } from '@/app/actions';
import { ExerciseSearch } from '@/components/exercise-search';
import { ActionForm, SetCorrection, SetEntry } from '@/components/forms';
import { RestTimer } from '@/components/rest-timer';
import { getStore } from '@/lib/db';
import { displayDate, loadInput, plateSetupLabel, setLabel, workoutName } from '@/lib/format';
import type { LoggedSet, Unit, Workout } from '@/lib/store';

function SetList({ sets, workoutId, rowId, mode, editing, unit }: {
  sets: LoggedSet[]; workoutId: string; rowId: string; mode: 'draft' | 'completed'; editing: boolean; unit: Unit;
}) {
  if (!sets.length) return <p className="empty-sets muted">No sets logged yet.</p>;
  return <div className="set-log" data-editable={editing || undefined}>
    <div className="set-grid set-head" aria-hidden="true">
      <span>Set</span><span>Weight ({unit})</span><span>Reps</span>
    </div>
    <ol className="logged-sets">
      {sets.map((set, index) => {
        const values = <>
          <span className="set-number"><span className="sr-only">Set </span>{index + 1}</span>
          {set.load === null ? <span className="muted"><span aria-hidden="true">—</span><span className="sr-only">Unweighted</span></span>
            : <span>{loadInput(set.load)}<span className="sr-only"> {unit}</span></span>}
          <span>{set.reps}<span className="sr-only"> {set.reps === 1 ? 'rep' : 'reps'}</span>
            {set.warmup && <span className="set-kind">Warm-up</span>}
          </span>
        </>;
        const breakdown = set.plateSetup && <span className="set-plates muted">{plateSetupLabel(set.plateSetup, unit)}</span>;
        return <li key={set.id}>
          {editing ? <details className="set-edit">
            <summary className="set-grid">{values}<span className="set-edit-label">Edit</span>{breakdown}</summary>
            <SetCorrection key={JSON.stringify([set.id, set.load, set.reps, set.warmup, set.plateSetup])} set={set} unit={unit}
              action={correctSet.bind(null, workoutId, rowId, set.id, mode)} />
          </details> : <div className="set-grid">{values}{breakdown}</div>}
        </li>;
      })}
    </ol>
  </div>;
}

function WorkoutNotes({ workout, mode }: { workout: Workout; mode: 'completed' | 'draft' }) {
  return <details className="disclosure" open={mode === 'completed' || undefined}>
    <summary>Workout details</summary>
    <ActionForm action={saveWorkoutNotes.bind(null, workout.id, mode)} saved>
      <div className="form-stack">
        <label className="field">Workout date<input key={workout.workoutDate} type="date" name="workoutDate" defaultValue={workout.workoutDate} required /></label>
        <label className="field">Workout notes<textarea key={workout.notes ?? ''} name="notes" defaultValue={workout.notes ?? ''} maxLength={2500} rows={3} /></label>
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

  return <div className={`page stack${draft ? ' workout-page' : ''}`}>
    <Link className="back" href="/">‹ Workouts</Link>
    <div className="page-heading">
      <div><h1>{workoutName(workout)}</h1><div className="muted heading-detail">
        <time dateTime={workout.workoutDate}>{displayDate(workout.workoutDate)}</time>
        {draft && <span className="status-pill">In progress</span>}
      </div></div>
      {!draft && <Link className="button" href={editing ? `/workouts/${id}` : `/workouts/${id}?edit=1`}>{editing ? 'Done editing' : 'Edit workout'}</Link>}
    </div>
    {draft && workout.exercises.length > 0 && <nav className="workout-jump" aria-label="Jump to an exercise">
      <ul>
        {workout.exercises.length > 1 && workout.exercises.map((exercise) =>
          <li key={exercise.id}><a href={`#exercise-${exercise.id}`}>{exercise.name}</a></li>)}
        <li><a className="jump-add" href="#add-exercise">Add exercise</a></li>
      </ul>
    </nav>}
    {!draft && (editing ? <WorkoutNotes workout={workout} mode={mode} />
      : workout.notes && <p className="panel panel-body preserve">{workout.notes}</p>)}

    {workout.exercises.map((exercise, index) => {
      const reference = previous?.get(exercise.id);
      const lastNote = draft ? store.lastExerciseNote(exercise.exerciseId) : undefined;
      const log = <SetList sets={exercise.sets} workoutId={id} rowId={exercise.id} mode={mode} editing={editing} unit={unit} />;
      return <section className="panel exercise-section" key={exercise.id} id={`exercise-${exercise.id}`} tabIndex={-1}>
        <div className="exercise-header">
          <h2><Link href={`/exercises/${exercise.exerciseId}`}>{exercise.name}</Link></h2>
        </div>
        {draft ? <div className="panel-body exercise-comparison">
          <div className="exercise-entry">
            <SetEntry action={addSet.bind(null, id, exercise.id)} initialId={randomUUID()}
              seed={exercise.sets.at(-1) ?? reference?.sets[0]}
              defaultPlates={exercise.sets.findLast((set) => set.plateSetup)?.plateSetup ?? store.lastPlateSetup(exercise.exerciseId)}
              unit={unit} repsByLoad={store.repsByLoad(exercise.exerciseId)} />
            <RestTimer exercise={exercise.name} seconds={exercise.restSeconds} saveDuration={saveExerciseRest.bind(null, id, exercise.id)} />
          </div>
          <div className="exercise-reference">
            {reference ? <div>
              <Link href={`/workouts/${reference.id}`}>
                {reference.fromType ? `Last ${reference.typeName} workout` : `Last time · ${workoutName(reference)}`}</Link>
              <time className="muted" dateTime={reference.workoutDate}> · {displayDate(reference.workoutDate, true)}</time>
              <p className="reference-sets">{reference.sets.map((set) => setLabel(set, unit)).join(' · ')}</p>
            </div> : <p className="muted">No previous sets</p>}
            {lastNote?.notes && <div>
              <Link href={`/workouts/${lastNote.id}`}>Last exercise note</Link>
              <time className="muted" dateTime={lastNote.workoutDate}> · {displayDate(lastNote.workoutDate, true)}</time>
              <p className="preserve">{lastNote.notes}</p>
            </div>}
          </div>
          <div className="exercise-today">
            <h3>Today’s sets</h3>
            {log}
          </div>
        </div> : <div className="panel-body">{log}</div>}
        {editing ? <details className="disclosure exercise-options">
          <summary>{draft ? 'Exercise notes and order' : 'Exercise notes'}</summary>
          <ActionForm saved action={saveExerciseNotes.bind(null, id, exercise.id, mode)}>
            <div className="form-stack">
              <label className="field">Exercise notes<textarea key={exercise.notes ?? ''} name="notes" defaultValue={exercise.notes ?? ''} maxLength={2500} rows={2} /></label>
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
        </details> : exercise.notes && <p className="panel-footer muted preserve">{exercise.notes}</p>}
      </section>;
    })}

    {draft && <>
      <section className="panel exercise-section" id="add-exercise" tabIndex={-1}>
        <div className="exercise-header"><h2>Add exercise</h2></div>
        <div className="panel-body"><ExerciseSearch exercises={available} action={addExercise.bind(null, id)} /></div>
      </section>
      <WorkoutNotes workout={workout} mode={mode} />
      <div className="actions workout-actions">
        <ActionForm action={endWorkout.bind(null, id, 'finish')}><button className="button primary">Finish workout</button></ActionForm>
        <ActionForm action={endWorkout.bind(null, id, 'discard')} confirm="Discard this workout and all its logged sets?">
          <button className="button subtle danger">Discard workout</button>
        </ActionForm>
      </div>
    </>}
  </div>;
}
