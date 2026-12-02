'use client';

import { useState } from 'react';
import type { BuilderStyle } from '../document.js';
import { dimensionValue, spacingSides } from '../spacing.js';
import styles from './builder.module.css';

function SizeField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label>{label}<input key={value} defaultValue={value} placeholder="0" onBlur={(event) => {
    const next = dimensionValue(event.target.value);
    if (next !== value) onChange(next);
  }} /></label>;
}

function SpacingGroup({ name, value, onChange }: { name: string; value?: string | undefined; onChange: (value: string) => void }) {
  const [detailed, setDetailed] = useState(false);
  const sides = spacingSides(value);
  const updateSide = (index: number, next: string) => onChange(sides.map((value, side) => side === index ? next : value).join(' '));
  return <fieldset className={styles.spacingGroup}>
    <legend>{name}</legend>
    <div className={styles.spacingDiagram}>
      {detailed ? ['Top', 'Right', 'Bottom', 'Left'].map((label, index) =>
        <SizeField key={label} label={label} value={sides[index]??'0'} onChange={(next) => updateSide(index, next)} />)
        : <>
          <SizeField label="Top & bottom" value={sides[0] === sides[2] ? sides[0] : ''} onChange={(next) => onChange(`${next} ${sides[1]} ${next} ${sides[3]}`)} />
          <SizeField label="Left & right" value={sides[1] === sides[3] ? sides[1] : ''} onChange={(next) => onChange(`${sides[0]} ${next} ${sides[2]} ${next}`)} />
        </>}
    </div>
    <button type="button" aria-pressed={detailed} onClick={() => setDetailed(!detailed)}>{detailed ? 'Link opposite sides' : 'Adjust each side'}</button>
    <label>All sides at once
      <input key={value} defaultValue={value ?? ''} placeholder="20px 40px" onBlur={(event) => {
        if (event.target.value.trim() !== (value ?? '')) onChange(event.target.value.trim());
      }} />
    </label>
  </fieldset>;
}

export function SpacingInspector({ value, onChange }: { value: BuilderStyle; onChange: (patch: BuilderStyle) => void }) {
  return <details open>
    <summary>Width & spacing</summary>
    <label>Layout preset<select defaultValue="" onChange={(event) => {
      if (event.target.value === 'centered') onChange({ width: '100%', maxWidth: '900px', padding: '20px 40px', margin: '0 auto', blockAlignment: 'center' });
      if (event.target.value === 'full') onChange({ width: '100%', maxWidth: '100%', padding: '20px 40px', margin: '0', blockAlignment: 'start' });
      if (event.target.value === 'vertical') onChange({ maxWidth: '900px', padding: '20px 40px', margin: 'auto 0px', blockAlignment: undefined });
      event.target.value = '';
    }}>
      <option value="" disabled>Choose a starting point</option>
      <option value="centered">Centered · up to 900 px</option>
      <option value="full">Full width</option>
      <option value="vertical">900 px · automatic top & bottom</option>
    </select></label>
    <SizeField label="Maximum width" value={value.maxWidth ?? ''} onChange={(next) => onChange({ maxWidth: next || undefined })} />
    <small>Type a number for pixels, or a value such as 80%. Auto uses available space.</small>
    <SpacingGroup name="Inside space (padding)" value={value.padding} onChange={(next) => onChange({ padding: next || undefined })} />
    <SpacingGroup name="Outside space (margin)" value={value.margin} onChange={(next) => onChange({ margin: next || undefined, blockAlignment: undefined })} />
  </details>;
}
