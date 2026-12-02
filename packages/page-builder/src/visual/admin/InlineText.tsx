'use client';

import { useRef, useState, type ReactNode } from 'react';
import styles from './builder.module.css';

export function InlineText({ children, label, multiline, onCommit }: {
  children: ReactNode;
  label: string;
  multiline?: boolean | undefined;
  onCommit: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [revision, setRevision] = useState(0);
  const cancelled = useRef(false);
  const Tag = multiline ? 'div' : 'span';
  return <Tag key={revision} className={styles.inlineText}
    ref={(element) => { if (editing) element?.focus(); }}
    title={editing ? undefined : 'Double-click to edit'}
    aria-label={editing ? label : undefined}
    role={editing ? 'textbox' : undefined}
    aria-multiline={editing && multiline ? true : undefined}
    contentEditable={editing ? 'plaintext-only' : undefined}
    suppressContentEditableWarning
    onDoubleClick={(event) => { event.preventDefault(); event.stopPropagation(); cancelled.current = false; setEditing(true); }}
    onClick={(event) => { if (editing) { event.preventDefault(); event.stopPropagation(); } }}
    onKeyDown={(event) => {
      if (!editing) return;
      event.stopPropagation();
      if (event.key === 'Escape' || (event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey))) {
        event.preventDefault();
        cancelled.current = event.key === 'Escape';
        event.currentTarget.blur();
      }
    }}
    onBlur={(event) => {
      if (!editing) return;
      if (!cancelled.current) onCommit(event.currentTarget.innerText.trim());
      setEditing(false);
      setRevision((value) => value + 1);
    }}
  >{children}</Tag>;
}
