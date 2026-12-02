'use client';

import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowRight, Columns2, Grid2X2, Rows2, Square } from 'lucide-react';
import type { ReactNode } from 'react';
import { elements, resolveStyle, type Breakpoint, type BuilderNode, type BuilderStyle } from '../document.js';
import { dimensionValue, spacingSides } from '../spacing.js';
import { styleControls, styleGroups } from './inspectorConfig.js';
import { SpacingInspector } from './SpacingInspector.js';
import { FlexLayoutControls } from './FlexLayoutControls.js';
import styles from './builder.module.css';

type Props = {
  node: BuilderNode;
  breakpoint: Breakpoint;
  onChange: (patch: BuilderStyle) => void;
  onFieldChange: (key: keyof BuilderStyle, value: string, numeric?: boolean) => void;
  onBackgroundUpload: (file: File) => void;
  uploading: boolean;
};

const tokens: Record<string, string> = {
  'var(--builder-accent)': '#4f46e5', 'var(--builder-surface)': '#f5f5f5', 'var(--builder-ink)': '#202124',
};

function InspectorSize({ label, value = '', onChange, placeholder = 'Auto' }: {
  label: string; value?: string|undefined; onChange: (value: string) => void; placeholder?: string;
}) {
  return <label className={styles.dimensionField}><span>{label}</span>
    <input key={value} aria-label={label} defaultValue={value} placeholder={placeholder} onBlur={(event) => {
      const next = dimensionValue(event.currentTarget.value);
      if (next !== value) onChange(next);
    }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
  </label>;
}

function ChoiceGroup({ label, value, options, onChange }: {
  label: string; value?: string|undefined; options: { value: string; label: string; icon: ReactNode }[]; onChange: (value: string) => void;
}) {
  return <div className={styles.choiceRow}><span>{label}</span><div className={styles.segmented} role="group" aria-label={label}>
    {options.map((option) => <button type="button" key={option.value} aria-label={option.label} title={option.label}
      aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.icon}</button>)}
  </div></div>;
}

export function StyleInspector({ node, breakpoint, onChange, onFieldChange, onBackgroundUpload, uploading }: Props) {
  const value = resolveStyle(node, breakpoint);
  const current = node.styles[breakpoint] ?? {};
  const field = (key: keyof BuilderStyle, label: string) => <InspectorSize key={key} label={label}
    value={String(value[key] ?? '')} onChange={(next) => onFieldChange(key, next)} />;
  const color = (key: 'color' | 'backgroundColor' | 'borderColor', label: string) => {
    const resolved = String(value[key] ?? (key === 'backgroundColor' ? '#ffffff' : '#202124'));
    return <div className={styles.colorRow}><label><input aria-label={`${label} color`} type="color" value={tokens[resolved] ?? resolved}
      onChange={(event) => onFieldChange(key, event.target.value)} /><span>{label}</span><code>{!value[key] ? 'Inherit' : resolved.startsWith('var(') ? 'Theme' : resolved.toUpperCase()}</code></label>
      <button type="button" title={`Reset ${label.toLowerCase()}`} aria-label={`Reset ${label.toLowerCase()}`} disabled={!current[key]} onClick={() => onFieldChange(key, '')}>Reset</button>
    </div>;
  };
  return <div className={styles.designPanel}>
    <div className={styles.breakpointNote}><span className={styles.liveDot} />{breakpoint === 'base' ? 'Desktop' : breakpoint === 'tablet' ? 'Tablet' : 'Mobile'} styles<small>Smaller screens inherit these values unless overridden.</small></div>
    <section className={styles.propertySection} aria-label="Layout properties">
      <h3>Layout</h3>
      <ChoiceGroup label="Placement" value={value.blockAlignment} onChange={(next) => {
        const [top, , bottom] = spacingSides(value.margin);
        onChange({ blockAlignment: next === 'start' ? 'start' : next === 'end' ? 'end' : 'center',
          margin: `${top} ${next === 'end' ? '0' : 'auto'} ${bottom} ${next === 'start' ? '0' : 'auto'}` });
      }} options={[
        { value: 'start', label: 'Place left', icon: <AlignLeft size={16} /> },
        { value: 'center', label: 'Center on page', icon: <AlignCenter size={16} /> },
        { value: 'end', label: 'Place right', icon: <AlignRight size={16} /> },
      ]} />
      <div className={styles.propertyGrid}>{field('width', 'Width')}{field('maxWidth', 'Max width')}</div>
      <details className={styles.subProperties}><summary>Height & limits</summary>
        <div className={styles.propertyGrid}>{field('height', 'Height')}{field('minHeight', 'Min height')}{field('minWidth', 'Min width')}{field('maxHeight', 'Max height')}</div>
      </details>
      <div className={styles.widthPresets} role="group" aria-label="Width presets">
        <button type="button" aria-pressed={value.width === '100%'} onClick={() => onChange({ width: '100%' })}>Fill width</button>
        <button type="button" aria-pressed={value.width === 'auto'} onClick={() => onChange({ width: 'auto' })}>Auto width</button>
        <button type="button" onClick={() => onChange({ width: '100%', maxWidth: '900px', margin: '0 auto', blockAlignment: 'center' })}>Center · 900</button>
      </div>
      {elements[node.type].children && <>
        <ChoiceGroup label="Arrange" value={value.display ?? 'block'} onChange={(next) => onFieldChange('display', next)} options={[
          { value: 'block', label: 'Stack naturally', icon: <Rows2 size={16} /> },
          { value: 'flex', label: 'Flexible layout', icon: <Columns2 size={16} /> },
          { value: 'grid', label: 'Grid layout', icon: <Grid2X2 size={16} /> },
        ]} />
        {value.display === 'flex' && <ChoiceGroup label="Direction" value={value.flexDirection ?? 'row'} onChange={(next) => onFieldChange('flexDirection', next)} options={[
          { value: 'row', label: 'Horizontal', icon: <ArrowRight size={16} /> },
          { value: 'column', label: 'Vertical', icon: <ArrowDown size={16} /> },
        ]} />}
        {value.display === 'flex' && <FlexLayoutControls value={value} onChange={onFieldChange} />}
        {(value.display === 'flex' || value.display === 'grid') && <div className={styles.propertyGrid}>
          {field('gap', 'Item gap')}
          {value.display === 'grid' && <label>Columns<input type="number" min={1} max={12} value={value.columns ?? 2} onChange={(event) => onFieldChange('columns', event.target.value, true)} /></label>}
        </div>}
      </>}
    </section>
    <SpacingInspector key={`${node.id}-${breakpoint}`} value={value} onChange={onChange} />
    <details className={styles.propertySection} open><summary>Appearance</summary>
      {color('backgroundColor', 'Fill')}{color('borderColor', 'Stroke')}
      <div className={styles.propertyGrid}>{field('borderWidth', 'Stroke width')}{field('borderRadius', 'Corner radius')}</div>
      <div className={styles.propertyGrid}><label>Shadow<select value={value.shadow ?? 'none'} onChange={(event) => onFieldChange('shadow', event.target.value)}>
        <option value="none">None</option><option value="small">Soft</option><option value="large">Elevated</option>
      </select></label><label>Opacity %<input type="number" min={0} max={100} value={Math.round((value.opacity ?? 1) * 100)}
        onChange={(event) => onFieldChange('opacity', String(Number(event.target.value) / 100), true)} /></label></div>
      <details className={styles.subProperties}><summary>Background image</summary>
        <label>Image URL<input key={value.backgroundImage} defaultValue={value.backgroundImage ?? ''} placeholder="https://…" onBlur={(event) => onFieldChange('backgroundImage', event.target.value.trim())} /></label>
        <label className={styles.backgroundUpload}>Choose an image<input type="file" accept="image/*" disabled={uploading} onChange={(event) => {
          const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) onBackgroundUpload(file);
        }} /></label>
      </details>
    </details>
    <details className={styles.propertySection}><summary>Typography</summary>
      {color('color', 'Text')}
      <div className={styles.propertyGrid}>{field('fontSize', 'Font size')}<label>Weight<select value={value.fontWeight ?? '400'} onChange={(event) => onFieldChange('fontWeight', event.target.value)}>
        <option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option>
      </select></label></div>
      <ChoiceGroup label="Text align" value={value.textAlign ?? 'start'} onChange={(next) => onFieldChange('textAlign', next)} options={[
        { value: 'start', label: 'Align text left', icon: <AlignLeft size={16} /> },
        { value: 'center', label: 'Align text center', icon: <AlignCenter size={16} /> },
        { value: 'end', label: 'Align text right', icon: <AlignRight size={16} /> },
      ]} />
    </details>
    <details className={styles.advancedProperties}><summary><Square size={14} /> Advanced properties</summary>
      <small>Fine-tune sizing and layout. Empty fields inherit their value.</small>
      {styleGroups.map(({ title, keys }) => <details key={title}><summary>{title}</summary><div className={styles.propertyGrid}>
        {styleControls.filter(({ key }) => keys.some((item) => item === key)).map(({ key, values, numeric }) => key === 'color' || key === 'backgroundColor' || key === 'borderColor'
          ? <div key={key} className={styles.advancedColor}>{color(key, key === 'color' ? 'Text' : key === 'backgroundColor' ? 'Fill' : 'Stroke')}</div>
          : <label key={`${node.id}-${breakpoint}-${key}-${current[key] ?? ''}`}>
          {key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}
          {values ? <select value={current[key] ?? ''} onChange={(event) => onFieldChange(key, event.target.value)}><option value="">Inherit</option>{values.map((option) => <option key={option}>{option}</option>)}</select>
            : <input defaultValue={current[key] ?? ''} placeholder={String(value[key] ?? '')} onBlur={(event) => onFieldChange(key, event.target.value.trim(), numeric)} />}
        </label>)}
      </div></details>)}
    </details>
  </div>;
}
