CREATE TABLE `exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exercises_normalized_name_unique` ON `exercises` (`normalized_name`);--> statement-breakpoint
CREATE TABLE `sets` (
	`id` text PRIMARY KEY NOT NULL,
	`workout_exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`reps` integer NOT NULL,
	`load` integer,
	FOREIGN KEY (`workout_exercise_id`) REFERENCES `workout_exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "positive_reps" CHECK(typeof("sets"."reps") = 'integer' and "sets"."reps" > 0),
	CONSTRAINT "nonnegative_load" CHECK("sets"."load" is null or (typeof("sets"."load") = 'integer' and "sets"."load" >= 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `set_position` ON `sets` (`workout_exercise_id`,`position`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`unit` text NOT NULL,
	CONSTRAINT "single_settings_row" CHECK("settings"."id" = 1),
	CONSTRAINT "supported_unit" CHECK("settings"."unit" in ('lb', 'kg'))
);
--> statement-breakpoint
CREATE TABLE `workout_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`workout_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`notes` text,
	`copied` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workout_exercise_membership` ON `workout_exercises` (`workout_id`,`exercise_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `workout_exercise_position` ON `workout_exercises` (`workout_id`,`position`);--> statement-breakpoint
CREATE INDEX `exercise_workouts` ON `workout_exercises` (`exercise_id`,`workout_id`);--> statement-breakpoint
CREATE TABLE `workout_types` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workout_types_normalized_name_unique` ON `workout_types` (`normalized_name`);--> statement-breakpoint
CREATE TABLE `workouts` (
	`id` text PRIMARY KEY NOT NULL,
	`type_id` text,
	`title` text,
	`notes` text,
	`workout_date` text NOT NULL,
	`created_at` text NOT NULL,
	`completed_at` text,
	`source_workout_id` text,
	FOREIGN KEY (`type_id`) REFERENCES `workout_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_workout` ON `workouts` ((1)) WHERE "workouts"."completed_at" is null;--> statement-breakpoint
CREATE INDEX `workouts_by_date` ON `workouts` (`workout_date`,`completed_at`,`id`) WHERE "workouts"."completed_at" is not null;--> statement-breakpoint
CREATE INDEX `workouts_by_type` ON `workouts` (`type_id`,`workout_date`,`completed_at`,`id`) WHERE "workouts"."completed_at" is not null;