'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getStore } from '@/lib/db';
import type { PlateSetup } from '@/lib/format';
import { date, id, name, notes, restDuration, setFields, WorkoutError } from '@/lib/validation';

export type FormResult = { ok?: boolean; error?: string };
export type SetResult = FormResult & { saved?: { reps: number; load: number | null; plateSetup: PlateSetup | null; warmup: boolean; nextId: string } };

const modeSchema = z.enum(['draft', 'completed']);

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new WorkoutError(result.error.issues[0]?.message || 'Check the form.');
  return result.data;
}

function field(form: FormData, key: string) {
  return form.get(key) ?? '';
}

function attempt<T extends FormResult>(operation: () => T): T | { error: string } {
  try {
    return operation();
  } catch (error) {
    if (error instanceof WorkoutError) return { error: error.message };
    console.error(error);
    return { error: 'Could not save. Try again.' };
  }
}

function refreshWorkout(id: string, exerciseId?: string) {
  revalidatePath(`/workouts/${id}`);
  revalidatePath('/');
  revalidatePath('/workouts/new');
  if (exerciseId) revalidatePath(`/exercises/${exerciseId}`);
}

export async function startWorkout(_state: FormResult, form: FormData): Promise<FormResult> {
  const result = attempt(() => {
    const typeId = field(form, 'typeId');
    const typeName = field(form, 'typeName');
    const sourceId = field(form, 'sourceId');
    const workoutId = getStore().start({
      typeId: typeId ? parse(id, typeId) : undefined,
      typeName: field(form, 'createType') ? parse(name, typeName) : undefined,
      workoutDate: parse(date, field(form, 'workoutDate')),
      sourceId: sourceId ? parse(id, sourceId) : undefined,
    });
    refreshWorkout(workoutId);
    return { ok: true, workoutId };
  });
  if ('workoutId' in result) redirect(`/workouts/${result.workoutId}`);
  return result;
}

export async function addExercise(workoutId: string, _state: FormResult, form: FormData): Promise<FormResult> {
  return attempt(() => {
    const params = field(form, 'create')
      ? { name: parse(name, field(form, 'name')) }
      : { exerciseId: parse(id, field(form, 'exerciseId')) };
    getStore().addExercise(parse(id, workoutId), params);
    refreshWorkout(workoutId);
    revalidatePath('/exercises');
    return { ok: true };
  });
}

function setValues(form: FormData) {
  return {
    ...parse(setFields, { reps: field(form, 'reps'), load: field(form, 'load'), plateSetup: field(form, 'plateSetup') }),
    warmup: field(form, 'warmup') === 'on',
  };
}

export async function addSet(workoutId: string, rowId: string, _state: SetResult, form: FormData): Promise<SetResult> {
  return attempt(() => {
    const saved = getStore().addSet(parse(id, workoutId), parse(id, rowId), parse(id, field(form, 'submissionId')), setValues(form));
    refreshWorkout(workoutId);
    return { ok: true, saved: { reps: saved.reps, load: saved.load, plateSetup: saved.plateSetup, warmup: saved.warmup, nextId: randomUUID() } };
  });
}

export async function correctSet(workoutId: string, rowId: string, setId: string, mode: string, _state: FormResult, form: FormData): Promise<FormResult> {
  return attempt(() => {
    const values = field(form, 'remove') ? undefined : setValues(form);
    const exerciseId = getStore().correctSet(parse(id, workoutId), parse(id, rowId), parse(id, setId), parse(modeSchema, mode), values);
    refreshWorkout(workoutId, exerciseId);
    return { ok: true };
  });
}

export async function saveWorkoutNotes(workoutId: string, mode: string, _state: FormResult, form: FormData): Promise<FormResult> {
  return attempt(() => {
    getStore().changeWorkout(parse(id, workoutId), parse(modeSchema, mode), {
      notes: parse(notes, field(form, 'notes')),
      workoutDate: parse(date, field(form, 'workoutDate')),
    });
    refreshWorkout(workoutId);
    revalidatePath('/exercises/[id]', 'page');
    return { ok: true };
  });
}

export async function saveExerciseNotes(workoutId: string, rowId: string, mode: string, _state: FormResult, form: FormData): Promise<FormResult> {
  return attempt(() => {
    getStore().changeExerciseNotes(parse(id, workoutId), parse(id, rowId), parse(modeSchema, mode), parse(notes, field(form, 'notes')));
    refreshWorkout(workoutId);
    return { ok: true };
  });
}

export async function saveExerciseRest(workoutId: string, rowId: string, _state: FormResult, form: FormData): Promise<FormResult> {
  return attempt(() => {
    getStore().changeExerciseRest(parse(id, workoutId), parse(id, rowId), parse(restDuration, field(form, 'restSeconds')));
    revalidatePath(`/workouts/${workoutId}`);
    return { ok: true };
  });
}

export async function arrangeExercise(workoutId: string, rowId: string, _state: FormResult, form: FormData): Promise<FormResult> {
  return attempt(() => {
    const move = parse(z.enum(['up', 'down', 'remove']), field(form, 'move'));
    getStore().arrangeExercise(parse(id, workoutId), parse(id, rowId), move);
    refreshWorkout(workoutId);
    return { ok: true };
  });
}

export async function endWorkout(workoutId: string, intent: 'finish' | 'discard'): Promise<FormResult> {
  const result = attempt(() => {
    const storedId = parse(id, workoutId);
    if (intent === 'finish') {
      getStore().finish(storedId);
      revalidatePath('/exercises/[id]', 'page');
    } else if (intent === 'discard') {
      getStore().discard(storedId);
    } else {
      throw new WorkoutError('Choose how to end this workout.');
    }
    refreshWorkout(workoutId);
    return { ok: true };
  });
  if ('ok' in result) redirect(intent === 'finish' ? `/workouts/${workoutId}` : '/');
  return result;
}
