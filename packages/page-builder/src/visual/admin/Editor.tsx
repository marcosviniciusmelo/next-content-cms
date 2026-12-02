'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from 'zustand';


import { Search, Copy, Trash2, Plus, ArrowUp, ArrowDown, ArrowLeft, Eye, EyeOff, Monitor, Redo2, Save, Smartphone, Tablet, Undo2, Upload, Send } from 'lucide-react';
import { AlignLeft, Box, Columns2, Grid2X2, GripVertical, Heading, Image, Layers, Minus, MousePointer2, RectangleHorizontal, Rows2, Video } from 'lucide-react';
import { breakpoints, createNode, elements, parseDocument, readTabItems, resolveStyle, type BuilderNode, type BuilderStyle, type ElementType } from '../document.js';
import { createEditorStore, type PageContent } from '../history.js';
import { documentCss, nodeTag, renderElement } from '../renderer.js';
import { deleteNode, duplicateNode, findNode, insertNode, moveNode, updateNode } from '../tree.js';
import styles from './builder.module.css';
import { insertionParent, nodePath } from '../placement.js';
import { StyleInspector } from './StyleInspector.js';
import { quickStyles, styleControls, styleGroups } from './inspectorConfig.js';
import { useCanvasDrag } from './useCanvasDrag.js';
import { InlineText } from './InlineText.js';
import { RichTextEditor } from './RichTextEditor.js';

import type {LoadedPage,PageRecord,VisualTransport} from '../transport.js';
const panelNames = ['Elements', 'Components'] as const;
const panelIcons = { Elements: Grid2X2, Components: Box };
const viewport = { base: 1440, tablet: 820, mobile: 390 };
const colorKeys = new Set<keyof BuilderStyle>(['color', 'backgroundColor', 'borderColor']);
const tokenColors: Record<string, string> = {
  'var(--builder-accent)': '#4f46e5', 'var(--builder-surface)': '#f5f5f5', 'var(--builder-ink)': '#202124',
};




type SavedComponent = { name: string; node: BuilderNode };

function loadComponents(componentStorageKey:string): SavedComponent[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(componentStorageKey) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.slice(0, 24).flatMap((entry: unknown, index: number) => {
      const named = entry && typeof entry === 'object' && 'node' in entry && 'name' in entry ? entry : undefined;
      const parsed = parseDocument({
        schemaVersion: 1, root: { ...createNode('section'), children: [named ? named.node : entry] },
      });
      const node = parsed?.root.children[0];
      if (!node) return [];
      const name = typeof named?.name === 'string' ? named.name.trim().slice(0, 80) : '';
      return [{ name: name || `${elements[node.type].label} ${index + 1}`, node }];
    });
  } catch {
    return [];
  }
}
const palette = [
  { title: 'Layout', items: [
    ['section', Rows2], ['container', Box], ['flex', Columns2], ['grid', Grid2X2], ['card', Layers],
  ] },
  { title: 'Content', items: [
    ['heading', Heading], ['text', AlignLeft], ['image', Image], ['button', MousePointer2],
    ['video', Video], ['divider', Minus], ['spacer', RectangleHorizontal],
    ['richText', AlignLeft], ['quote', AlignLeft], ['callout', Box], ['accordion', Rows2],
  ] },
] as const;

export function Editor({ initial, admin, onRestore,transport,onClose,settings }: {
  initial: LoadedPage; admin: string; onRestore: (page: PageRecord) => void;transport:VisualTransport;onClose:()=>void;settings?:ReactNode;
}) {
  const [store] = useState(() => createEditorStore({
    title: initial.page.title,
    access: { audience: initial.page.access?.audience ?? 'all', adGroups: initial.page.access?.adGroups?.map(({ groupId }) => groupId) ?? [] },
    document: parseDocument(initial.page.builderDocument) ?? { schemaVersion: 1, root: createNode('section') },
  }));
  const state = useStore(store);
  const theme='light';const menuOpen=false;
  const [inspectorTab,setInspectorTab]=useState<'Content'|'Design'|'Page'>('Content');
  const { content, breakpoint, preview } = state;
  const { document } = content;
  const [baseline, setBaseline] = useState(() => JSON.stringify(content));
  const revision = useRef(initial.page.updatedAt);
  const pending = useRef(false),leaving=useRef(false);
  const [status, setStatus] = useState('Saved');
  const [error, setError] = useState('');
  const [published, setPublished] = useState(initial.published);
  const [uploading, setUploading] = useState(false);
  const [publishedReplacement, setPublishedReplacement] = useState(false);
  const [components, setComponents] = useState(()=>loadComponents(transport.storageKey));
  const [componentName, setComponentName] = useState('');
  const [renamingComponent, setRenamingComponent] = useState<number>();
  const [richEditing, setRichEditing] = useState<string>();
  const [mobilePanel,setMobilePanel]=useState<'canvas'|'elements'|'properties'>('canvas');
  const [elementSearch,setElementSearch]=useState('');
  const insertSearch=useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [resizePreview, setResizePreview] = useState<{ id: string; width: number; height: number }>();
  const resizeOrigin = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const [revisions, setRevisions] = useState(initial.revisions);
  const stage = useRef<HTMLElement>(null);
  const canvasDrag = useCanvasDrag(document, stage);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number }>();
  const transportRef=useRef(transport);transportRef.current=transport;
  const dirty = JSON.stringify(content) !== baseline||transport.settingsDirty===true;
  const legacy = initial.publishedLegacy && !publishedReplacement;
  const selected = findNode(document.root, state.selected) ?? document.root;
  const saveComponents = (next: SavedComponent[]) => {
    try {
      window.localStorage.setItem(transport.storageKey, JSON.stringify(next));
      setComponents(next);
      return true;
    } catch {
      setError('Unable to save the component to this browser.');
      return false;
    }
  };
  const canvasWidth = breakpoint === 'base' && availableWidth > 0 ? availableWidth : viewport[breakpoint];
  const zoom = state.zoom || (availableWidth ? Math.min(100, 100 * availableWidth / canvasWidth) : 100);
  const fullDesktopPreview = preview && breakpoint === 'base' && zoom === 100;

  useEffect(() => {
    const target = stage.current;
    if (!target) return;
    const observer = new ResizeObserver(([entry]) => {if(entry)setAvailableWidth(entry.contentRect.width);});
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const save = useCallback(async (action: 'save' | 'publish' | 'unpublish' | 'restore', versionId?: number) => {
    if (pending.current) return;
    if(globalThis.document.querySelector('.ncc-upload[data-uploading=true]')){setError('Wait for uploads to finish before saving.');return;}
    if(!store.getState().content.title.trim()){setError('Enter a page title before saving.');return;}
    if (action === 'publish' && legacy && !window.confirm('Replace the published legacy layout with this visual document?')) return;
    pending.current = true;
    setError('');
    setStatus(action === 'publish' ? 'Publishing…' : 'Saving…');
    const snapshot = store.getState().content;
    try {
      const page = await transportRef.current.mutate({ action, id: initial.page.id, revision: revision.current, versionId, ...snapshot });
      revision.current = page.updatedAt;
      if (action === 'restore') { onRestore(page); return; }
      if (action === 'save' || action === 'publish') setBaseline(JSON.stringify(snapshot));
      if (action !== 'save') {
        setPublished(action === 'publish');
        setPublishedReplacement(true);
      }
      setStatus(action === 'publish' ? 'Published' : action === 'unpublish' ? 'Unpublished' : 'Saved');
      transportRef.current.load().then((loaded) => setRevisions(loaded.revisions)).catch(() => undefined);
    } catch (cause) {
      setStatus('Save failed');
      setError(cause instanceof Error ? cause.message : 'Unable to save page.');
    } finally {
      pending.current = false;
    }
  }, [initial.page.id, legacy, onRestore, store]);

  useEffect(() => {
    if (!dirty || error || !content.title.trim()) return;
    const timer = window.setTimeout(() => void save('save'), 1100);
    return () => window.clearTimeout(timer);
  }, [baseline, content, dirty, error, save]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {if(!leaving.current)event.preventDefault();};
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (next: PageContent['document']) => state.apply({ ...content, document: next });
  const select = (id: string, append = false) => {
    store.setState({ selected: id });
    setSelection((previous) => append
      ? previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]
      : [id]);
    setContextMenu(undefined);
  };
  const removeSelection = () => {
    change(selection.reduce((draft, id) => deleteNode(draft, id), document));
    select(document.root.id);
  };
  const add = (type: ElementType, parent = selected, index?: number) => {
    const node = createNode(type);
    const target = insertionParent(document, parent.id, node.type);
    if (!target) { setError('Add or select a section before inserting content.'); return; }
    const next = insertNode(document, target.id, node, index);
    if (next !== document) { setError(''); change(next); select(node.id); setMobilePanel('canvas'); }
  };
  const edit = (key: string, value: string, node = selected) => {
    const next = updateNode(document, node.id, (item) => ({ ...item, props: { ...item.props, [key]: value } }));
    if (next === document) setError('Invalid element property.');
    else { setError(''); change(next); }
  };
  const upload = async (file: File, node: BuilderNode, target: 'media' | 'background' | 'heroBackground' | 'cardImage' = 'media') => {
    if (uploading || (target === 'media' && node.type !== 'image' && node.type !== 'video')) return;
    const mediaType = target === 'media' ? node.type : 'image';
    if (!file.type.startsWith(`${mediaType}/`)) {
      setError(`Choose a valid ${mediaType} file.`);
      return;
    }
    setUploading(true);
    setError('');
    try {
      const result = await transport.upload(file);
      const url = result.doc?.url;
      if (!url) throw new Error('The upload endpoint did not return a URL.');
      const latest = store.getState().content;
      const next = updateNode(latest.document, node.id, (item) => target === 'background'
        ? { ...item, styles: { ...item.styles, [breakpoint]: { ...item.styles[breakpoint], backgroundImage: url } } }
        : { ...item, props: { ...item.props, [target === 'heroBackground' ? 'backgroundImage' : target === 'cardImage' ? 'image' : 'src']: url } });
      if (next === latest.document) throw new Error('Unable to attach the uploaded file to this element.');
      store.getState().apply({ ...latest, document: next });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };
  const applyStyles = (patch: BuilderStyle) => {
    const next = updateNode(document, selected.id, (node) => ({
      ...node, styles: { ...node.styles, [breakpoint]: { ...node.styles[breakpoint], ...patch } },
    }));
    if (next === document) setError('Check the spacing values. Use pixels, percentages or auto for margins.');
    else { setError(''); change(next); }
  };
  const changeStyle = (key: keyof BuilderStyle, value: string, numeric?: boolean) => {
    const next = updateNode(document, selected.id, (node) => ({
      ...node, styles: { ...node.styles, [breakpoint]: { ...node.styles[breakpoint], [key]: value === '' ? undefined : numeric ? Number(value) : value } },
    }));
    if (next === document) setError('Invalid style value. Use a number with a CSS unit or a supported preset.');
    else { setError(''); change(next); }
  };
  const onKey = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault(); void save('save'); return;
    }
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault(); if (event.shiftKey) state.redo(); else state.undo();
    }
    if(event.key==='/'&&!preview){event.preventDefault();store.setState({panel:'Elements'});setMobilePanel('elements');requestAnimationFrame(()=>insertSearch.current?.focus());return;}
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='d'&&!preview){event.preventDefault();if(selected.id!==document.root.id)change(duplicateNode(document,selected.id));return;}
    if (event.key === 'Delete' && !preview && selection.some((id) => id !== document.root.id)) {
      event.preventDefault(); removeSelection();
    }
    if (event.key === 'Escape') select(document.root.id);
  };

  const render = (node: BuilderNode, parent?: BuilderNode): ReactNode => {
    const Tag = nodeTag(node.type);
    const container = elements[node.type].children;
    const media = node.type === 'image' || node.type === 'video';
    const renderChildren = node.children.map((child) => render(child, node));
    const actual = !preview && node.type === 'richText' && richEditing === node.id
      ? <RichTextEditor html={node.props.html??''} onCancel={() => setRichEditing(undefined)} onSave={(html) => {
        edit('html', html, node); setRichEditing(undefined);
      }} />
      : renderElement(node, renderChildren, preview ? undefined : (field, content, multiline, tabIndex) =>
      <InlineText key={`${field}-${tabIndex ?? ''}`} label={field} multiline={multiline??false} onCommit={(value) => {
        if (tabIndex === undefined) { edit(field, value, node); return; }
        const parsed = readTabItems(node.props.items??'');
        if (!parsed.success) return;
        edit('items', JSON.stringify(parsed.data.map((item, index) =>
          index === tabIndex ? { ...item, [field]: value } : item)), node);
      }}>{content}</InlineText>);
    const placement = canvasDrag.placement;
    const root = node.id === document.root.id;
    const label = root ? 'Page' : elements[node.type].label;
    const selectedHere = selection.includes(node.id);
    return (
      <Tag key={node.id} data-builder-node={node.id}
        className={`builder-node builder-node-${node.type}${preview ? '' : ` ${styles.node}`}`} data-selected={!preview && selection.includes(node.id)}
        tabIndex={preview ? undefined : 0}
        style={resizePreview?.id === node.id ? {
          width: resolveStyle(node, breakpoint).width === '100%' ? '100%' : resizePreview.width,
          height: resizePreview.height,
        } : undefined}
        data-drop={!preview && placement?.targetId === node.id && placement.edge === 'inside'}
        data-insert={!preview && placement?.targetId === node.id ? placement.edge : undefined}
        onDoubleClick={!preview && node.type === 'richText' ? (event) => { event.stopPropagation(); setRichEditing(node.id); } : undefined}
        onDragOver={!preview && media ? (event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); } : undefined}
        onDrop={!preview && media ? (event) => {
          const file = event.dataTransfer.files[0];
          if (file) { event.preventDefault(); event.stopPropagation(); void upload(file, node); }
        } : undefined}
        onClick={preview ? undefined : (event) => { event.stopPropagation(); if ((event.target as HTMLElement).closest('textarea, input, [role="tab"], [contenteditable]')) return;
          event.preventDefault(); event.currentTarget.focus(); select(node.id, event.shiftKey || event.ctrlKey || event.metaKey); }}
        onContextMenu={preview ? undefined : (event) => { event.preventDefault(); event.stopPropagation(); select(node.id); setContextMenu({ id: node.id, x: event.clientX, y: event.clientY }); }}
      >
        {actual}
        {!preview && <span className={styles.nodeLabel} data-selected-label={selectedHere}>
          {parent && <button type="button" className={styles.moveHandle} aria-label={`Move ${label}`}
            {...canvasDrag.controls({
              type: node.type, label, movingId: node.id,
              insert: ({ parentId, index }) => {
                const target = findNode(document.root, parentId);
                const from = target?.children.findIndex((child) => child.id === node.id) ?? -1;
                change(moveNode(document, node.id, parentId, from >= 0 && from < index ? index - 1 : index));
              },
            }, () => select(node.id))}><GripVertical size={12} /></button>}
          {label}
        </span>}
        {!preview && container && node.children.length === 0 && (root?<div className={styles.canvasEmpty}><span>YOUR CANVAS</span><strong>Start with a section</strong><p>Add elements, arrange your layout, and make it yours.</p><button type="button" onClick={event=>{event.stopPropagation();add('section',node);}}><Plus size={15} aria-hidden="true"/>Add section</button></div>:<span className={styles.empty}>Drop content inside this section</span>)}
        {!preview && selection.length === 1 && selection[0] === node.id && parent && <button className={styles.resize} aria-label="Resize element"
          draggable={false}
          onDragStart={(event) => { event.preventDefault(); event.stopPropagation(); }}
          onPointerDown={(event) => {
            event.preventDefault(); event.stopPropagation();
            const rect = event.currentTarget.parentElement?.getBoundingClientRect();
            if (!rect) return;
            const scale = zoom / 100;
            resizeOrigin.current = { x: event.clientX, y: event.clientY, width: rect.width / scale, height: rect.height / scale };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const origin = resizeOrigin.current;
            if (!origin) return;
            const clamp = (value: number) => Math.max(16, Math.min(4096, Math.round(value)));
            setResizePreview({ id: node.id,
              width: clamp(origin.width + (event.clientX - origin.x) * 100 / zoom),
              height: clamp(origin.height + (event.clientY - origin.y) * 100 / zoom),
            });
          }}
          onPointerCancel={() => { resizeOrigin.current = null; setResizePreview(undefined); }}
          onPointerUp={(event) => {
            event.stopPropagation();
            resizeOrigin.current = null;
            setResizePreview(undefined);
            if (!resizePreview) return;
            change(updateNode(document, node.id, (item) => ({ ...item, styles: {
              ...item.styles, [breakpoint]: { ...item.styles[breakpoint],
                width: resolveStyle(item, breakpoint).width === '100%' ? '100%' : `${resizePreview.width}px`,
                height: `${resizePreview.height}px`,
              },
            } })));
          }} />}
      </Tag>
    );
  };

  function clone(node: BuilderNode): BuilderNode {
    return { ...node, id: createNode(node.type).id, children: node.children.map(clone) };
  }
  function addComponent(item: BuilderNode, parent = selected, index?: number) {
    const node = clone(item);
    const target = insertionParent(document, parent.id, node.type);
    if (!target) { setError('Add or select a section before inserting content.'); return; }
    const next = insertNode(document, target.id, node, index);
    if (next !== document) { setError(''); change(next); select(node.id); setMobilePanel('canvas'); }
  }
  const canvasCss = documentCss(document, 'editor', breakpoint);
  return (
    <div className={styles.editor} data-builder-theme={theme} data-menu-open={menuOpen} data-mobile-panel={mobilePanel} onKeyDown={onKey}>
      <header className={styles.toolbar}>
        <div className={styles.toolGroup} role="group" aria-label="Page">
        
        <a href={admin} onClick={event=>{event.preventDefault();if(!dirty||window.confirm('Discard unsaved changes?')){leaving.current=true;onClose();}}} title="Close editor"><ArrowLeft size={16} aria-hidden="true" /> Pages</a>
        <input placeholder="Page title" required aria-label="Page name" key={content.title} defaultValue={content.title} onBlur={(event) => {
          const title = event.target.value.trim(); state.apply({ ...content, title });
        }} />
        {settings}<span role="status">{dirty && ['Saved', 'Published', 'Unpublished'].includes(status) ? 'Unsaved changes' : status}</span>
        </div>
        <div className={styles.toolGroup} role="group" aria-label="History">
        <button aria-label="Undo" title="Undo" disabled={!state.past.length} onClick={state.undo}><Undo2 size={17} /></button>
        <button aria-label="Redo" title="Redo" disabled={!state.future.length} onClick={state.redo}><Redo2 size={17} /></button>
        </div>
        <div className={styles.toolGroup} role="group" aria-label="Canvas">
        {breakpoints.map((item, index) => {
          const Icon = [Monitor, Tablet, Smartphone][index]??Monitor;
          const name = ['Desktop', 'Tablet', 'Mobile'][index];
          return <button key={item} aria-label={name} title={name} aria-pressed={breakpoint === item} onClick={() => store.setState({ breakpoint: item })}><Icon size={17} /></button>;
        })}
        <select aria-label="Canvas zoom" value={state.zoom} onChange={(event) => store.setState({ zoom: Number(event.target.value) })}>
          <option value={0}>Fit</option>
          {[25, 50, 75, 100, 125].map((zoom) => <option key={zoom} value={zoom}>{zoom}%</option>)}
        </select>
        <button aria-pressed={preview} onClick={() => store.setState({ preview: !preview })}>{preview ? <EyeOff size={17} /> : <Eye size={17} />}{preview ? 'Exit preview' : 'Preview'}</button>
        </div>
        <div className={styles.toolGroup} role="group" aria-label="Publishing">
        <button onClick={() => void save('save')}><Save size={16} /> Save draft</button>
        <button disabled={!transport.mayPublish} className={styles.primary} onClick={() => void save('publish')}><Send size={16} /> Publish</button>
        {published && transport.mayPublish && <button onClick={() => { if (window.confirm('Unpublish this page?')) void save('unpublish'); }}>Unpublish</button>}
        </div>
        <div className={styles.mobileTools}><button type="button" disabled={preview} aria-label="Toggle elements panel" aria-pressed={mobilePanel==='elements'} onClick={()=>setMobilePanel(value=>value==='elements'?'canvas':'elements')}>Elements</button><button type="button" disabled={preview} aria-label="Toggle properties panel" aria-pressed={mobilePanel==='properties'} onClick={()=>setMobilePanel(value=>value==='properties'?'canvas':'properties')}>Properties</button></div>
      </header>
      
      {error && <div role="alert" className={styles.notice}>{error}<button onClick={() => setError('')}>Dismiss</button></div>}
      {legacy && <div className={styles.notice}>This page has a saved legacy layout. Publishing a visual document replaces its public rendering. Previous content stays in the page record and revision history.</div>}
      <div className={styles.workspace} data-preview={preview}>
        {!preview && <aside className={styles.sidebar}>
          <nav aria-label="Editor tools">{panelNames.map((panel) => {
            const Icon = panelIcons[panel];
            return <button key={panel} aria-pressed={panel === state.panel} onClick={() => store.setState({ panel })}><Icon size={15} aria-hidden="true" />{panel}</button>;
          })}</nav>
          {state.panel==='Elements'&&<div className={styles.insertSearch}><Search size={14} aria-hidden="true"/><input ref={insertSearch} aria-label="Search elements" placeholder="Find an element… /" value={elementSearch} onChange={event=>setElementSearch(event.target.value)}/></div>}
          {state.panel === 'Elements' && palette.map(group=>({...group,items:group.items.filter(([type])=>elements[type].label.toLowerCase().includes(elementSearch.toLowerCase()))})).filter(group=>group.items.length).map(({ title, items }) => <section key={title} className={styles.palette}>
            <h2>{title}</h2>
            <div>{items.map(([type, Icon]) => <button key={type} className={styles.libraryItem}
              {...canvasDrag.controls({ type, label: elements[type].label,
                insert: ({ parentId, index }) => { const parent = findNode(document.root, parentId); if (parent) add(type, parent, index); },
              }, () => add(type))}>
              <Icon size={17} aria-hidden="true" />{elements[type].label}
            </button>)}</div>
          </section>)}
          {state.panel === 'Components' && <>
            <h2 className={styles.sidebarTitle}>Default widgets</h2>
            {(['infoCard', 'tabs', 'heroSection'] as const).map((type) => <button key={type}
              className={styles.libraryItem} {...canvasDrag.controls({ type, label: elements[type].label,
                insert: ({ parentId, index }) => { const parent = findNode(document.root, parentId); if (parent) add(type, parent, index); },
              }, () => add(type))}>{elements[type].label}</button>)}
            <h2 className={styles.sidebarTitle}>Saved components</h2>
            <p>Shift-click elements to select several. Components are saved in this browser.</p>
            <label className={styles.componentName}>Component name
              <input value={componentName} maxLength={80} placeholder="Name this selection" onChange={(event) => setComponentName(event.target.value)} />
            </label>
            <button disabled={!selection.some((id) => id !== document.root.id) || components.length >= 24} onClick={() => {
              const chosen: BuilderNode[] = [];
              const collect = (node: BuilderNode) => {
                if (node.id !== document.root.id && selection.includes(node.id)) chosen.push(node);
                else node.children.forEach(collect);
              };
              collect(document.root);
              if (!chosen.length) return;
              const group = chosen.length === 1 ? chosen[0]! : { ...createNode('container'), children: chosen };
              const name = componentName.trim() || `${elements[group.type].label} ${components.length + 1}`;
              if (saveComponents([...components, { name, node: group }])) setComponentName('');
            }}>Save selection as component</button>
            {components.map((item, index) => <div key={`${item.node.id}-${index}`} className={styles.savedComponent}>
              {renamingComponent === index ? <input autoFocus aria-label={`Rename ${item.name}`} defaultValue={item.name} maxLength={80}
                onFocus={(event) => event.currentTarget.select()}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') event.currentTarget.value = item.name;
                  if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
                }} onBlur={(event) => {
                const name = event.currentTarget.value.trim() || item.name;
                if (name !== item.name) saveComponents(components.map((entry, i) => i === index ? { ...entry, name } : entry));
                setRenamingComponent(undefined);
              }} /> : <span className={styles.savedComponentName} title="Double-click to rename"
                onDoubleClick={() => setRenamingComponent(index)}>{item.name}</span>}
              <button type="button" className={styles.libraryItem} aria-label={`Add ${item.name}`} title="Click or drag to add"
                {...canvasDrag.controls({ type: item.node.type, label: item.name,
                  insert: ({ parentId, index }) => { const parent = findNode(document.root, parentId); if (parent) addComponent(item.node, parent, index); },
                }, () => addComponent(item.node))}>+</button>
              <button type="button" aria-label={`Delete saved component ${item.name}`} title="Delete saved component" onClick={() => {
                if (window.confirm(`Delete “${item.name}” from saved components?`)) {
                  setRenamingComponent(undefined);
                  saveComponents(components.filter((_, i) => i !== index));
                }
              }}>×</button>
            </div>)}
          </>}
        </aside>}
        <main className={styles.stage} ref={stage} data-full-preview={fullDesktopPreview}>
          {!fullDesktopPreview && <div className={styles.viewportLabel}>{breakpoint === 'base' ? 'Desktop' : breakpoint === 'tablet' ? 'Tablet' : 'Mobile'} <span>{Math.round(canvasWidth)} px · {Math.round(zoom)}%</span></div>}
          <div className={styles.canvas} data-builder-scope="editor" style={{ width: fullDesktopPreview ? '100%' : canvasWidth, zoom: zoom / 100, containerType: 'inline-size' }}>
            <style>{canvasCss}</style>{render(document.root)}
          </div>
        </main>
        {!preview && <aside role="complementary" className={styles.inspector} aria-label="Inspector">
          <header className={styles.inspectorHeader}>
            <span>Inspector</span>
            <h2>{selected.id === document.root.id ? 'Page' : elements[selected.type].label}</h2>
            <div className={styles.inspectorActions}>
              <button disabled={selected.id === document.root.id} onClick={() => change(duplicateNode(document, selected.id))}><Copy size={13} aria-hidden="true"/>Duplicate</button>
              <button disabled={!selection.some((id) => id !== document.root.id)} onClick={removeSelection}><Trash2 size={13} aria-hidden="true"/>Delete</button>
            </div>
          </header>
          <nav className={styles.selectionPath} aria-label="Selected element path">
            {nodePath(document.root, selected.id).map((node, index) => <button type="button" key={node.id}
              aria-current={node.id === selected.id ? 'true' : undefined} onClick={() => select(node.id)}>
              {index === 0 ? 'Page' : elements[node.type].label}
            </button>)}
          </nav>
          <div className={styles.inspectorTabs} role="group" aria-label="Inspector tabs">{(['Content','Design','Page'] as const).map(tab=><button type="button" key={tab} aria-pressed={inspectorTab===tab} onClick={()=>setInspectorTab(tab)}>{tab}</button>)}</div>
          <div hidden={inspectorTab!=='Content'}><details open><summary>Content</summary>
            {(selected.type === 'image' || selected.type === 'video') && <label className={styles.upload}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void upload(file, selected); }}>
              <Upload size={18} aria-hidden="true" />
              <span>{uploading ? 'Uploading…' : 'Drop a file or choose one'}</span>
              <input type="file" accept={`${selected.type}/*`} disabled={uploading} onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void upload(file, selected);
              }} />
            </label>}
            {selected.type === 'infoCard' && <label>Upload card image
              <input type="file" accept="image/*" disabled={uploading} onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void upload(file, selected, 'cardImage');
              }} />
            </label>}
            {Object.entries({
              ...(selected.type === 'button' ? { mode: 'default' } : {}),
              ...(selected.type === 'infoCard' ? { title: '' } : {}),
              ...selected.props,
            }).map(([key, value]) => {
              if (key === 'html') return <button key={key} type="button" onClick={() => setRichEditing(selected.id)}>Edit formatted text</button>;
              if (key === 'items') {
                const parsed = readTabItems(value);
                if (!parsed.success) return null;
                const items = parsed.data;
                const saveItems = (next: typeof items) => edit(key, JSON.stringify(next));
                return <fieldset key={selected.id}><legend>Tabs</legend>
                  {items.map((item, index) => <div key={index} className={styles.tabFields}>
                    <span>{item.label}</span>
                    <button type="button" disabled={index === 0} aria-label={`Move ${item.label} up`} onClick={() => {
                      const next = [...items];
                      [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                      saveItems(next);
                    }}><ArrowUp size={14} aria-hidden="true"/></button>
                    <button type="button" disabled={index === items.length - 1} aria-label={`Move ${item.label} down`} onClick={() => {
                      const next = [...items];
                      [next[index], next[index + 1]] = [next[index + 1]!, next[index]!];
                      saveItems(next);
                    }}><ArrowDown size={14} aria-hidden="true"/></button>
                    <button type="button" disabled={items.length === 1} onClick={() => saveItems(items.filter((_, i) => i !== index))}>Remove tab</button>
                  </div>)}
                  <button type="button" disabled={items.length >= 30} onClick={() => saveItems([...items, { label: 'New tab', content: 'Add content.' }])}>Add tab</button>
                </fieldset>;
              }
              const options: Record<string, string[]> = {
                level: ['1', '2', '3', '4', '5', '6'], mode: selected.type === 'button' ? ['default', 'white', 'link'] : ['light', 'dark'],
                size: selected.type === 'tabs' ? ['small', 'medium', 'large'] : ['medium', 'large'],
                style: ['vertical', 'horizontal'], layout: ['horizontal', 'vertical'],
                ctaStyle: ['link', 'red', 'black', 'white'], linkStyle: ['link', 'red', 'black', 'white'],
              };
              const label = key === 'src' ? 'Media URL' : key.replace(/([a-z])([A-Z])/g, '$1 $2');
              return <label key={`${selected.id}-${key}-${key === 'bgColor' ? '' : value}`}>{label}
                {options[key] ? <select value={value} onChange={(event) => edit(key, event.target.value)}>
                  {options[key].map((option) => <option key={option}>{option}</option>)}
                </select> : key === 'bgColor' ? <input type="color" value={value || '#ffffff'} onChange={(event) => edit(key, event.target.value)} />
                  : key === 'openNewTab' ? <input type="checkbox" checked={value === 'true'} onChange={(event) => edit(key, String(event.target.checked))} />
                  : ['text', 'description', 'subheading'].includes(key) ? <textarea aria-label={label} rows={3} defaultValue={value} onBlur={(event) => edit(key, event.target.value)} />
                  : <input aria-label={label} defaultValue={value} onBlur={(event) => edit(key, event.target.value)} />}
              </label>;
            })}
          </details>
          </div><div hidden={inspectorTab!=='Design'}><StyleInspector node={selected} breakpoint={breakpoint} onChange={applyStyles} onFieldChange={changeStyle} uploading={uploading} onBackgroundUpload={file=>void upload(file,selected,selected.type==='heroSection'?'heroBackground':'background')}/></div>
          <div hidden={inspectorTab!=='Page'}>
          <details><summary>Page settings</summary>
            <label>Page access
              <select value={content.access?.audience ?? 'all'} onChange={(event) => { setError(''); state.apply({ ...content,
                access: { audience: event.target.value === 'adGroups' ? 'adGroups' : 'all', adGroups: content.access?.adGroups ?? [] },
              }); }}>
                <option value="all">Public</option><option value="adGroups">Restricted</option>
              </select>
            </label>
            {content.access?.audience === 'adGroups' && <label>Group IDs
              <textarea key={content.access.adGroups.join(',')} defaultValue={content.access.adGroups.join(', ')}
                placeholder="Comma-separated group IDs" onBlur={(event) => { setError(''); state.apply({ ...content,
                  access: { audience: 'adGroups', adGroups: event.target.value.split(',').map((id) => id.trim()).filter(Boolean) },
                }); }} />
              <small>Separate group IDs with commas.</small>
            </label>}
          </details>
          <details><summary>Revision history</summary>
            {revisions.map((item) => <button key={item.id} onClick={() => { if (window.confirm('Restore this revision as a draft?')) void save('restore', item.id); }}>
              Restore {item.updatedAt.slice(0, 19).replace('T', ' ')} · {item.status ?? 'draft'}
            </button>)}
          </details>
          </div>
        </aside>}
      </div>
      {canvasDrag.drag && <div className={styles.dragPreview} style={{ left: canvasDrag.drag.x + 14, top: canvasDrag.drag.y + 14 }}>
        {canvasDrag.drag.label} · {canvasDrag.placement ? 'Release to place' : 'Choose a section'}
      </div>}
      {contextMenu && <div className={styles.context} style={{ left: contextMenu.x, top: contextMenu.y }}>
        <button disabled={contextMenu.id === document.root.id} onClick={() => { change(duplicateNode(document, contextMenu.id)); setContextMenu(undefined); }}><Copy size={13} aria-hidden="true"/>Duplicate</button>
        <button disabled={contextMenu.id === document.root.id} onClick={() => { change(deleteNode(document, contextMenu.id)); select(document.root.id); }}><Trash2 size={13} aria-hidden="true"/>Delete</button>
        <button onClick={() => setContextMenu(undefined)}>Close</button>
      </div>}
    </div>
  );
}
