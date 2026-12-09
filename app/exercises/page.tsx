import { connection } from 'next/server';
import { ExerciseSearch } from '@/components/exercise-search';
import { getStore } from '@/lib/db';

export const metadata = { title: 'Exercises' };

export default async function ExercisesPage() {
  await connection();
  return <div className="page stack"><h1>Exercises</h1><div className="panel"><ExerciseSearch exercises={getStore().exerciseList()} /></div></div>;
}
