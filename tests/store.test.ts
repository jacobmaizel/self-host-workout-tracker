import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { openDatabase } from '../scripts/sqlite.mjs';
import { bestSet, loadInput, plateLoad, workingSetStats, workoutName } from '../lib/format';
import { createStore } from '../lib/store';
import { setFields } from '../lib/validation';

function setup(context: TestContext) {
  const sqlite = openDatabase(':memory:');
  context.after(() => sqlite.close());
  migrate(drizzle(sqlite), { migrationsFolder: 'drizzle' });
  sqlite.prepare("insert into settings (id, unit) values (1, 'lb')").run();
  return { store: createStore(sqlite), sqlite };
}

const date = (value: string) => ({ workoutDate: value });

test('same-type history seeds an empty draft, while manually added movements use their latest performance', (context) => {
  const { store } = setup(context);
  const older = store.start({ ...date('2026-12-01'), typeName: 'Arms' });
  const olderCurl = store.addExercise(older, { name: 'Curl' });
  store.addSet(older, olderCurl, randomUUID(), { warmup: false, load: 1500, reps: 8 });
  store.finish(older);

  const typeId = store.types()[0].id;
  const arms = store.start({ ...date('2026-12-02'), typeId });
  const curl = store.addExercise(arms, { name: 'curl' });
  const press = store.addExercise(arms, { name: 'Press' });
  store.arrangeExercise(arms, press, 'up');
  store.addSet(arms, curl, randomUUID(), { warmup: false, load: 1750, reps: 10 });
  store.addSet(arms, press, randomUUID(), { warmup: false, load: 2000, reps: 7 });
  store.addExercise(arms, { name: 'Empty' });
  store.finish(arms);
  assert.equal(store.workout(arms)?.exercises.length, 2);

  const quick = store.start(date('2026-12-03'));
  const quickCurl = store.addExercise(quick, { name: 'CURL' });
  const row = store.addExercise(quick, { name: 'Row' });
  store.addSet(quick, quickCurl, randomUUID(), { warmup: false, load: 2500, reps: 4 });
  store.addSet(quick, row, randomUUID(), { warmup: false, load: 3500, reps: 9 });
  store.finish(quick);

  assert.equal(store.latestWorkout(typeId)?.id, arms);
  const draft = store.start({ ...date('2026-12-04'), typeId, sourceId: arms });
  const manual = store.addExercise(draft, { name: 'row' });
  const workout = store.workout(draft)!;
  assert.deepEqual(workout.exercises.map(({ name, sets }) => [name, sets.length]), [['Press', 0], ['Curl', 0], ['Row', 0]]);
  const prior = store.previousFor(workout);
  assert.equal(prior.get(workout.exercises[1].id)?.id, arms);
  assert.equal(prior.get(workout.exercises[1].id)?.sets[0].load, 1750);
  assert.equal(prior.get(manual)?.id, quick);
  assert.equal(prior.get(manual)?.fromType, false);
});

test('retries return the original saved set and a late draft write cannot modify a finished workout', (context) => {
  const { store } = setup(context);
  const workout = store.start(date('2026-12-01'));
  assert.equal(store.start(date('2026-12-02')), workout);
  assert.throws(() => store.finish(workout), /Log at least one set/);
  const row = store.addExercise(workout, { name: 'Pull-up' });
  const submission = randomUUID();
  const original = store.addSet(workout, row, submission, { warmup: false, load: null, reps: 5 });
  assert.deepEqual(store.addSet(workout, row, submission, { warmup: false, load: 0, reps: 7 }), original);
  assert.equal(store.workout(workout)?.exercises[0].sets.length, 1);
  store.finish(workout);
  assert.deepEqual(store.addSet(workout, row, submission, { warmup: false, load: null, reps: 5 }), original);
  assert.throws(() => store.addSet(workout, row, randomUUID(), { warmup: false, load: null, reps: 5 }), /already finished/);
  assert.throws(() => store.correctSet(workout, row, original.id, 'completed'), /Keep at least one set/);
  assert.equal(store.history(1, 20)[0].exerciseCount, 1);
});

test('progression excludes drafts, uses the stable same-day order, and reflects corrections', (context) => {
  const { store, sqlite } = setup(context);
  const first = store.start(date('2026-12-07'));
  const firstRow = store.addExercise(first, { name: 'Dip' });
  const firstSet = store.addSet(first, firstRow, randomUUID(), { warmup: false, load: 1250, reps: 5 });
  const best = store.addSet(first, firstRow, randomUUID(), { warmup: false, load: 1250, reps: 8 });
  store.addSet(first, firstRow, randomUUID(), { warmup: false, load: 1250, reps: 8 });
  store.addSet(first, firstRow, randomUUID(), { warmup: false, load: null, reps: 6 });
  store.finish(first);
  sqlite.prepare('update workouts set completed_at = ? where id = ?').run('2026-12-07T12:00:00.000Z', first);
  const second = store.start(date('2026-12-07'));
  const secondRow = store.addExercise(second, { name: 'Dip' });
  store.addSet(second, secondRow, randomUUID(), { warmup: false, load: null, reps: 10 });
  const exerciseId = store.exerciseList()[0].id;
  assert.deepEqual(store.exerciseHistory(exerciseId).map(({ id }) => id), [first]);
  store.finish(second);
  sqlite.prepare('update workouts set completed_at = ? where id = ?').run('2026-12-07T13:00:00.000Z', second);
  const [unweighted, mixed] = store.exerciseHistory(exerciseId);
  assert.deepEqual([unweighted.id, mixed.id], [second, first]);
  assert.equal(bestSet(unweighted.sets), undefined);
  assert.equal(bestSet(mixed.sets)?.id, best.id);
  assert.equal(workingSetStats(mixed.sets).reps, 27);
  store.correctSet(first, firstRow, firstSet.id, 'completed', { warmup: false, load: 1500, reps: 6 });
  const refreshed = store.exerciseHistory(exerciseId)[1];
  assert.equal(bestSet(refreshed.sets)?.load, 1500);
  assert.equal(workingSetStats(refreshed.sets).reps, 28);
});

test('set input distinguishes unweighted, zero and fractional loads', () => {
  assert.deepEqual(setFields.parse({ load: '', reps: '10' }), { load: null, reps: 10 });
  assert.deepEqual(setFields.parse({ load: '0', reps: '10' }), { load: 0, reps: 10 });
  assert.deepEqual(setFields.parse({ load: '2,25', reps: '10' }), { load: 225, reps: 10 });
  assert.equal(setFields.safeParse({ load: '3.141', reps: '0' }).success, false);
});

test('plate entry counts the bar once and each plate twice', () => {
  const total = plateLoad('45', '45 + 10');
  assert.equal(total, 15500);
  assert.equal(setFields.parse({ load: loadInput(total), reps: '5' }).load, 15500);
  assert.equal(plateLoad('20', '20 + 20 + 1,25'), 10250);
  assert.equal(plateLoad('45', ''), 4500);
  assert.equal(plateLoad('0', '2.5'), 500);
});

test('plate entry rejects missing, invalid or out-of-range weights', () => {
  assert.equal(plateLoad('', '45'), undefined);
  assert.equal(plateLoad('45', '45 +'), undefined);
  assert.equal(plateLoad('45', '0'), undefined);
  assert.equal(plateLoad('45', '-10'), undefined);
  assert.equal(plateLoad('99999.99', '0.01'), undefined);
});

test('weight comparisons and progression use completed working sets and keep the last exercise note', (context) => {
  const { store } = setup(context);
  const first = store.start(date('2026-12-04'));
  const firstRow = store.addExercise(first, { name: 'Dumbbell curl' });
  store.changeExerciseNotes(first, firstRow, 'draft', 'Seat at 5');
  store.addSet(first, firstRow, randomUUID(), { load: 2500, reps: 10, warmup: false });
  store.finish(first);

  const second = store.start(date('2026-12-05'));
  const secondRow = store.addExercise(second, { name: 'Dumbbell curl' });
  store.addSet(second, secondRow, randomUUID(), { load: 2500, reps: 8, warmup: false });
  const warmup = store.addSet(second, secondRow, randomUUID(), { load: 2500, reps: 12, warmup: true });
  store.addSet(second, secondRow, randomUUID(), { load: 3000, reps: 6, warmup: true });
  store.finish(second);

  const draft = store.start(date('2026-12-06'));
  const draftRow = store.addExercise(draft, { name: 'Dumbbell curl' });
  store.changeExerciseNotes(draft, draftRow, 'draft', 'New seat setting');
  store.addSet(draft, draftRow, randomUUID(), { load: 2500, reps: 15, warmup: false });
  const exerciseId = store.exerciseList()[0].id;
  assert.deepEqual(store.repsByLoad(exerciseId), { 2500: { lastReps: 8, bestReps: 10 } });
  assert.equal(store.lastExerciseNote(exerciseId)?.notes, 'Seat at 5');
  assert.equal(store.lastExerciseNote(exerciseId)?.id, first);

  const latest = store.exerciseHistory(exerciseId)[0];
  assert.equal(latest.sets.length, 3);
  assert.equal(workingSetStats(latest.sets).reps, 8);
  assert.equal(workingSetStats(latest.sets).best?.load, 2500);
  assert.equal(workingSetStats(latest.sets.filter((set) => set.warmup)).hasWorkingSets, false);
  store.correctSet(second, secondRow, warmup.id, 'completed', { load: 2500, reps: 12, warmup: false });
  assert.deepEqual(store.repsByLoad(exerciseId), { 2500: { lastReps: 12, bestReps: 12 } });
});

test('history filters by type before paginating', (context) => {
  const { store } = setup(context);
  const complete = (workoutDate: string, typeName?: string) => {
    const workout = store.start({ ...date(workoutDate), typeName });
    const row = store.addExercise(workout, { name: 'Press' });
    store.addSet(workout, row, randomUUID(), { load: 2500, reps: 8, warmup: false });
    store.finish(workout);
    return workout;
  };
  const first = complete('2026-12-01', 'Arms');
  complete('2026-12-02', 'Legs');
  const second = complete('2026-12-03', 'Arms');
  const quick = complete('2026-12-04');
  const typeId = store.types().find((type) => type.name === 'Arms')?.id;
  assert.ok(typeId);
  assert.equal(store.history(1, 1)[0].id, quick);
  assert.deepEqual(store.history(1, 1, typeId).map(({ id }) => id), [second, first]);
  assert.deepEqual(store.history(2, 1, typeId).map(({ id }) => id), [first]);
});

test('workout details use the type and preserve titles stored by older versions', (context) => {
  const { store, sqlite } = setup(context);
  const workoutId = store.start({ ...date('2026-12-07'), typeName: 'Arms' });
  sqlite.prepare('update workouts set title = ? where id = ?').run('Arms at home', workoutId);
  store.changeWorkout(workoutId, 'draft', { workoutDate: '2026-12-06', notes: 'Moved to Sunday' });

  const workout = store.workout(workoutId)!;
  assert.equal(workoutName(workout), 'Arms');
  assert.equal(workout.workoutDate, '2026-12-06');
  assert.equal(workout.notes, 'Moved to Sunday');
  assert.deepEqual(sqlite.prepare('select title from workouts where id = ?').get(workoutId), { title: 'Arms at home' });
  assert.equal(workoutName({ typeName: null }), 'Quick workout');
});
