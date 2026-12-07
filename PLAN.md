# Raspberry Pi workout tracker

## Goal

Build a single-user workout notebook that opens in a phone browser. The home page is a list of completed workouts. During a session, the app should make it quick to see what you did last time, enter today's sets, and check how an individual exercise has changed over time. Package the app as a Docker Compose service with persistent SQLite storage and an ARM64 build for the Pi.

## Screens and workflows

| Route | What it does |
| --- | --- |
| `/` | Completed workouts, newest workout date first. Each row shows the date, workout type or title, and exercise count. A `Start workout` or `Resume workout` button sits above the list. Add a `Load older` link once the first page fills. |
| `/workouts/new` | Choose a saved type such as `Arms`, create a type by name, or start a quick workout without a type. Preview the latest completed session of the chosen type before starting. |
| `/workouts/[id]` | For an active workout, log sets and manage the exercise list. For a completed workout, show its date, notes, exercises, and every set in saved order, with an explicit edit action for corrections. Each exercise name links to its progression page. |
| `/exercises` | Search the exercises you have logged or created and jump to their history. Reuse the same exercise search when adding one to a workout. |
| `/exercises/[id]` | Show the exercise's most recent performance, basic charts, and a dated set history with links back to the originating workouts. |

### Start an Arms workout

1. Tap `Start workout` and choose `Arms`. The app finds the latest completed Arms workout by workout date and shows its date, exercise order, and sets. A brand-new type starts with an empty exercise list.
2. Tap `Start with these exercises` to copy the exercise list and order into an empty workout. Each exercise shows the sets from that prior Arms session under `Last Arms workout`. There is also a `Start blank` option for the selected type.
3. For an exercise added manually, or one that had no saved sets in the previous Arms session, show the latest completed performance of that exercise from any workout, with its date and workout type. Quick workouts use this same lookup. A new exercise shows `No previous sets`.

Workout types are reusable names. The previous completed session supplies the suggested exercise list, so the next Arms workout follows what you actually did most recently. Prior sets are available as a reference while you train.

### Log and finish

- Pick an existing exercise or create one inline. Keep exercise identity consistent across workout types, so a dumbbell curl logged on either day contributes to the same history. Use distinct names for variants you want to track separately.
- Show prior sets beside the current exercise and give `Weight`, `Reps`, and `Add set` clear labels and large tap targets. For the first set, offer the prior session's first set as editable defaults if available. After a save, seed the next entry with the set you just logged. Blank weight means unweighted, and decimal loads are supported.
- Save each set to the Pi as soon as it is submitted. Show when the save is pending and report failures beside the form. Keep the entered values available for retry. A retry after a lost response should return the existing set if the first request committed.
- Allow editing and removing sets, changing exercise order, and adding optional workout or exercise notes. Keep one in-progress workout and restore its saved content after reload or when the browser is reopened.
- `Finish workout` requires at least one saved set, omits exercises left empty, and opens the completed detail page. Put the session in home history immediately. `Discard workout` asks for confirmation before deleting the draft. Existing progress updates when you correct a completed set.

### Exercise progression

- Plot one point per completed workout. **Heaviest set** uses the highest recorded external load for that workout and shows its rep count. For equal weights, pick the set with more reps, then the first logged set. **Total reps** sums all logged reps for the exercise in that workout.
- Unweighted sets contribute to total reps. Show a gap in the weight series for workouts with only unweighted sets. For exercises with an entirely unweighted history, default to total reps.
- Show the latest logged sets, plus the all-time heaviest set when a weighted history exists. List recent sessions under the chart with the exact sets so you can tell when you did more reps at the same weight. Chart axes show dates and units, and the same values are available in the history without interacting with the chart.
- Show an empty state before the first completed session and a labeled value when only one session exists. Distinguish same-day sessions by including the workout type or title in the associated rows. In-progress sets stay out of the stats.

## Interface

Use a narrow, single-column layout with a system font, neutral surfaces, one clear primary action, and restrained separators. Group set rows by exercise, use aligned numeric columns, and keep the previous session directly above or beside current entry. Use plain HTML controls for most interactions. Use a Radix or shadcn primitive only where it earns its place, such as a destructive confirmation dialog that needs reliable focus management. Keep input labels visible, support keyboard use, and make save feedback readable by a screen reader. Verify the logging screen on a phone with the numeric keyboard open.

## Technical choices

Versions checked against the npm registry and Node release schedule on December 7, 2026. Recheck the stable releases when scaffolding, then pin the selected versions and commit the npm lockfile. [Next.js npm registry](https://registry.npmjs.org/next/latest) · [React npm registry](https://registry.npmjs.org/react/latest) · [Node.js releases](https://nodejs.org/en/about/previous-releases)

| Area | Plan |
| --- | --- |
| Web | Next.js **16.5.1**, App Router, strict TypeScript, React and React DOM **19.3.1**. |
| Runtime | Node.js **26.14.0 LTS**, using the Node server runtime and a Debian slim base for Docker. |
| Database | SQLite through **better-sqlite3 13.2.0** with **Drizzle ORM 0.45.4** and **Drizzle Kit 0.31.11** for versioned SQL migrations. |
| Styling and charts | CSS and native controls, with optional Radix or shadcn primitives. Use a simple server-rendered line chart with a data table. A chart library can be added if the view needs richer interaction later. |

The stable Drizzle release exposes `drizzle-orm/better-sqlite3`. Node 26's built-in `node:sqlite` is still a release candidate, and the Drizzle adapter for it appears in Drizzle's prerelease documentation. Keep the driver behind the server-side database module so it can be revisited later. [Drizzle 0.45.4 release](https://github.com/drizzle-team/drizzle-orm/releases/tag/0.45.4) · [Drizzle SQLite guide](https://orm.drizzle.team/docs/sqlite/get-started-sqlite) · [better-sqlite3 release](https://github.com/WiseLibs/better-sqlite3/releases/tag/v13.2.0) · [Node SQLite API status](https://nodejs.org/download/release/latest-v26.x/docs/api/sqlite.html)

### Next.js and React structure

- Keep history, workout details, and exercise progression in React Server Components with direct calls to server-only database queries. Read current data at request time, using `connection()` at the database-backed route boundary where needed to avoid build-time prerendering. Open the database lazily at runtime.
- Use small Client Components for set entry, exercise selection, and interactive controls. Use native forms and Server Actions for mutations. `useActionState` can supply pending state, field errors, and confirmed results for the set form. Keep persisted workout state on the server and transient input state local to the form.
- Validate IDs, field values, and allowed state transitions on the server. After writes, revalidate affected pages and navigate to the completed detail page on finish. Use Next.js not-found and error states for missing records and unexpected failures. Keep domain mutations and queries callable from server-side tests.
- Validate an ARM64 production build early, including native driver loading, migration, and a real write. This is the main difference between an app that runs locally and one that runs on the Pi. [Next.js App Router](https://nextjs.org/docs/app) · [Server Actions](https://nextjs.org/docs/app/getting-started/mutating-data) · [Request-time rendering](https://nextjs.org/docs/app/api-reference/functions/connection)

## Data model and behavior

| Table | Core fields |
| --- | --- |
| `workout_types` | ID, display name, unique normalized name. Start with an empty list and create types as needed. |
| `workouts` | ID, nullable type ID, optional title and notes, local workout date, UTC creation timestamp, nullable UTC completion timestamp. A missing completion timestamp marks the active draft. |
| `exercises` | ID, display name, unique normalized name. Trim and collapse whitespace and compare names case-insensitively. |
| `workout_exercises` | ID, workout ID, exercise ID, position, optional notes. An exercise appears once per session and holds all of its sets. |
| `sets` | ID, workout exercise ID, position, positive integer reps, and nullable nonnegative integer load in hundredths of the chosen unit. Use a client-generated ID at submission for idempotent set creation. |
| `settings` | Single row storing the load unit chosen when initializing the database. |

- Default the workout date in the configured local time zone and store it as a calendar date. A workout's displayed date stays the same if it crosses midnight or is edited later. Use workout date, then completion timestamp, then ID to order history and select the previous session deterministically.
- Default to `lb`. A first-run setting can choose `kg`, and the stored choice stays with the database across container replacements and restores. Keep the same unit throughout first-version history. Store two decimal places as integers, with a blank load distinct from a recorded zero. Use a consistent logging convention for each exercise, such as per-dumbbell weight.
- Enforce foreign keys, `CHECK` constraints for valid set values, unique exercise membership and order within a session, unique set order within an exercise, and a partial unique index for the one active workout. Index completed history by date and by type, and index workout exercises by exercise for progression lookups.
- Use transactions for creating a draft from prior exercises, allocating set positions, reordering, completing, and discarding. Set creation checks for an existing submission ID before attempting a new insert. Multiple tabs should converge on the same draft. A late draft mutation after completion reports the current state so the UI can refresh. Corrections to completed workouts use explicit edit operations.
- Keep SQLite on a local filesystem with foreign keys enabled, WAL mode, and a short busy timeout. Verify the SQLite version bundled by the production driver contains the WAL-reset fix. Generate and review migration SQL with Drizzle Kit, and apply the committed files once before the app starts listening. [SQLite WAL documentation](https://sqlite.org/wal.html)

## Docker packaging

- Deliver a `Dockerfile`, `.dockerignore`, and `compose.yaml` with one service called `workout-log`. Document how to build and run it with `docker compose up --build`. Bind to `0.0.0.0:3000` inside the container, with a configurable loopback port mapping for local verification. Keep host-only dependencies, local SQLite data, and environment files out of the build context.
- Use a multi-stage Dockerfile with `npm ci` and Next.js `output: 'standalone'`. Build dependencies for the target architecture using the same Node version and Debian base family as the runtime. Include the native SQLite binary, static assets, committed migrations, and migration entry point in the runtime image. Keep native compilation tools in the build stage. Validate `linux/arm64` on a 64-bit Pi or with Buildx. [Official Node Docker image](https://hub.docker.com/_/node) · [Next.js standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
- Run as a non-root user. Mount a named volume at `/app/data`, with `DATABASE_PATH=/app/data/workouts.sqlite`. Verify the runtime user can initialize a fresh volume and write SQLite's database and WAL files. Apply migrations before listening, exit with a clear error if they fail, and add a `/healthz` check that can read the migrated schema.
- Provide a backup command using the SQLite backup API exposed by `better-sqlite3`. Write the snapshot outside the data volume. Document how to stop the container, restore the snapshot into a volume, restart, and verify the restored workout history. [better-sqlite3 backup API](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md#backupdestination-options---promise)

## Implementation order and acceptance

| Phase | Ready when |
| --- | --- |
| 1. Foundation | The Next.js scaffold builds, migrations initialize an empty volume, and the ARM64 image can create and read a set. The app can start from an existing volume without resetting it. |
| 2. Core notebook | Start and resume a draft, add exercises and sets, correct mistakes, finish, and open the resulting workout from home. Reload during the draft and confirm a duplicate save request produces one set. |
| 3. Previous workout | Complete two Arms sessions and a different workout using a shared exercise. Starting Arms shows the latest Arms exercise list in order, with its actual sets visible. A copied session starts with zero logged sets. A manually added exercise can show its most recent performance from another workout. |
| 4. Progression | Verify heaviest set, tied weights, unweighted and mixed sessions, total reps, same-day ordering, and corrections to completed sessions with known example data. Check the empty and one-session states. |
| 5. Docker verification | Start Compose with a fresh volume, check container health, and log a workout through the published local port. Rebuild and recreate the container using the same volume and confirm the workout persists. Restore a backup into a separate test volume and verify the workout is present. Confirm the ARM64 image can load the driver, migrate, and save a set. |

Write focused automated checks for the previous-session query, set retries, completion rules, and progression math. Run lint, type checks, and the production build. Exercise the start-to-finish flow in a mobile viewport and check the layout with the numeric keyboard open.

## First-version assumptions

- Logging is online and requires the phone to reach the Pi. An offline log with sync would change how drafts and saves work, so confirm that need before implementation if gym reception is unreliable.
- The default is pounds and the scope is rep-based sets with optional external load. Timed sets, distance, and assisted-movement tracking can follow actual usage.
- Workout types, quick workouts, and borrowing the most recent exercise list cover repeat sessions. Saved programs, timers, and broader dashboards can wait until there is a concrete need.
- The Docker build targets `linux/arm64` for a 64-bit Pi.
