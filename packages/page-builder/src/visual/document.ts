import { z } from 'zod';
import { validSpacing } from './spacing.js';

const length = z.string().regex(/^(?:0|auto|\d{1,4}(?:\.\d{1,2})?(?:px|rem|%|vh|vw))$/);
const color = z.string().regex(/^#[\da-f]{6}$|^var\(--builder-(?:accent|surface|ink)\)$/i);
const backgroundUrl = z.string().max(2048).regex(/^(?:https:\/\/|\/(?!\/))[^\s"'\\<>]+$/i);
const style = z.object({
  display: z.enum(['block', 'flex', 'grid', 'none']).optional(),
  flexWrap:z.enum(['nowrap','wrap','wrap-reverse']).optional(),
  flexDirection: z.enum(['row', 'column', 'row-reverse', 'column-reverse']).optional(),
  alignItems: z.enum(['start', 'center', 'end', 'stretch','baseline']).optional(),
  justifyContent: z.enum(['start', 'center', 'end', 'space-between','space-around','space-evenly']).optional(),
  columns: z.number().int().min(1).max(12).optional(),
  rows: z.number().int().min(1).max(12).optional(),
  width: length.optional(), height: length.optional(),
  minWidth: length.optional(), maxWidth: length.optional(),
  minHeight: length.optional(), maxHeight: length.optional(),
  padding: z.string().refine((value) => validSpacing(value)).optional(),
  margin: z.string().refine((value) => validSpacing(value, true)).optional(), gap: length.optional(),
  blockAlignment: z.enum(['start', 'center', 'end']).optional(),
  position: z.enum(['static', 'relative', 'sticky']).optional(),
  overflow: z.enum(['visible', 'hidden', 'auto']).optional(),
  color: color.optional(), backgroundColor: color.optional(), borderColor: color.optional(),
  backgroundImage: backgroundUrl.optional(),
  borderWidth: length.optional(), borderRadius: length.optional(),
  fontSize: length.optional(), fontWeight: z.enum(['400', '500', '600', '700']).optional(),
  textAlign: z.enum(['start', 'center', 'end']).optional(),
  shadow: z.enum(['none', 'small', 'large']).optional(),
  opacity: z.number().min(0).max(1).optional(),
}).strict();

export type BuilderStyle = z.infer<typeof style>;
export const breakpoints = ['base', 'tablet', 'mobile'] as const;
export type Breakpoint = typeof breakpoints[number];
const responsive = z.object({ base: style.optional(), tablet: style.optional(), mobile: style.optional() }).strict();
const text = z.string().max(8000);
const url = z.string().max(2048).refine((value) =>
  value === '' || /^(?:https:\/\/[^\s\\]+|\/(?!\/)[^\s\\]*|#[\w-]+)$/i.test(value));
const widgetLinkStyle = z.enum(['link', 'red', 'black', 'white']);
export const tabItems = z.array(z.object({ label: z.string().min(1).max(120), content: text }).strict()).min(1).max(30);
export function readTabItems(value: string) {
  try {
    return tabItems.safeParse(JSON.parse(value));
  } catch {
    return tabItems.safeParse(null);
  }
}

function element<T extends z.ZodRawShape>(
  label: string, children: boolean, fields: T, defaults: z.infer<z.ZodObject<T>>, styles: BuilderStyle,
) {
  return { label, children, properties: z.object(fields).strict(), defaults, styles };
}

export const elements = {
  section: element('Section', true, {}, {}, { padding: '24px' }),
  container: element('Container', true, {}, {}, { maxWidth: '1200px', width: '100%' }),
  flex: element('Flex', true, {}, {}, { display: 'flex', flexDirection: 'column', gap: '16px' }),
  grid: element('Grid', true, {}, {}, { display: 'grid', columns: 2, gap: '16px' }),
  heading: element('Heading', false, { text, level: z.enum(['1', '2', '3', '4', '5', '6']) }, { text: 'Heading', level: '2' }, { fontSize: '32px', fontWeight: '700' }),
  text: element('Text', false, { text }, { text: 'Add your text here.' }, { fontSize: '16px' }),
  image: element('Image', false, { src: url, alt: text }, { src: '', alt: '' }, { width: '100%' }),
  button: element('Button', false, { text, href: url, mode: z.enum(['default', 'white', 'link']).optional() }, { text: 'Learn more', href: '', mode: 'default' }, {}),
  divider: element('Divider', false, {}, {}, { width: '100%' }),
  spacer: element('Spacer', false, {}, {}, { height: '24px' }),
  video: element('Video', false, { src: url, title: text }, { src: '', title: 'Video' }, { width: '100%' }),
  card: element('Card', true, {}, {}, { padding: '24px', borderRadius: '8px', backgroundColor: 'var(--builder-surface)', shadow: 'small' }),
  richText: element('Rich Text', false, { html: z.string().max(32000) }, { html: '<p>Add formatted text here.</p>' }, {}),
  quote: element('Quote', false, { text, attribution: text }, { text: 'Highlight a memorable idea.', attribution: 'Author name' }, {}),
  callout: element('Callout', false, { title: text, text }, { title: 'Good to know', text: 'Highlight a useful detail or next step.' }, {}),
  accordion: element('Accordion', false, { title: text, text }, { title: 'Frequently asked question', text: 'Add an answer here.' }, {}),
  heroSection: element('Hero', false, {
    mode: z.enum(['light', 'dark']), size: z.enum(['large', 'medium']), heading: text, subheading: text,
    breadcrumb: text, bgColor: z.string().regex(/^(?:#[\da-f]{6})?$/i), backgroundImage: url, icon: url,
    ctaStyle: widgetLinkStyle, ctaLabel: text, ctaUrl: url,
  }, {
    mode: 'light', size: 'large', heading: 'Page headline', subheading: 'Introduce your page here.',
    breadcrumb: '', bgColor: '#eeeeee', backgroundImage: '', icon: '', ctaStyle: 'red', ctaLabel: 'Learn more', ctaUrl: '#content',
  }, { maxWidth: '100%', overflow: 'hidden' }),
  infoCard: element('Info card', false, {
    title: text.optional(), description: text, style: z.enum(['vertical', 'horizontal']), image: url,
    linkStyle: widgetLinkStyle, linkLabel: text, linkUrl: url, openNewTab: z.enum(['true', 'false']), linkIcon: url,
  }, {
    title: 'Card title', description: 'Introduce a topic or highlight an important resource.', style: 'vertical', image: '',
    linkStyle: 'link', linkLabel: 'Learn more', linkUrl: '#content', openNewTab: 'false', linkIcon: '',
  }, {}),
  tabs: element('Tabs', false, {
    layout: z.enum(['horizontal', 'vertical']), size: z.enum(['small', 'medium', 'large']),
    items: z.string().max(65536).refine((value) => readTabItems(value).success),
  }, {
    layout: 'horizontal', size: 'medium',
    items: JSON.stringify([{ label: 'Overview', content: 'Add an overview.' }, { label: 'Details', content: 'Add more details.' }]),
  }, {}),
};

export type ElementType = keyof typeof elements;
export type BuilderNode = {
  id: string;
  type: ElementType;
  props: Record<string, string>;
  styles: z.infer<typeof responsive>;
  children: BuilderNode[];
};
export type BuilderDocument = { schemaVersion: 1; root: BuilderNode;access?:{audience:'all'|'adGroups';adGroups:string[]} };

const nodeShape = z.object({
  id: z.string().regex(/^[\w-]{1,80}$/),
  type: z.custom<ElementType>((type) => typeof type === 'string' && Object.hasOwn(elements, type)),
  props: z.record(z.string(), z.string()),
  styles: responsive,
  children: z.array(z.unknown()).max(250),
}).strict();

export function parseDocument(input: unknown): BuilderDocument | null {
  const envelope = z.object({ schemaVersion: z.literal(1), root: z.unknown(),access:z.object({audience:z.enum(['all','adGroups']),adGroups:z.array(z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)).max(200)}).strict().optional() }).strict().safeParse(input);
  if (!envelope.success) return null;
  const ids = new Set<string>();
  function visit(value: unknown, depth: number): BuilderNode | null {
    if (depth > 20 || ids.size >= 1000) return null;
    const result = nodeShape.safeParse(value);
    if (!result.success) return null;
    const node = result.data;
    const definition = elements[node.type];
    if (ids.has(node.id) || (!definition.children && node.children.length) ||
      !definition.properties.safeParse(node.props).success) return null;
    ids.add(node.id);
    const children: BuilderNode[] = [];
    for (const child of node.children) {
      const parsed = visit(child, depth + 1);
      if (!parsed) return null;
      children.push(parsed);
    }
    return { ...node, children };
  }
  const root = visit(envelope.data.root, 0);
  return root?.type === 'section' ? { schemaVersion: 1, root,...(envelope.data.access?{access:envelope.data.access}:{}) } : null;
}

export function createNode(type: ElementType, id:string = crypto.randomUUID()): BuilderNode {
  return { id, type, props: Object.fromEntries(Object.entries(elements[type].defaults).filter((entry):entry is [string,string]=>typeof entry[1]==='string')), styles: {}, children: [] };
}

export function resolveStyle(node: BuilderNode, breakpoint: Breakpoint): BuilderStyle {
  const overrides = [elements[node.type].styles, node.styles.base,
    breakpoint !== 'base' ? node.styles.tablet : undefined,
    breakpoint === 'mobile' ? node.styles.mobile : undefined];
  return overrides.reduce<BuilderStyle>((resolved, override) => ({
    ...resolved, ...override,
    ...(override?.margin !== undefined && !override.blockAlignment ? { blockAlignment: undefined } : {}),
  }), {});
}
