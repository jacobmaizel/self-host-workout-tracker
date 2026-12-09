import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getStore } from '@/lib/db';
import { bestSet, displayDate, plateSetupLabel, setLabel, workingSetStats, workoutName } from '@/lib/format';

type Point = { id: string; date: string; value: number | null; detail: string };

function Trend({ points, label, unit }: { points: Point[]; label: string; unit: string }) {
  const values = points.flatMap((point) => point.value === null ? [] : [point.value]);
  if (!values.length) return <p className="muted">No weighted sets recorded.</p>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const ticks = min === max ? [min] : [min, max];
  const day = (date: string) => Date.parse(`${date}T12:00:00Z`) / 86_400_000;
  const start = day(points[0].date);
  const end = day(points[points.length - 1].date);
  const x = (point: Point, index: number) => {
    if (start === end) return points.length === 1 ? 251 : 68 + index / (points.length - 1) * 366;
    return 68 + (day(point.date) - start) / (end - start) * 366;
  };
  const y = (value: number) => min === max ? 89 : 142 - (value - min) / (max - min) * 106;
  const axisValue = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const dates = [...new Set(start === end ? [0] : [0, Math.floor((points.length - 1) / 2), points.length - 1])];
  const uniqueDates = dates.filter((index, position) => dates.findLastIndex((other) => points[other].date === points[index].date) === position);
  const coordinates = points.map((point, index) => point.value === null ? null : `${x(point, index)},${y(point.value)}`);
  const segments = coordinates.map((point) => point ?? '|').join(' ').split('|').map((segment) => segment.trim()).filter(Boolean);

  return <figure className="trend">
    <svg viewBox="0 0 458 188" role="img" aria-labelledby="chart-title chart-description">
      <title id="chart-title">{`${label} (${unit}) by workout date`}</title>
      <desc id="chart-description">Exact values for each workout are listed in the session history.</desc>
      {ticks.map((value) => <g key={value}>
        <line className="chart-grid" x1="59" y1={y(value)} x2="440" y2={y(value)} />
        <text className="chart-label" x="52" y={y(value) + 4} textAnchor="end">{axisValue.format(value)}</text>
      </g>)}
      <text className="chart-label" x="16" y="20">{unit}</text>
      {segments.map((segment, index) => <polyline className="chart-line" key={index} points={segment} />)}
      {points.map((point, index) => point.value === null ? null : <circle className="chart-point" key={point.id} cx={x(point, index)} cy={y(point.value)} r="4">
        <title>{`${displayDate(point.date)} · ${point.detail}`}</title>
      </circle>)}
      {uniqueDates.map((index) => <text className="chart-label" key={index} x={start === end ? 251 : x(points[index], index)} y="172" textAnchor="middle">
        {displayDate(points[index].date, true)}
      </text>)}
    </svg>
    {values.length === 1 && <figcaption className="muted">{points.find((point) => point.value !== null)?.detail}</figcaption>}
  </figure>;
}

export default async function ExercisePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ metric?: string }> }) {
  await connection();
  const [{ id }, { metric }] = await Promise.all([params, searchParams]);
  const store = getStore();
  const exercise = store.exerciseRecord(id);
  if (!exercise) notFound();
  const unit = store.unit();
  const sessions = store.exerciseHistory(id).map((session) => ({ ...session, ...workingSetStats(session.sets) }));
  const latest = sessions[0];
  const workingSessions = sessions.filter((session) => session.hasWorkingSets);
  const allTime = bestSet(workingSessions.flatMap((session) => session.best ? [session.best] : []));
  const showReps = metric === 'reps' || (metric !== 'weight' && !allTime);
  return <div className="page stack">
    <Link className="back" href="/exercises">‹ Exercises</Link>
    <h1>{exercise.name}</h1>
    {!latest ? <p className="panel panel-body empty muted">Progress will appear after you finish a workout with this exercise.</p> : <>
      <dl className="stats">
        <div><dt>Last session · {displayDate(latest.workoutDate, true)}</dt><dd>{latest.sets.map((set) => setLabel(set, unit)).join(' · ')}</dd></div>
        {allTime && <div><dt>All-time heaviest set</dt><dd>{setLabel(allTime, unit)}</dd></div>}
      </dl>
      <section className="panel">
        <div className="panel-header"><div><h2>Progress</h2>{workingSessions.length > 0 && <p className="muted section-detail">Working sets only</p>}</div>
          {workingSessions.length > 0 && <nav className="choices" aria-label="Progress metric">
            <Link className="button compact" href={`?metric=weight`} aria-current={!showReps ? 'page' : undefined}>Heaviest set</Link>
            <Link className="button compact" href={`?metric=reps`} aria-current={showReps ? 'page' : undefined}>Total reps</Link>
          </nav>}
        </div>
        <div className="panel-body">
          {workingSessions.length ? <Trend
            points={workingSessions.toReversed().map((session) => ({
              id: session.id, date: session.workoutDate,
              value: showReps ? session.reps : session.best ? session.best.load / 100 : null,
              detail: showReps ? `${session.reps} reps` : session.best ? setLabel(session.best, unit) : 'Unweighted',
            }))}
            label={showReps ? 'Total reps' : 'Heaviest set'} unit={showReps ? 'reps' : unit}
          /> : <p className="muted">Log a working set to start tracking progress.</p>}
        </div>
      </section>
      <section className="panel">
        <div className="panel-header"><h2>Session history</h2></div>
        <ul className="list dated-list">{sessions.map((session) => <li key={session.id}>
          <Link href={`/workouts/${session.id}`}>
            <div><strong>{workoutName(session)}</strong><span className="row-detail">{session.sets.map((set) => setLabel(set, unit)).join(' · ')}</span>
              {session.sets.map((set, index) => set.plateSetup && <span key={set.id} className="row-detail muted">
                Set {index + 1} · {plateSetupLabel(set.plateSetup, unit)}
              </span>)}
              <span className="muted row-detail">{session.hasWorkingSets ? `${session.reps} working reps` : 'Warm-up sets only'}</span></div>
            <time className="muted" dateTime={session.workoutDate}>{displayDate(session.workoutDate)}</time>
          </Link>
        </li>)}</ul>
      </section>
    </>}
  </div>;
}
