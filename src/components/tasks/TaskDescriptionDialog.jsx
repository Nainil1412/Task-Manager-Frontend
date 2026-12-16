import { request } from '../../services/api.js';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import TaskMetadata from './TaskMetadata.jsx';
import './task-enhancements.css';

export default function TaskDescriptionDialog({ task, onClose, returnFocusRef }) {
  const dialog = useRef(null);
  const titleId = useId();
  const [fullTask, setFullTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    request('/' + encodeURIComponent(task.id), { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setFullTask(data); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message || 'Could not load task details.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [task.id, revision]);
  const html = useMemo(() => DOMPurify.sanitize(fullTask?.descriptionHtml || '', {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li'],
    ALLOWED_ATTR: [],
  }), [fullTask?.descriptionHtml]);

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
      <div className="task-dialog-meta"><span className={`status-badge ${(fullTask?.status || task.status).toLowerCase()}`}>{fullTask?.status || task.status}</span><TaskMetadata task={fullTask || task} /></div>
      <section className="task-dialog-body" aria-label="Full task description" tabIndex={0}>
        {loading ? <p role="status">Loading task details…</p> : error ? <div role="alert" className="task-details-error"><p>{error}</p><button type="button" className="details-retry" onClick={() => setRevision((value) => value + 1)}>Retry task details</button></div> : html ? <div className="rich-description" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="plain-description">{fullTask?.description || 'No description provided.'}</p>}
      </section>
      <footer className="task-dialog-footer"><button type="button" onClick={onClose}>Close</button></footer>
    </dialog>
  );
}
