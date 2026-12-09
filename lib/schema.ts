import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { PlateSetup } from './format';

export const workoutTypes = sqliteTable('workout_types', {
  id: text().primaryKey().notNull(),
  name: text().notNull(),
  normalizedName: text('normalized_name').notNull().unique(),
});

export const workouts = sqliteTable('workouts', {
  id: text().primaryKey().notNull(),
  typeId: text('type_id').references(() => workoutTypes.id),
  title: text(), // Retains custom titles from older databases.
  notes: text(),
  workoutDate: text('workout_date').notNull(),
  createdAt: text('created_at').notNull(),
  completedAt: text('completed_at'),
  sourceWorkoutId: text('source_workout_id'),
}, (table) => [
  uniqueIndex('one_active_workout').on(sql`(1)`).where(sql`${table.completedAt} is null`),
  index('workouts_by_date').on(table.workoutDate, table.completedAt, table.id).where(sql`${table.completedAt} is not null`),
  index('workouts_by_type').on(table.typeId, table.workoutDate, table.completedAt, table.id).where(sql`${table.completedAt} is not null`),
]);

export const exercises = sqliteTable('exercises', {
  id: text().primaryKey().notNull(),
  name: text().notNull(),
  normalizedName: text('normalized_name').notNull().unique(),
  restSeconds: integer('rest_seconds').notNull().default(90),
});

export const workoutExercises = sqliteTable('workout_exercises', {
  id: text().primaryKey().notNull(),
  workoutId: text('workout_id').notNull().references(() => workouts.id, { onDelete: 'cascade' }),
  exerciseId: text('exercise_id').notNull().references(() => exercises.id),
  position: integer().notNull(),
  notes: text(),
  copied: integer({ mode: 'boolean' }).notNull().default(false),
}, (table) => [
  uniqueIndex('workout_exercise_membership').on(table.workoutId, table.exerciseId),
  uniqueIndex('workout_exercise_position').on(table.workoutId, table.position),
  index('exercise_workouts').on(table.exerciseId, table.workoutId),
]);

export const sets = sqliteTable('sets', {
  id: text().primaryKey().notNull(),
  workoutExerciseId: text('workout_exercise_id').notNull().references(() => workoutExercises.id, { onDelete: 'cascade' }),
  position: integer().notNull(),
  reps: integer().notNull(),
  load: integer(),
  plateSetup: text('plate_setup', { mode: 'json' }).$type<PlateSetup>(),
  warmup: integer({ mode: 'boolean' }).notNull().default(false),
}, (table) => [
  uniqueIndex('set_position').on(table.workoutExerciseId, table.position),
  check('positive_reps', sql`typeof(${table.reps}) = 'integer' and ${table.reps} > 0`),
  check('nonnegative_load', sql`${table.load} is null or (typeof(${table.load}) = 'integer' and ${table.load} >= 0)`),
  check('valid_warmup', sql`${table.warmup} in (0, 1)`),
]);

export const settings = sqliteTable('settings', {
  id: integer().primaryKey(),
  unit: text({ enum: ['lb', 'kg'] }).notNull(),
}, (table) => [
  check('single_settings_row', sql`${table.id} = 1`),
  check('supported_unit', sql`${table.unit} in ('lb', 'kg')`),
]);
