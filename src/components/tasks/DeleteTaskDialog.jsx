import { useEffect, useId, useRef } from 'react';
import './task-enhancements.css';

export default function DeleteTaskDialog({ task, busy = false, error = '', onConfirm, onCancel, returnFocusRef }) {
  const dialog = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const busyRef = useRef(busy);
  busyRef.current = busy;
  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    if (!element.open) element.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      returnFocusRef?.current?.focus();
    };
  }, [returnFocusRef]);
  const dismiss = () => { if (!busyRef.current) onCancel(); };
  return (
    <dialog ref={dialog} className="task-dialog delete-task-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
      onClose={(event) => { if (!event.currentTarget.open && !busyRef.current) onCancel(); }}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}>
      <header className="task-dialog-header"><div><p className="task-dialog-eyebrow">Please confirm</p><h2 id={titleId}>Delete task</h2></div></header>
      <div className="task-dialog-body"><p id={descriptionId}>Delete <strong>{task.name}</strong>? This action cannot be undone.</p>{error && <p className="edit-field-error" role="alert">{error}</p>}</div>
      <footer className="task-dialog-footer"><button type="button" className="dialog-secondary" onClick={dismiss} disabled={busy} autoFocus>Cancel</button><button type="button" className="dialog-danger" onClick={onConfirm} disabled={busy}>{busy ? 'Deleting…' : 'Delete task'}</button></footer>
    </dialog>
  );
}
