import { z } from 'zod';
import { parseLoad, plateLoad } from './format';

export class WorkoutError extends Error {}

export const id = z.uuid();
export const name = z.string().trim().transform((value) => value.replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Enter a name.').max(80, 'Use 80 characters or fewer.'));
export const notes = z.string().trim().max(2500, 'Use 2,500 characters or fewer.');
export const date = z.iso.date('Enter a valid workout date.');
export const restDuration = z.string().trim().regex(/^\d{1,4}$/, 'Enter a rest duration in whole seconds.')
  .transform(Number).pipe(z.number().min(1, 'Enter at least one second.').max(3600, 'Enter 3,600 seconds or fewer.'));

const plateSetup = z.object({
  bar: z.int().nonnegative(),
  plates: z.array(z.object({ weight: z.int().positive(), count: z.int().positive() })),
});

function parseJson(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return undefined;
  }
}

export const setFields = z.object({
  reps: z.string().trim().regex(/^\d{1,4}$/, 'Enter a whole number of reps from 1 to 9999.')
    .transform(Number).pipe(z.number().min(1, 'Enter at least one rep.')),
  load: z.string().transform((value, context) => {
    const load = parseLoad(value);
    if (load !== undefined) return load;
    context.addIssue({ code: 'custom', message: 'Enter a weight with up to two decimal places, or leave it blank.' });
    return z.NEVER;
  }),
  plateSetup: z.string().transform((input, context) => {
    if (!input) return null;
    const parsed = plateSetup.safeParse(parseJson(input));
    if (parsed.success) return parsed.data;
    context.addIssue({ code: 'custom', message: 'Re-enter the plates for this set.' });
    return z.NEVER;
  }).optional(),
}).refine(({ load, plateSetup }) => !plateSetup || plateLoad(plateSetup) === load, {
  message: 'The plate setup must match the total weight.',
});
