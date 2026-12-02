import type { BuilderStyle } from '../document.js';
import styles from './builder.module.css';

export function FlexLayoutControls({ value, onChange }: {
  value: BuilderStyle;
  onChange: (key: keyof BuilderStyle, value: string) => void;
}) {
  const vertical = value.flexDirection?.startsWith('column') ?? false;
  return <fieldset className={styles.flexControls}>
    <legend>Arrange items</legend>
    <label>Line wrapping
      <select title="flex-wrap" value={value.flexWrap ?? 'nowrap'} onChange={(event) => onChange('flexWrap', event.target.value)}>
        <option value="nowrap">Keep on one line</option>
        <option value="wrap">Wrap to new lines</option>
        <option value="wrap-reverse">Wrap in reverse order</option>
      </select>
    </label>
    <label>Distribute items
      <select aria-label="Distribute items" title="justify-content" value={value.justifyContent ?? 'start'} onChange={(event) => onChange('justifyContent', event.target.value)}>
        <option value="start">Start</option><option value="center">Center</option><option value="end">End</option>
        <option value="space-between">Space between</option><option value="space-around">Space around</option><option value="space-evenly">Equal spacing</option>
      </select>
    </label>
    <label>Align items
      <select aria-label="Align items" title="align-items" value={value.alignItems ?? 'stretch'} onChange={(event) => onChange('alignItems', event.target.value)}>
        <option value="start">Start</option><option value="center">Center</option><option value="end">End</option>
        <option value="stretch">Stretch to fill</option><option value="baseline">Align text baselines</option>
      </select>
    </label>
    <p className={styles.propertyHint}>{vertical ? 'Distribute along the column; align across it.' : 'Distribute along the row; align across it.'}</p>
  </fieldset>;
}
