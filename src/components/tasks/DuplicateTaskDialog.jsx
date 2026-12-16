import { useEffect, useId, useRef } from 'react';

export default function DuplicateTaskDialog({ title, busy, error, onConfirm, onRename }) {
  const dialog = useRef(null);
  const headingId = useId();
  useEffect(() => {
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    return () => { element.close(); document.body.style.overflow = overflow; };
  }, []);
  return (
    <dialog ref={dialog} className="task-dialog duplicate-dialog" aria-labelledby={headingId}
      onClose={(event) => { if (!event.currentTarget.open && !busy) onRename(); }}
      onCancel={(event) => { event.preventDefault(); if (!busy) onRename(); }}>
      <header className="task-dialog-header"><div><p className="task-dialog-eyebrow">Duplicate title</p><h2 id={headingId}>Task already exists</h2></div><button type="button" className="dialog-close" aria-label="Close duplicate warning" disabled={busy} onClick={onRename}>×</button></header>
      <section className="task-dialog-body"><p>You already have a task titled <strong className="duplicate-title">{title}</strong>.</p><p>Create another task with the same title, or change the title while keeping your description.</p>{error && <p role="alert" className="task-details-error">{error}</p>}</section>
      <footer className="task-dialog-footer duplicate-actions"><button type="button" className="secondary-button" disabled={busy} onClick={onRename}>Change title</button><button type="button" disabled={busy} onClick={onConfirm}>{busy ? 'Creating…' : 'Create with same title'}</button></footer>
    </dialog>
  );
}
