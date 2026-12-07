# Workout Log

A single-user workout notebook built with Next.js and SQLite. Start a workout, record sets, compare against your last session, and track each exercise over time.

## Run with Docker Compose

```sh
docker compose up --build -d --wait
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) on the machine running Docker. The app listens on port `3000` inside the container and the default Compose mapping is loopback only. Set `WORKOUT_PORT` before starting Compose to change the local port. The image builds natively on a 64-bit Raspberry Pi (`linux/arm64`).

The `workout-data` volume holds `/app/data/workouts.sqlite` and its SQLite sidecar files. This volume is reused by `docker compose up --build` and `docker compose down` when the Compose project name stays the same. `docker compose down --volumes` deletes that project's workout data. The container migrates the database before serving requests and reports readiness at `/healthz`.

Set `WORKOUT_UNIT=kg` before the first start to log kilograms. A database keeps its original unit after startup and after restore. Set `TZ` to change the time zone used for new workout dates. The defaults are `lb` and `America/New_York`.

## Backup and restore

Take a consistent snapshot of the live database and copy it out of the container. Use a fresh filename for each backup.

```sh
docker compose exec -T workout-log node scripts/database.mjs backup /tmp/workouts-backup.sqlite
docker compose cp workout-log:/tmp/workouts-backup.sqlite ./workouts-backup.sqlite
docker compose exec -T workout-log rm /tmp/workouts-backup.sqlite
```

To verify a restore, use a fresh Compose project name and another local port. The restore command preserves any existing database by requiring an empty target volume.

```sh
docker compose -p workout-restore build
docker compose -p workout-restore run --rm --no-deps -T workout-log sh -c \
  'cat > /tmp/workouts-backup.sqlite && node scripts/database.mjs restore /tmp/workouts-backup.sqlite' \
  < ./workouts-backup.sqlite
WORKOUT_PORT=3001 docker compose -p workout-restore up -d --wait
```

Open [http://127.0.0.1:3001](http://127.0.0.1:3001) and check the restored history.

## Develop locally

Use Node.js 26 LTS. `npm run dev` migrates the database and starts the dev server. Local data defaults to `./data/workouts.sqlite`; set `DATABASE_PATH` to use a different file.

```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
```

When changing the schema, run `npm run db:generate`, review the SQL in `drizzle/`, and include the migration and its metadata with the change.
