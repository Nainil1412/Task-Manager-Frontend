import DOMPurify from 'dompurify';
import { useRef, useState } from 'react';
import StatusSelect from '../forms/StatusSelect.jsx';
import TaskDescriptionDialog from './TaskDescriptionDialog.jsx';
import TaskEditDialog from './TaskEditDialog.jsx';
import TaskMetadata from './TaskMetadata.jsx';
import './task-enhancements.css';

export default function TaskRow({ task, number, busy, onDelete, onStatusChange, onEdit }) {
  const completed = task.status === "Completed";
  const [showDetails, setShowDetails] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const editTrigger = useRef(null);
  const detailsTrigger = useRef(null);
  const plainDescription =
    task.description ||
    new DOMParser().parseFromString(
      DOMPurify.sanitize(task.descriptionHtml || "", {
        ALLOWED_TAGS: [],
        ALLOWED_ATTR: [],
      }),
      "text/html",
    ).body.textContent ||
    "";
  const preview = plainDescription.replace(/\s+/g, " ").trim();
  const previewText =
    preview.length > 220 ? preview.slice(0, 220).trimEnd() + "…" : preview;
  return (
    <li className={`task-row ${completed ? "is-completed" : ""}`}>
      <span className="task-number" aria-label={`Task number ${number}`}>
        {number}
      </span>
      <div className="task-details">
        <span className="task-name">{task.name}</span>
        <TaskMetadata task={task} />
        {previewText && (
          <>
            <p className="task-description task-preview">{previewText}</p>
          </>
        )}
        <button
          type="button"
          className="view-details"
          ref={detailsTrigger}
          aria-label={`View details for ${task.name}`}
          onClick={() => setShowDetails(true)}
        >
          View details <span aria-hidden="true">↗</span>
        </button>
        {showDetails && (
          <TaskDescriptionDialog
            task={task}
            returnFocusRef={detailsTrigger}
            onClose={() => setShowDetails(false)}
          />
        )}
      </div>
      <StatusSelect
        value={task.status}
        onChange={(status) => onStatusChange(task, status)}
        disabled={busy}
        label={`Status for ${task.name}`}
        compact
      />
      <div className="task-row-actions">
      <button type="button" ref={editTrigger} className="edit-task-button" aria-label={`Edit ${task.name}`} disabled={busy} onClick={() => setShowEdit(true)}>Edit</button>
      <button
        className="delete-button"
        type="button"
        aria-label={`Delete ${task.name}`}
        disabled={busy}
        onClick={(event) => onDelete(task, event.currentTarget)}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" />
        </svg>
      </button>
      </div>
      {showEdit && <TaskEditDialog task={task} returnFocusRef={editTrigger} onClose={() => setShowEdit(false)} onSaved={(updated) => { setShowEdit(false); onEdit?.(updated); }} />}
    </li>
  );
}

