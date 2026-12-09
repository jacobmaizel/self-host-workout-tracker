'use client';

import { useActionState, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { FormResult, SetResult } from '@/app/actions';
import { loadInput, parseLoad, plateSetupLabel, repLabel, type PlateSetup } from '@/lib/format';
import type { RepsByLoad, Unit } from '@/lib/store';
import { PlateCalculator } from './plate-calculator';

export type FormAction = (state: FormResult, data: FormData) => Promise<FormResult>;

function Feedback({ state, saved, pending }: { state: FormResult; saved?: boolean; pending: boolean }) {
  const error = !pending && state.error;
  const message = pending ? 'Saving…' : error || (saved && state.ok ? 'Saved.' : '');
  if (!saved && !message) return null;
  return <p className={`feedback ${error ? 'error' : 'muted'}`}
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

type SetSeed = { load: number | null; reps: number; warmup: boolean; plateSetup: PlateSetup | null };

function WarmupField({ defaultChecked, checked, onChange }: {
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  return <label className="warmup-control"><input type="checkbox" name="warmup"
    defaultChecked={defaultChecked} checked={checked} onChange={onChange && ((event) => onChange(event.target.checked))} /> Warm-up set</label>;
}

export function SetCorrection({ action, set, unit }: { action: FormAction; set: SetSeed; unit: Unit }) {
  const [load, setLoad] = useState(loadInput(set.load));
  const [plateSetup, setPlateSetup] = useState(set.plateSetup);
  return <ActionForm action={action}>
    <input type="hidden" name="plateSetup" value={plateSetup ? JSON.stringify(plateSetup) : ''} />
    <div className="form-stack">
      <div className="input-pair">
        <label className="field">Weight ({unit})
          <input name="load" inputMode="decimal" value={load} placeholder="—" onChange={(event) => {
            setLoad(event.target.value);
            setPlateSetup(null);
          }} />
        </label>
        <label className="field">Reps<input name="reps" inputMode="numeric" defaultValue={set.reps} required /></label>
      </div>
      <div className="actions">
        <WarmupField defaultChecked={set.warmup} />
        <PlateCalculator unit={unit} initialSetup={set.plateSetup} onApply={(setup, total) => {
          setPlateSetup(setup);
          setLoad(loadInput(total));
        }} />
      </div>
      <div className="actions">
        <button className="button">Save set</button>
        <button className="button subtle danger" name="remove" value="1" formNoValidate>Remove</button>
      </div>
    </div>
  </ActionForm>;
}

export function SetEntry({ action, initialId, seed, defaultPlates, unit, repsByLoad }: {
  action: (state: SetResult, data: FormData) => Promise<SetResult>;
  initialId: string;
  seed?: SetSeed;
  defaultPlates?: PlateSetup | null;
  unit: Unit;
  repsByLoad: RepsByLoad;
}) {
  const submissionId = useRef(initialId);
  const fields = useId();
  const [load, setLoad] = useState(seed ? loadInput(seed.load) : '');
  const [plateSetup, setPlateSetup] = useState(seed?.plateSetup ?? null);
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
        setPlateSetup(result.saved.plateSetup);
        setReps(String(result.saved.reps));
        setWarmup(result.saved.warmup);
      }
      return result;
    } catch {
      return { error: 'Save could not be confirmed. Retry to check or save this set.' };
    }
  }, {});
  return (
    <form action={submit} className="set-form">
      <fieldset className="set-entry" disabled={pending}>
        <input type="hidden" name="plateSetup" value={plateSetup ? JSON.stringify(plateSetup) : ''} />
        <div className="field">
          <label htmlFor={`${fields}-weight`}>Weight ({unit})</label>
          <input id={`${fields}-weight`} name="load" inputMode="decimal" autoComplete="off" placeholder="—" value={load} onChange={(event) => {
            setLoad(event.target.value);
            setPlateSetup(null);
          }} />
        </div>
        <div className="field">
          <label htmlFor={`${fields}-reps`}>Reps</label>
          <input id={`${fields}-reps`} name="reps" inputMode="numeric" autoComplete="off" value={reps} onChange={(event) => setReps(event.target.value)} required />
        </div>
        <button className="button primary" type="submit">Add set</button>
        <div className="set-entry-meta">
          <WarmupField checked={warmup} onChange={setWarmup} />
          <PlateCalculator unit={unit} initialSetup={defaultPlates} onApply={(setup, total) => {
            setPlateSetup(setup);
            setLoad(loadInput(total));
          }} />
          {Object.keys(repsByLoad).length > 0 && <p className="comparison-hint muted" aria-live="polite">
            {comparison && <>At {loadInput(currentLoad ?? null)} {unit} · Last time {repLabel(comparison.lastReps)} · Best {repLabel(comparison.bestReps)}</>}
          </p>}
        </div>
        {plateSetup && <p className="set-entry-plates muted">{plateSetupLabel(plateSetup, unit)}</p>}
      </fieldset>
      <Feedback state={state} saved pending={pending} />
    </form>
  );
}
