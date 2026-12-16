import DOMPurify from 'dompurify';
import { useRef, useState } from 'react';
import StatusSelect from '../forms/StatusSelect.jsx';
import TaskDescriptionDialog from './TaskDescriptionDialog.jsx';

export default function TaskRow({ task, number, busy, onDelete, onStatusChange }) {
  const completed = task.status === "Completed";
  const [showDetails, setShowDetails] = useState(false);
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
      <button
        className="delete-button"
        type="button"
        aria-label={`Delete ${task.name}`}
        disabled={busy}
        onClick={() => onDelete(task)}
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
    </li>
  );
}

