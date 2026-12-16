import { useEffect, useId, useMemo, useRef } from 'react';
import DOMPurify from 'dompurify';

export default function TaskDescriptionDialog({ task, onClose, returnFocusRef }) {
  const dialog = useRef(null);
  const titleId = useId();
  const html = useMemo(() => DOMPurify.sanitize(task.descriptionHtml || '', {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li'],
    ALLOWED_ATTR: [],
  }), [task.descriptionHtml]);

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      returnFocusRef?.current?.focus();
    };
  }, [returnFocusRef]);

  return (
    <dialog
      ref={dialog}
      className="task-dialog"
      aria-labelledby={titleId}
      onClose={(event) => {
        // React StrictMode reopens the dialog after effect cleanup. Ignore the
        // cleanup's queued close event if this dialog has already reopened.
        if (!event.currentTarget.open) onClose();
      }}
      onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <header className="task-dialog-header">
        <div><p className="task-dialog-eyebrow">Task details</p><h2 id={titleId}>{task.name}</h2></div>
        <button type="button" className="dialog-close" aria-label="Close task details" onClick={onClose} autoFocus>×</button>
      </header>
      <div className="task-dialog-meta"><span className={`status-badge ${task.status.toLowerCase()}`}>{task.status}</span></div>
      <section className="task-dialog-body" aria-label="Full task description" tabIndex={0}>
        {html ? <div className="rich-description" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="plain-description">{task.description}</p>}
      </section>
      <footer className="task-dialog-footer"><button type="button" onClick={onClose}>Close</button></footer>
    </dialog>
  );
}
