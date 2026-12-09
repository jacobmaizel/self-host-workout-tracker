'use client';

import { useEffect, useState } from 'react';
import { ActionForm, type FormAction } from './forms';

function clockTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function RestTimer({ exercise, seconds, saveDuration }: { exercise: string; seconds: number; saveDuration: FormAction }) {
  const [end, setEnd] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    if (end === null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) setEnd(null);
    };
    const interval = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [end]);

  return <section className="rest-timer" aria-label={`Rest timer for ${exercise}`}>
    {end === null ? <button type="button" className="button" onClick={() => {
      setRemaining(seconds);
      setEnd(Date.now() + seconds * 1000);
    }}>Rest {clockTime(seconds)}</button> : <>
      <span className="rest-countdown" role="timer">{clockTime(remaining ?? seconds)}</span>
      <button type="button" className="button" onClick={() => {
        setEnd(null);
        setRemaining(null);
      }}>Stop</button>
    </>}
    <span className="rest-finished" role="status">{remaining === 0 && 'Rest complete'}</span>
    <details className="disclosure rest-settings">
      <summary>Rest settings</summary>
      <ActionForm action={saveDuration} saved>
        <div className="form-stack">
          <label className="field">Rest duration (seconds)
            <input key={seconds} name="restSeconds" type="number" inputMode="numeric" min="1" max="3600" defaultValue={seconds} required />
          </label>
          <button className="button">Save duration</button>
        </div>
      </ActionForm>
    </details>
  </section>;
}
