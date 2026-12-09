'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { ActionForm, type FormAction } from './forms';

type Exercise = { id: string; name: string };

export function ExerciseSearch({ exercises, action }: { exercises: Exercise[]; action?: FormAction }) {
  const [query, setQuery] = useState('');
  const searchId = useId();
  const normalized = query.trim().replace(/\s+/g, ' ').toLowerCase();
  const matches = exercises.filter((item) => item.name.toLowerCase().includes(normalized));

  return (
    <div className={action ? 'stack search search-picker' : 'search search-library'}>
      <div className="field search-field">
        <label htmlFor={searchId}>{action ? 'Find an exercise' : 'Search exercises'}</label>
        <div className="search-input">
          <input id={searchId} type="search" value={query} autoComplete="off" maxLength={80} placeholder="e.g. Dumbbell curl" onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>
      {action ? (
        <>
          {matches.length > 0 && (
            <ActionForm action={action} saved>
              <div className="choice-list">
                {matches.map((item) => <button className="choice" key={item.id} name="exerciseId" value={item.id}>{item.name}<span aria-hidden="true">+</span></button>)}
              </div>
            </ActionForm>
          )}
          {normalized && !matches.some((item) => item.name.toLowerCase() === normalized) && (
            <ActionForm action={action} saved>
              <input type="hidden" name="name" value={query} />
              <button className="button" name="create" value="1">Create {query.trim()}</button>
            </ActionForm>
          )}
          {!matches.length && !normalized && <p className="muted">Type a name to create an exercise.</p>}
        </>
      ) : (
        matches.length ? <ul className="list">{matches.map((item) => <li key={item.id}><Link href={`/exercises/${item.id}`}>{item.name}</Link></li>)}</ul>
          : <p className="panel-body empty muted">{normalized ? 'No matching exercises.' : 'Exercises you add to workouts will appear here.'}</p>
      )}
    </div>
  );
}
