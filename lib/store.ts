import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, desc, eq, getTableColumns, isNotNull, isNull, max, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { exercises, sets, settings, workoutExercises, workouts, workoutTypes } from './schema';
import { WorkoutError } from './validation';

const historyOrder = [desc(workouts.workoutDate), desc(workouts.completedAt), desc(workouts.id)] as const;
const summary = {
  id: workouts.id,
  workoutDate: workouts.workoutDate,
  typeId: workouts.typeId,
  typeName: workoutTypes.name,
};

export type LoggedSet = typeof sets.$inferSelect;
export type Unit = 'lb' | 'kg';
type SetInput = Pick<LoggedSet, 'reps' | 'load' | 'warmup'> & Partial<Pick<LoggedSet, 'plateSetup'>>;
type EditMode = 'draft' | 'completed';
export type RepsByLoad = Partial<Record<number, { lastReps: number; bestReps: number }>>;

function today(timeZone: string) {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function createStore(sqlite: Database.Database, timeZone = process.env.TZ || 'America/New_York') {
  const db = drizzle(sqlite);

  function workoutRecord(id: string) {
    return db.select({ ...summary, notes: workouts.notes, completedAt: workouts.completedAt, sourceWorkoutId: workouts.sourceWorkoutId })
      .from(workouts).leftJoin(workoutTypes, eq(workouts.typeId, workoutTypes.id)).where(eq(workouts.id, id)).get();
  }

  function exerciseRows(workoutId: string) {
    return db.select({ ...getTableColumns(workoutExercises), name: exercises.name, restSeconds: exercises.restSeconds }).from(workoutExercises)
      .innerJoin(exercises, eq(workoutExercises.exerciseId, exercises.id))
      .where(eq(workoutExercises.workoutId, workoutId)).orderBy(asc(workoutExercises.position)).all();
  }

  function workout(id: string) {
    const session = workoutRecord(id);
    if (!session) return;
    const logged = db.select({ set: sets }).from(sets).innerJoin(workoutExercises, eq(sets.workoutExerciseId, workoutExercises.id))
      .where(eq(workoutExercises.workoutId, id)).orderBy(asc(sets.position)).all();
    const byExercise = new Map<string, LoggedSet[]>();
    for (const { set } of logged) {
      const group = byExercise.get(set.workoutExerciseId) ?? [];
      group.push(set);
      byExercise.set(set.workoutExerciseId, group);
    }
    return { ...session, exercises: exerciseRows(id).map((row) => ({ ...row, sets: byExercise.get(row.id) ?? [] })) };
  }

  function active() {
    return db.select({ id: workouts.id }).from(workouts).where(isNull(workouts.completedAt)).get()?.id;
  }

  function latestOfType(typeId: string) {
    return db.select({ id: workouts.id }).from(workouts)
      .where(and(eq(workouts.typeId, typeId), isNotNull(workouts.completedAt))).orderBy(...historyOrder).get()?.id;
  }

  function exerciseSessions(exerciseId: string, limit?: number) {
    const query = db.select(summary).from(workoutExercises)
      .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
      .leftJoin(workoutTypes, eq(workouts.typeId, workoutTypes.id))
      .where(and(eq(workoutExercises.exerciseId, exerciseId), isNotNull(workouts.completedAt), sql`exists (
        select 1 from ${sets} where ${sets.workoutExerciseId} = ${workoutExercises.id}
      )`)).orderBy(...historyOrder).$dynamic();
    return (limit ? query.limit(limit) : query).all();
  }

  function exerciseHistory(exerciseId: string) {
    const sessions = exerciseSessions(exerciseId);
    const logged = db.select({ workoutId: workouts.id, set: sets }).from(sets)
      .innerJoin(workoutExercises, eq(sets.workoutExerciseId, workoutExercises.id))
      .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
      .where(and(eq(workoutExercises.exerciseId, exerciseId), isNotNull(workouts.completedAt)))
      .orderBy(asc(sets.position)).all();
    const byWorkout = new Map<string, LoggedSet[]>();
    for (const { workoutId, set } of logged) {
      const group = byWorkout.get(workoutId) ?? [];
      group.push(set);
      byWorkout.set(workoutId, group);
    }
    return sessions.map((session) => ({ ...session, sets: byWorkout.get(session.id) ?? [] }));
  }

  function previousFor(session: NonNullable<ReturnType<typeof workout>>) {
    const source = session.sourceWorkoutId ? workout(session.sourceWorkoutId) : undefined;
    return new Map(session.exercises.map((exercise) => {
      const copiedFrom = exercise.copied ? source?.exercises.find((item) => item.exerciseId === exercise.exerciseId) : undefined;
      if (source && copiedFrom?.sets.length) {
        return [exercise.id, { ...source, sets: copiedFrom.sets, fromType: true }];
      }
      const previous = exerciseSessions(exercise.exerciseId, 1)[0];
      const track = previous && workout(previous.id)?.exercises.find((item) => item.exerciseId === exercise.exerciseId);
      return [exercise.id, previous && track ? { ...previous, sets: track.sets, fromType: false } : undefined];
    }));
  }

  function exerciseRecord(id: string) {
    return db.select().from(exercises).where(eq(exercises.id, id)).get();
  }

  function assertMode(workoutId: string, mode: EditMode) {
    const record = workoutRecord(workoutId);
    if (!record) throw new WorkoutError('This workout no longer exists.');
    if (mode === 'draft' && record.completedAt) throw new WorkoutError('This workout is already finished. Refresh to see the completed workout.');
    if (mode === 'completed' && !record.completedAt) throw new WorkoutError('This workout is still in progress.');
    return record;
  }

  function assertMember(workoutId: string, exerciseRowId: string) {
    const row = db.select().from(workoutExercises)
      .where(and(eq(workoutExercises.workoutId, workoutId), eq(workoutExercises.id, exerciseRowId))).get();
    if (!row) throw new WorkoutError('This exercise is no longer in the workout.');
    return row;
  }

  function write<T>(callback: () => T) {
    return db.transaction(callback, { behavior: 'immediate' });
  }

  function savedSet(exerciseRowId: string, setId: string) {
    return db.select().from(sets).where(and(eq(sets.id, setId), eq(sets.workoutExerciseId, exerciseRowId))).get();
  }

  return {
    active,
    workout,
    previousFor,
    exerciseRecord,
    exerciseHistory,
    lastPlateSetup(exerciseId: string) {
      return db.select({ setup: sets.plateSetup }).from(sets)
        .innerJoin(workoutExercises, eq(workoutExercises.id, sets.workoutExerciseId))
        .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
        .where(and(eq(workoutExercises.exerciseId, exerciseId), isNotNull(workouts.completedAt), isNotNull(sets.plateSetup)))
        .orderBy(...historyOrder, desc(sets.position)).get()?.setup;
    },
    lastExerciseNote(exerciseId: string) {
      return db.select({ ...summary, notes: workoutExercises.notes }).from(workoutExercises)
        .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
        .leftJoin(workoutTypes, eq(workouts.typeId, workoutTypes.id))
        .where(and(eq(workoutExercises.exerciseId, exerciseId), isNotNull(workouts.completedAt), isNotNull(workoutExercises.notes)))
        .orderBy(...historyOrder).get();
    },
    repsByLoad(exerciseId: string): RepsByLoad {
      const matches = db.select({ load: sets.load, reps: max(sets.reps) }).from(sets)
        .innerJoin(workoutExercises, eq(sets.workoutExerciseId, workoutExercises.id))
        .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
        .where(and(eq(workoutExercises.exerciseId, exerciseId), isNotNull(workouts.completedAt),
          isNotNull(sets.load), eq(sets.warmup, false)))
        .groupBy(workouts.id, sets.load).orderBy(...historyOrder).all();
      const result: RepsByLoad = {};
      for (const { load, reps } of matches) {
        if (load === null || reps === null) continue;
        const previous = result[load];
        if (previous) previous.bestReps = Math.max(previous.bestReps, reps);
        else result[load] = { lastReps: reps, bestReps: reps };
      }
      return result;
    },
    date: () => today(timeZone),
    unit() {
      const setting = db.select().from(settings).where(eq(settings.id, 1)).get();
      if (!setting) throw new Error('Database has not been initialized');
      return setting.unit;
    },
    history(page: number, pageSize: number, typeId?: string) {
      return db.select({ ...summary, exerciseCount: sql<number>`(
        select count(*) from ${workoutExercises} where ${workoutExercises.workoutId} = ${workouts.id}
      )` }).from(workouts).leftJoin(workoutTypes, eq(workouts.typeId, workoutTypes.id))
        .where(and(isNotNull(workouts.completedAt), typeId ? eq(workouts.typeId, typeId) : undefined))
        .orderBy(...historyOrder).limit(pageSize + 1).offset((page - 1) * pageSize).all();
    },
    types() {
      return db.select().from(workoutTypes).orderBy(asc(workoutTypes.normalizedName)).all();
    },
    latestWorkout(typeId: string) {
      const latest = latestOfType(typeId);
      return latest ? workout(latest) : undefined;
    },
    exerciseList() {
      return db.select({ id: exercises.id, name: exercises.name }).from(exercises).orderBy(asc(exercises.normalizedName)).all();
    },
    start(input: { typeId?: string; typeName?: string; workoutDate: string; sourceId?: string }) {
      return write(() => {
        const draft = active();
        if (draft) return draft;
        let typeId = input.typeId;
        if (input.typeName) {
          const normalizedName = input.typeName.toLowerCase();
          db.insert(workoutTypes).values({ id: randomUUID(), name: input.typeName, normalizedName }).onConflictDoNothing().run();
          typeId = db.select().from(workoutTypes).where(eq(workoutTypes.normalizedName, normalizedName)).get()?.id;
        }
        if (typeId && !db.select().from(workoutTypes).where(eq(workoutTypes.id, typeId)).get()) {
          throw new WorkoutError('Choose an existing workout type.');
        }
        const source = input.sourceId ? workoutRecord(input.sourceId) : undefined;
        if (input.sourceId && (!source?.completedAt || !typeId || source.typeId !== typeId)) {
          throw new WorkoutError('The previous workout has changed. Refresh this page and try again.');
        }
        const id = randomUUID();
        db.insert(workouts).values({ id, typeId, workoutDate: input.workoutDate,
          createdAt: new Date().toISOString(), sourceWorkoutId: source?.id }).run();
        if (source) {
          const rows = exerciseRows(source.id);
          if (rows.length) db.insert(workoutExercises).values(rows.map(({ exerciseId, position }) => ({
            id: randomUUID(), workoutId: id, exerciseId, position, copied: true,
          }))).run();
        }
        return id;
      });
    },
    addExercise(workoutId: string, input: { exerciseId?: string; name?: string }) {
      return write(() => {
        assertMode(workoutId, 'draft');
        let exerciseId = input.exerciseId;
        if (input.name) {
          const normalizedName = input.name.toLowerCase();
          db.insert(exercises).values({ id: randomUUID(), name: input.name, normalizedName }).onConflictDoNothing().run();
          exerciseId = db.select().from(exercises).where(eq(exercises.normalizedName, normalizedName)).get()?.id;
        }
        if (!exerciseId || !exerciseRecord(exerciseId)) throw new WorkoutError('Choose or enter an exercise.');
        const existing = db.select().from(workoutExercises)
          .where(and(eq(workoutExercises.workoutId, workoutId), eq(workoutExercises.exerciseId, exerciseId))).get();
        if (existing) return existing.id;
        const last = db.select({ position: max(workoutExercises.position) }).from(workoutExercises)
          .where(eq(workoutExercises.workoutId, workoutId)).get()?.position ?? 0;
        const id = randomUUID();
        db.insert(workoutExercises).values({ id, workoutId, exerciseId, position: last + 1 }).run();
        return id;
      });
    },
    addSet(workoutId: string, exerciseRowId: string, id: string, values: SetInput) {
      return write(() => {
        assertMember(workoutId, exerciseRowId);
        const existing = savedSet(exerciseRowId, id);
        if (existing) return existing;
        assertMode(workoutId, 'draft');
        const last = db.select({ position: max(sets.position) }).from(sets)
          .where(eq(sets.workoutExerciseId, exerciseRowId)).get()?.position ?? 0;
        return db.insert(sets).values({ id, workoutExerciseId: exerciseRowId, position: last + 1, ...values }).returning().get();
      });
    },
    correctSet(workoutId: string, exerciseRowId: string, setId: string, mode: EditMode, values?: SetInput) {
      return write(() => {
        assertMode(workoutId, mode);
        const member = assertMember(workoutId, exerciseRowId);
        const set = savedSet(exerciseRowId, setId);
        if (!set) {
          if (!values) return member.exerciseId;
          throw new WorkoutError('This set no longer exists.');
        }
        if (values) {
          db.update(sets).set({ ...values, plateSetup: values.plateSetup ?? null }).where(eq(sets.id, setId)).run();
        } else {
          if (mode === 'completed') {
            const total = db.select({ count: sql<number>`count(*)` }).from(sets)
              .innerJoin(workoutExercises, eq(sets.workoutExerciseId, workoutExercises.id))
              .where(eq(workoutExercises.workoutId, workoutId)).get()?.count;
            if (total === 1) throw new WorkoutError('Keep at least one set in a completed workout.');
          }
          db.delete(sets).where(eq(sets.id, setId)).run();
          if (mode === 'completed' && !db.select({ id: sets.id }).from(sets).where(eq(sets.workoutExerciseId, exerciseRowId)).get()) {
            db.delete(workoutExercises).where(eq(workoutExercises.id, exerciseRowId)).run();
          }
        }
        return member.exerciseId;
      });
    },
    changeWorkout(workoutId: string, mode: EditMode, values: { notes: string; workoutDate: string }) {
      return write(() => {
        assertMode(workoutId, mode);
        db.update(workouts).set({ workoutDate: values.workoutDate, notes: values.notes || null }).where(eq(workouts.id, workoutId)).run();
      });
    },
    changeExerciseNotes(workoutId: string, rowId: string, mode: EditMode, notes: string) {
      return write(() => {
        assertMode(workoutId, mode);
        assertMember(workoutId, rowId);
        db.update(workoutExercises).set({ notes: notes || null }).where(eq(workoutExercises.id, rowId)).run();
      });
    },
    changeExerciseRest(workoutId: string, rowId: string, seconds: number) {
      return write(() => {
        assertMode(workoutId, 'draft');
        const { exerciseId } = assertMember(workoutId, rowId);
        db.update(exercises).set({ restSeconds: seconds }).where(eq(exercises.id, exerciseId)).run();
      });
    },
    arrangeExercise(workoutId: string, rowId: string, move: 'up' | 'down' | 'remove') {
      return write(() => {
        assertMode(workoutId, 'draft');
        const row = assertMember(workoutId, rowId);
        if (move === 'remove') {
          db.delete(workoutExercises).where(eq(workoutExercises.id, rowId)).run();
          return;
        }
        const rows = exerciseRows(workoutId);
        const index = rows.findIndex(({ id }) => id === rowId);
        const neighbor = rows[index + (move === 'up' ? -1 : 1)];
        if (!neighbor) return;
        db.update(workoutExercises).set({ position: -1 }).where(eq(workoutExercises.id, rowId)).run();
        db.update(workoutExercises).set({ position: row.position }).where(eq(workoutExercises.id, neighbor.id)).run();
        db.update(workoutExercises).set({ position: neighbor.position }).where(eq(workoutExercises.id, rowId)).run();
      });
    },
    finish(workoutId: string) {
      return write(() => {
        const session = workout(workoutId);
        if (!session) throw new WorkoutError('This workout no longer exists.');
        if (session.completedAt) return;
        if (!session.exercises.some((item) => item.sets.length)) throw new WorkoutError('Log at least one set before finishing.');
        for (const exercise of session.exercises) {
          if (exercise.sets.length === 0) db.delete(workoutExercises).where(eq(workoutExercises.id, exercise.id)).run();
        }
        db.update(workouts).set({ completedAt: new Date().toISOString() }).where(eq(workouts.id, workoutId)).run();
      });
    },
    discard(workoutId: string) {
      return write(() => {
        if (!workoutRecord(workoutId)) return;
        assertMode(workoutId, 'draft');
        db.delete(workouts).where(eq(workouts.id, workoutId)).run();
      });
    },
  };
}

export type Workout = NonNullable<ReturnType<ReturnType<typeof createStore>['workout']>>;
