'use client';

import { useRef, useState } from 'react';
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Code, Eraser, Italic, Link2, List, ListOrdered,
  Redo2, Strikethrough, Underline, Undo2, Unlink,
} from 'lucide-react';
import { sanitizeHtml } from '../sanitize.js';
import styles from './builder.module.css';

const groups = [
  [['Undo', 'undo', Undo2], ['Redo', 'redo', Redo2]],
  [['Bold', 'bold', Bold], ['Italic', 'italic', Italic], ['Underline', 'underline', Underline], ['Strike through', 'strikeThrough', Strikethrough]],
  [['Bulleted list', 'insertUnorderedList', List], ['Numbered list', 'insertOrderedList', ListOrdered]],
  [['Align left', 'justifyLeft', AlignLeft], ['Align center', 'justifyCenter', AlignCenter], ['Align right', 'justifyRight', AlignRight]],
  [['Remove link', 'unlink', Unlink], ['Clear formatting', 'removeFormat', Eraser]],
] as const;

export function RichTextEditor({ html, onSave, onCancel }: {
  html: string; onSave: (html: string) => void; onCancel: () => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const [initial] = useState(() => ({ __html: sanitizeHtml(html) }));
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');

  function rememberSelection() {
    const selection = document.getSelection();
    if (!selection?.rangeCount || !field.current?.contains(selection.anchorNode) ||
      !field.current.contains(selection.focusNode)) return;
    range.current = selection.getRangeAt(0).cloneRange();
  }

  function command(name: string, value?: string) {
    const editor = field.current;
    if (!editor) return;
    editor.focus();
    const selection = document.getSelection();
    if (selection && range.current && editor.contains(range.current.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(range.current);
    }
    document.execCommand(name, false, value);
    rememberSelection();
  }

  function apply() {
    const value = sanitizeHtml(field.current?.innerHTML??'');
    if (value.length > 32000) { setError('This block exceeds 32,000 characters of formatted content.'); return; }
    onSave(value);
  }

  function applyLink() {
    const url = link.trim();
    if (!/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)[^\s\\<>"']+$/i.test(url)) {
      setError('Enter a valid link URL.');
      return;
    }
    if (!range.current || range.current.collapsed) {
      setError('Select the text you want to link.');
      return;
    }
    command('createLink', url);
    setLinkOpen(false);
    setError('');
  }

  return <div className={styles.richEditor} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); if (linkOpen) setLinkOpen(false); else onCancel(); }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); apply(); }
  }}>
    <div className={styles.richToolbar} role="group" aria-label="Text formatting">
      <select aria-label="Text style" defaultValue="" onChange={(event) => {
        if (event.target.value) command('formatBlock', event.target.value);
        event.target.value = '';
      }}>
        <option value="" disabled>Text style</option>
        <option value="p">Paragraph</option><option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option><option value="h4">Heading 4</option>
        <option value="blockquote">Quote</option><option value="pre">Code block</option>
      </select>
      {groups.map((group) => <div className={styles.richTools} key={group[0][1]}>
        {group.map(([label, name, Icon]) => <button key={name} type="button" aria-label={label} title={label}
          onMouseDown={(event) => event.preventDefault()} onClick={() => command(name)}><Icon size={16} /></button>)}
      </div>)}
      <div className={styles.richTools}>
        <button type="button" aria-label="Add link" title="Add link" aria-expanded={linkOpen}
          onMouseDown={(event) => event.preventDefault()} onClick={() => {
            rememberSelection(); setError(''); setLinkOpen(!linkOpen);
          }}><Link2 size={16} /></button>
        <button type="button" aria-label="Code block" title="Code block" onMouseDown={(event) => event.preventDefault()}
          onClick={() => command('formatBlock', 'pre')}><Code size={16} /></button>
      </div>
    </div>
    {linkOpen && <div className={styles.richLink}>
      <input autoFocus aria-label="Link URL" placeholder="https://example.com" value={link} onChange={(event) => setLink(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) { event.preventDefault(); applyLink(); } }} />
      <button type="button" onClick={applyLink}>Insert link</button>
    </div>}
    <div ref={field} className={styles.richField} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true"
      aria-label="Rich text content" data-placeholder="Write something…" dangerouslySetInnerHTML={initial}
      onMouseUp={rememberSelection} onKeyUp={rememberSelection} onInput={rememberSelection}
      onPaste={(event) => {
        event.preventDefault();
        rememberSelection();
        const html = sanitizeHtml(event.clipboardData.getData('text/html'));
        if (html) command('insertHTML', html);
        else command('insertText', event.clipboardData.getData('text/plain'));
      }} />
    {error && <p role="alert" className={styles.richError}>{error}</p>}
    <div className={styles.richFooter}>
      <button type="button" onClick={onCancel}>Cancel</button>
      <button type="button" className={styles.richApply} onClick={apply}>Apply text</button>
    </div>
  </div>;
}
