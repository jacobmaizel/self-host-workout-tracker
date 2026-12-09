export function displayDate(date: string, short = false) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: short ? undefined : 'numeric', timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
}

export function workoutName(workout: { typeName: string | null }) {
  return workout.typeName || 'Quick workout';
}

export function loadInput(load: number | null) {
  return load === null ? '' : String(load / 100);
}

export function parseLoad(input: string) {
  const value = input.trim();
  if (value === '') return null;
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(value)) return undefined;
  return Math.round(Number(value.replace(',', '.')) * 100);
}

export type PlateSetup = { bar: number; plates: { weight: number; count: number }[] };

export function parsePlates(input: string): PlateSetup['plates'] | undefined {
  const counts = new Map<number, number>();
  if (input.trim()) {
    for (const entry of input.split('+')) {
      const match = entry.trim().match(/^(?:(\d+)\s*[x×]\s*)?(.+)$/i);
      if (!match) return undefined;
      const count = match[1] ? Number(match[1]) : 1;
      const weight = parseLoad(match[2]);
      if (!weight || !Number.isSafeInteger(count) || count < 1) return undefined;
      counts.set(weight, (counts.get(weight) ?? 0) + count);
    }
  }
  return [...counts].sort(([left], [right]) => right - left).map(([weight, count]) => ({ weight, count }));
}

export function plateLoad({ bar, plates }: PlateSetup): number | undefined {
  const total = plates.reduce((sum, { weight, count }) => sum + 2 * weight * count, bar);
  return parseLoad(loadInput(total)) ?? undefined;
}

export function plateInput(plates: PlateSetup['plates']) {
  return plates.map(({ weight, count }) => count === 1 ? loadInput(weight) : `${count} × ${loadInput(weight)}`).join(' + ');
}

export function plateSetupLabel(setup: PlateSetup, unit: string) {
  const bar = `${loadInput(setup.bar)} ${unit} bar`;
  return setup.plates.length ? `${bar} · ${plateInput(setup.plates)} ${unit} per side` : bar;
}

export function repLabel(reps: number) {
  return `${reps} ${reps === 1 ? 'rep' : 'reps'}`;
}

export function setLabel(set: { load: number | null; reps: number; warmup?: boolean }, unit: string) {
  const label = set.load === null ? repLabel(set.reps) : `${loadInput(set.load)} ${unit} × ${set.reps}`;
  return set.warmup ? `${label} (warm-up)` : label;
}

export function bestSet<T extends { load: number | null; reps: number }>(sets: readonly T[]) {
  let best: (T & { load: number }) | undefined;
  for (const set of sets) {
    if (set.load !== null && (!best || set.load > best.load || (set.load === best.load && set.reps > best.reps))) {
      best = { ...set, load: set.load };
    }
  }
  return best;
}

export function workingSetStats<T extends { load: number | null; reps: number; warmup: boolean }>(sets: readonly T[]) {
  const working = sets.filter((set) => !set.warmup);
  return { best: bestSet(working), reps: working.reduce((sum, set) => sum + set.reps, 0), hasWorkingSets: working.length > 0 };
}
