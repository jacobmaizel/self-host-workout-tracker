import { z } from 'zod';
import { parseLoad } from './format';

export class WorkoutError extends Error {}

export const id = z.uuid();
export const name = z.string().trim().transform((value) => value.replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Enter a name.').max(80, 'Use 80 characters or fewer.'));
export const title = z.string().trim().max(80, 'Use 80 characters or fewer.');
export const notes = z.string().trim().max(2500, 'Use 2,500 characters or fewer.');
export const date = z.iso.date('Enter a valid workout date.');

export const setFields = z.object({
  reps: z.string().trim().regex(/^\d{1,4}$/, 'Enter a whole number of reps from 1 to 9999.')
    .transform(Number).pipe(z.number().min(1, 'Enter at least one rep.')),
  load: z.string().transform((value, context) => {
    const load = parseLoad(value);
    if (load !== undefined) return load;
    context.addIssue({ code: 'custom', message: 'Enter a weight with up to two decimal places, or leave it blank.' });
    return z.NEVER;
  }),
});
