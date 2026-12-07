'use client';

import { useActionState, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { FormResult, SetResult } from '@/app/actions';
import { loadInput, parseLoad, repLabel } from '@/lib/format';
import type { RepsByLoad } from '@/lib/store';

export type FormAction = (state: FormResult, data: FormData) => Promise<FormResult>;

function Feedback({ state, saved, pending }: { state: FormResult; saved?: boolean; pending: boolean }) {
  const error = !pending && state.error;
  const message = pending ? 'Saving…' : error || (saved && state.ok ? 'Saved.' : '');
  if (!saved && !message) return null;
  return <p className={`feedback ${error ? 'error' : 'muted'}${saved ? ' feedback-slot' : ''}`}
    role={error ? 'alert' : 'status'} aria-atomic="true">{message}</p>;
}

export function ActionForm({ action, children, confirm, className, saved }: {
  action: FormAction;
  children: ReactNode;
  confirm?: string;
  className?: string;
  saved?: boolean;
}) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form action={submit} className={className} onSubmit={confirm ? (event) => {
      if (!window.confirm(confirm)) event.preventDefault();
    } : undefined}>
      <fieldset disabled={pending}>
        {children}
      </fieldset>
      <Feedback state={state} saved={saved} pending={pending} />
    </form>
  );
}

type SetSeed = { load: number | null; reps: number; warmup: boolean };

export function WarmupField({ defaultChecked, checked, onChange }: {
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  return <label className="warmup-control"><input type="checkbox" name="warmup"
    defaultChecked={defaultChecked} checked={checked} onChange={onChange && ((event) => onChange(event.target.checked))} /> Warm-up set</label>;
}

export function SetEntry({ action, initialId, seed, unit, repsByLoad }: {
  action: (state: SetResult, data: FormData) => Promise<SetResult>;
  initialId: string;
  seed?: SetSeed;
  unit: string;
  repsByLoad: RepsByLoad;
}) {
  const submissionId = useRef(initialId);
  const fields = useId();
  const [load, setLoad] = useState(seed ? loadInput(seed.load) : '');
  const [reps, setReps] = useState(seed ? String(seed.reps) : '');
  const [warmup, setWarmup] = useState(seed?.warmup ?? false);
  const currentLoad = parseLoad(load);
  const comparison = !warmup && typeof currentLoad === 'number' ? repsByLoad[currentLoad] : undefined;
  const [state, submit, pending] = useActionState(async (previous: SetResult, data: FormData) => {
    data.set('submissionId', submissionId.current);
    try {
      const result = await action(previous, data);
      if (result.saved) {
        // Keep the same ID through failed responses. The next logical set gets a fresh ID.
        submissionId.current = result.saved.nextId;
        setLoad(loadInput(result.saved.load));
        setReps(String(result.saved.reps));
        setWarmup(result.saved.warmup);
      }
      return result;
    } catch {
      return { error: 'Save could not be confirmed. Retry to check or save this set.' };
    }
  }, {});
  return (
    <form action={submit}>
      <fieldset className="set-entry" disabled={pending}>
        <div className="field">
          <label htmlFor={`${fields}-weight`}>Weight ({unit})</label>
          <input id={`${fields}-weight`} name="load" inputMode="decimal" autoComplete="off" placeholder="—" value={load} onChange={(event) => setLoad(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${fields}-reps`}>Reps</label>
          <input id={`${fields}-reps`} name="reps" inputMode="numeric" autoComplete="off" value={reps} onChange={(event) => setReps(event.target.value)} required />
        </div>
        <button className="button primary" type="submit">Add set</button>
        <WarmupField checked={warmup} onChange={setWarmup} />
      </fieldset>
      <div className="set-entry-meta">
        <Feedback state={state} saved pending={pending} />
        {Object.keys(repsByLoad).length > 0 && <p className="feedback muted" aria-live="polite">
          {comparison && <>At {loadInput(currentLoad ?? null)} {unit} · Last time {repLabel(comparison.lastReps)} · Best {repLabel(comparison.bestReps)}</>}
        </p>}
      </div>
    </form>
  );
}
