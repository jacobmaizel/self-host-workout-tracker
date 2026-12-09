'use client';

import { useId, useRef, useState } from 'react';
import { loadInput, plateLoad } from '@/lib/format';
import type { Unit } from '@/lib/store';

const presets = {
  lb: { bar: '45', plates: [45, 35, 25, 10, 5, 2.5] },
  kg: { bar: '20', plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
};

export function PlateCalculator({ unit, onApply }: { unit: Unit; onApply: (weight: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [bar, setBar] = useState(presets[unit].bar);
  const [plates, setPlates] = useState('');
  const total = plateLoad(bar, plates);

  function apply() {
    if (total === undefined) return;
    onApply(loadInput(total));
    dialog.current?.close();
  }

  return <>
    <button type="button" className="button subtle plate-trigger" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      Enter by plates
    </button>
    <dialog ref={dialog} className="plate-dialog" aria-labelledby={`${id}-title`} onKeyDown={(event) => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing) {
        event.preventDefault();
        apply();
      }
    }}>
      <div className="plate-dialog-heading">
        <h2 id={`${id}-title`}>Enter by plates</h2>
        <button type="button" className="button subtle" onClick={() => dialog.current?.close()}>Cancel</button>
      </div>
      <label className="field">Bar weight ({unit})
        <input inputMode="decimal" autoComplete="off" value={bar} onChange={(event) => setBar(event.target.value)} />
      </label>
      <label className="field">Plates on one side ({unit})
        <input autoComplete="off" value={plates} placeholder={unit === 'lb' ? 'e.g. 45 + 10' : 'e.g. 20 + 5'}
          aria-describedby={`${id}-plates-help`} onChange={(event) => setPlates(event.target.value)} />
      </label>
      <p className="muted plate-help" id={`${id}-plates-help`}>Separate plate weights with +. The total counts both sides.</p>
      <div className="actions">
        {presets[unit].plates.map((weight) => <button key={weight} type="button" className="button plate-preset"
          aria-label={`Add ${weight} ${unit} per side`}
          onClick={() => setPlates((current) => {
            const previous = current.trim().replace(/\+\s*$/, '').trimEnd();
            return previous ? `${previous} + ${weight}` : String(weight);
          })}>+{weight}</button>)}
      </div>
      <div className="plate-total">
        <p role="status">
          {total === undefined ? 'Enter valid weights with a total below 100,000.' : <>Total weight <strong>{loadInput(total)} {unit}</strong></>}
        </p>
        <button type="button" className="button primary" disabled={total === undefined} onClick={apply}>Use weight</button>
      </div>
    </dialog>
  </>;
}
