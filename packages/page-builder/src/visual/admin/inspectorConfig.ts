import type { BuilderStyle } from '../document.js';

export const styleControls: { key: keyof BuilderStyle; values?: readonly string[]; numeric?: boolean }[] = [
  { key: 'display', values: ['block', 'flex', 'grid', 'none'] },
  { key: 'flexDirection', values: ['row', 'column', 'row-reverse', 'column-reverse'] },
  { key: 'alignItems', values: ['start', 'center', 'end', 'stretch'] },
  { key: 'justifyContent', values: ['start', 'center', 'end', 'space-between'] },
  { key: 'columns', numeric: true }, { key: 'rows', numeric: true },
  { key: 'width' }, { key: 'height' }, { key: 'minWidth' }, { key: 'maxWidth' }, { key: 'minHeight' }, { key: 'maxHeight' },
  { key: 'padding' }, { key: 'margin' }, { key: 'gap' },
  { key: 'position', values: ['static', 'relative', 'sticky'] },
  { key: 'overflow', values: ['visible', 'hidden', 'auto'] },
  { key: 'fontSize' }, { key: 'fontWeight', values: ['400', '500', '600', '700'] },
  { key: 'textAlign', values: ['start', 'center', 'end'] },
  { key: 'color' }, { key: 'backgroundColor' }, { key: 'backgroundImage' }, { key: 'borderWidth' }, { key: 'borderColor' }, { key: 'borderRadius' },
  { key: 'shadow', values: ['none', 'small', 'large'] }, { key: 'opacity', numeric: true },
];
export const styleGroups = [
  { title: 'Layout', keys: ['display', 'flexDirection', 'alignItems', 'justifyContent', 'columns', 'rows', 'gap', 'position', 'overflow'] },
  { title: 'Size and spacing', keys: ['width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'padding', 'margin'] },
  { title: 'Typography', keys: ['fontSize', 'fontWeight', 'textAlign', 'color'] },
  { title: 'Appearance', keys: ['backgroundColor', 'backgroundImage', 'borderWidth', 'borderColor', 'borderRadius', 'shadow', 'opacity'] },
] as const;
export const quickStyles = [
  { key: 'blockAlignment', label: 'Place on page', options: [['start', 'Left'], ['center', 'Centered'], ['end', 'Right']] },
  { key: 'width', label: 'Element width', options: [['100%', 'Full width'], ['80%', 'Wide'], ['60%', 'Medium'], ['40%', 'Narrow'], ['auto', 'Automatic']] },
  { key: 'textAlign', label: 'Text alignment', options: [['start', 'Left'], ['center', 'Centered'], ['end', 'Right']] },
  { key: 'padding', label: 'Space inside', options: [['0', 'None'], ['12px', 'Small'], ['24px', 'Medium'], ['48px', 'Large']] },
] as const;
