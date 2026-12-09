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

export function plateLoad(barWeight: string, platesPerSide: string): number | undefined {
  const bar = parseLoad(barWeight);
  if (bar == null) return undefined;
  let total = bar;
  if (platesPerSide.trim()) {
    for (const input of platesPerSide.split('+')) {
      const plate = parseLoad(input);
      if (!plate) return undefined;
      total += 2 * plate;
    }
  }
  return parseLoad(loadInput(total)) ?? undefined;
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
