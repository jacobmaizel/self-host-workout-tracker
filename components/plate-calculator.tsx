'use client';

import { useId, useRef, useState } from 'react';
import { loadInput, parseLoad, parsePlates, plateInput, plateLoad, type PlateSetup } from '@/lib/format';
import type { Unit } from '@/lib/store';

const presets = {
  lb: { bar: '45', plates: [45, 35, 25, 10, 5, 2.5] },
  kg: { bar: '20', plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
};

export function PlateCalculator({ unit, initialSetup, onApply }: {
  unit: Unit; initialSetup?: PlateSetup | null; onApply: (setup: PlateSetup, total: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [bar, setBar] = useState(initialSetup ? loadInput(initialSetup.bar) : presets[unit].bar);
  const [plates, setPlates] = useState(initialSetup ? plateInput(initialSetup.plates) : '');
  const barWeight = parseLoad(bar);
  const counts = parsePlates(plates);
  const setup = barWeight != null && counts ? { bar: barWeight, plates: counts } : undefined;
  const total = setup && plateLoad(setup);

  function apply() {
    if (!setup || total === undefined) return;
    onApply(setup, total);
    dialog.current?.close();
  }

  function changePlate(weight: number, change: number) {
    setPlates((input) => {
      const current = parsePlates(input);
      if (!current) return input;
      const count = (current.find((plate) => plate.weight === weight)?.count ?? 0) + change;
      const next = current.filter((plate) => plate.weight !== weight);
      if (count > 0) next.push({ weight, count });
      return plateInput(next.sort((left, right) => right.weight - left.weight));
    });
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
      <p className="muted plate-help" id={`${id}-plates-help`}>Separate plate weights with + or tap a preset. The total counts both sides.</p>
      <div className="actions">
        {presets[unit].plates.map((weight) => <button key={weight} type="button" className="button plate-preset"
          aria-label={`Add ${weight} ${unit} per side`} disabled={!counts}
          onClick={() => changePlate(weight * 100, 1)}>+{weight}</button>)}
      </div>
      {!!counts?.length && <ul className="plate-counts" aria-label="Plate counts per side">
        {counts.map(({ weight, count }) => {
          const label = `${loadInput(weight)} ${unit}`;
          return <li key={weight}>
            <span>{label}</span>
            <div className="plate-stepper">
              <button type="button" className="button" aria-label={`Remove one ${label} plate per side`}
                onClick={() => changePlate(weight, -1)}>−</button>
              <span aria-label={`${count} per side`}>{count}</span>
              <button type="button" className="button" aria-label={`Add one ${label} plate per side`}
                onClick={() => changePlate(weight, 1)}>+</button>
            </div>
          </li>;
        })}
      </ul>}
      <div className="plate-total">
        <p role="status">
          {total === undefined ? 'Enter valid weights with a total below 100,000.' : <>Total weight <strong>{loadInput(total)} {unit}</strong></>}
        </p>
        <button type="button" className="button primary" disabled={total === undefined} onClick={apply}>Use weight</button>
      </div>
    </dialog>
  </>;
}
