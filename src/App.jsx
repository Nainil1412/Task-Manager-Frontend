import DOMPurify from "dompurify";
import TaskDescriptionDialog from "./TaskDescriptionDialog.jsx";
import RichTextEditor from "./RichTextEditor.jsx";
import StatusSelect from "./StatusSelect.jsx";
import { useEffect, useRef, useState } from "react";

const FILTERS = ["All", "Pending", "Completed"];

async function request(path = "", options = {}) {
  const response = await fetch(`/api/tasks${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    try {
      const body = await response.json();
      message = typeof body.error === "string" ? body.error : message;
    } catch {
      /* A proxy or server can return a non-JSON error. */
    }
    throw new Error(message);
  }
  return response.status === 204 ? null : response.json();
}

function TaskRow({ task, busy, onToggle, onDelete, onStatusChange }) {
  const completed = task.status === "Completed";
  const [showDetails, setShowDetails] = useState(false);
  const detailsTrigger = useRef(null);
  const plainDescription = task.description || new DOMParser().parseFromString(
    DOMPurify.sanitize(task.descriptionHtml || "", { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }), "text/html"
  ).body.textContent || "";
  const preview = plainDescription.replace(/\s+/g, " ").trim();
  const previewText = preview.length > 220 ? preview.slice(0, 220).trimEnd() + "…" : preview;
  return (
    <li className={`task-row ${completed ? "is-completed" : ""}`}>
      <button
        className="task-checkbox"
        type="button"
        role="checkbox"
        aria-checked={completed}
        aria-label={`Mark ${task.name} as ${completed ? "pending" : "completed"}`}
        disabled={busy}
        onClick={() => onToggle(task)}
      >
        {completed && <span aria-hidden="true">✓</span>}
      </button>
      <div className="task-details">
        <span className="task-name">{task.name}</span>
        {previewText && (
          <>
            <p className="task-description task-preview">{previewText}</p>
            <button type="button" className="view-details" ref={detailsTrigger} aria-label={`View details for ${task.name}`} onClick={() => setShowDetails(true)}>View details <span aria-hidden="true">↗</span></button>
          </>
        )}
        {showDetails && <TaskDescriptionDialog task={task} returnFocusRef={detailsTrigger} onClose={() => setShowDetails(false)} />}
      </div>
      <StatusSelect value={task.status} onChange={(status) => onStatusChange(task, status)} disabled={busy} label={`Status for ${task.name}`} compact />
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

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [name, setName] = useState("");
  const [titleError, setTitleError] = useState("");
  const [description, setDescription] = useState({ text: "", html: "" });
  const [status, setStatus] = useState("Pending");
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [busyIds, setBusyIds] = useState(new Set());
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [reload, setReload] = useState(0);
  const nameInput = useRef(null);
  const addLock = useRef(false);
  const taskLocks = useRef(new Set());

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    request("", { signal: controller.signal })
      .then(setTasks)
      .catch((err) => {
        if (err.name !== "AbortError")
          setError(
            "Could not load tasks. Check that the server is running and try again.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  async function addTask(event) {
    event.preventDefault();
    if (addLock.current) return;
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 200) {
      setTitleError(!trimmedName ? "Task title is required." : "Task title must be 200 characters or fewer.");
      setError("");
      nameInput.current?.focus();
      return;
    }
    if (description.text.trim().length > 32767) {
      setError("Description is too long. Please shorten it.");
      return;
    }
    setTitleError("");
    addLock.current = true;
    setAdding(true);
    setError("");
    try {
      const task = await request("", {
        method: "POST",
        body: JSON.stringify({
          name: trimmedName,
          description: description.text.trim(),
          descriptionHtml: description.text.trim() ? description.html : "",
          status,
        }),
      });
      setTasks((current) => [...current, task]);
      setName("");
      setDescription({ text: "", html: "" });
      setAnnouncement(`Added ${task.name}.`);
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Could not connect to the server. Please try again."
          : err.message,
      );
    } finally {
      addLock.current = false;
      setAdding(false);
      requestAnimationFrame(() => nameInput.current?.focus());
    }
  }

  async function changeTask(task, action, requestedStatus) {
    if (taskLocks.current.has(task.id)) return;
    taskLocks.current.add(task.id);
    setBusyIds(new Set(taskLocks.current));
    setError("");
    try {
      if (action === "delete") {
        await request(`/${encodeURIComponent(task.id)}`, { method: "DELETE" });
        setTasks((current) => current.filter((item) => item.id !== task.id));
        setAnnouncement(`Deleted ${task.name}.`);
      } else {
        const nextStatus = requestedStatus ?? (task.status === "Pending" ? "Completed" : "Pending");
        const updated = await request(`/${encodeURIComponent(task.id)}`, {
          method: "PUT",
          body: JSON.stringify({ status: nextStatus }),
        });
        setTasks((current) =>
          current.map((item) => (item.id === task.id ? updated : item)),
        );
        setAnnouncement(`${task.name} marked ${nextStatus.toLowerCase()}.`);
      }
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Could not connect to the server. Please try again."
          : err.message,
      );
    } finally {
      taskLocks.current.delete(task.id);
      setBusyIds(new Set(taskLocks.current));
    }
  }

  const completedCount = tasks.filter(
    (task) => task.status === "Completed",
  ).length;
  const pendingCount = tasks.length - completedCount;
  const visibleTasks = tasks.filter(
    (task) => filter === "All" || task.status === filter,
  );
  const counts = {
    All: tasks.length,
    Pending: pendingCount,
    Completed: completedCount,
  };
  const completion = tasks.length
    ? Math.round((completedCount / tasks.length) * 100)
    : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Task Manager home">
          <span className="brand-icon" aria-hidden="true">
            ✓
          </span>
          task manager<span className="brand-dot">.</span>
        </a>
      </header>
      <main>
        <section className="intro" aria-labelledby="page-title">
          <h1 id="page-title">
            Make room for <span>progress.</span>
          </h1>
          <p className="intro-copy">
            Capture your to-dos, find your focus, and take it one task at a
            time.
          </p>
        </section>
        <section className="overview" aria-label="Task overview">
          <div className="stat">
            <span className="stat-label">Total tasks</span>
            <strong>{tasks.length.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">Everything on your list</span>
          </div>
          <div className="stat">
            <span className="stat-label">
              <span className="small-dot amber" />
              Pending
            </span>
            <strong>{pendingCount.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">Ready when you are</span>
          </div>
          <div className="stat">
            <span className="stat-label">
              <span className="small-dot green" />
              Completed
            </span>
            <strong>{completedCount.toString().padStart(2, "0")}</strong>
            <span className="stat-caption">Small wins, real progress</span>
          </div>
          <div className="progress-stat">
            <span className="stat-label">
              Your progress <strong>{completion}%</strong>
            </span>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="Tasks completed"
              aria-valuenow={completion}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div style={{ width: `${completion}%` }} />
            </div>
            <span className="stat-caption">
              {tasks.length && completedCount === tasks.length
                ? "All done. Enjoy the breathing room."
                : "Every completed task counts."}
            </span>
          </div>
        </section>
        <section className="workspace" aria-labelledby="tasks-title">
          <div className="workspace-heading">
            <div>
              <p className="eyebrow">ONE STEP AT A TIME</p>
              <h2 id="tasks-title">Your tasks</h2>
            </div>
            <span className="workspace-marker" aria-hidden="true">
              ↗
            </span>
          </div>
          <form className="add-form" onSubmit={addTask} aria-label="Add a task" noValidate>
            <div className="name-field">
              <label htmlFor="task-name">Task title</label>
              <input
                ref={nameInput}
                id="task-name"
                value={name}
                onChange={(event) => { setName(event.target.value); if (event.target.value.trim()) setTitleError(""); }}
                aria-invalid={Boolean(titleError)}
                aria-describedby={titleError ? "task-title-error" : undefined}
                placeholder="What needs to get done?"
                maxLength={200}
                required
                disabled={adding || loading}
                autoComplete="off"
              />
              {titleError && <p className="field-error" id="task-title-error" role="alert">{titleError}</p>}
            </div>
            <StatusSelect
              value={status}
              onChange={setStatus}
              disabled={adding || loading}
            />
            <div className="description-field">
              <label id="task-description-label">Task description</label>
              <RichTextEditor
                labelId="task-description-label"
                value={description}
                onChange={setDescription}
                disabled={adding || loading}
              />
            </div>
            <button
              className="add-button"
              type="submit"
              disabled={adding || loading}
            >
              <span aria-hidden="true">＋</span>
              {adding ? "Adding…" : "Add task"}
            </button>
          </form>
          {error && (
            <div className="error-message" role="alert">
              <span>{error}</span>
              {!loading && (
                <button
                  type="button"
                  onClick={() => setReload((value) => value + 1)}
                  disabled={adding || busyIds.size > 0}
                >
                  Reload tasks
                </button>
              )}
            </div>
          )}
          <div className="list-toolbar">
            <div className="filters" role="group" aria-label="Filter tasks">
              {FILTERS.map((item) => (
                <button
                  type="button"
                  key={item}
                  aria-pressed={filter === item}
                  className={filter === item ? "active" : ""}
                  onClick={() => setFilter(item)}
                >
                  {item}
                  <span>{counts[item]}</span>
                </button>
              ))}
            </div>
            <span className="list-count">
              {visibleTasks.length}{" "}
              {visibleTasks.length === 1 ? "task" : "tasks"}
            </span>
          </div>
          {loading ? (
            <div className="empty-state" role="status">
              <span className="loading-indicator" />
              Loading your tasks…
            </div>
          ) : visibleTasks.length ? (
            <ul className="task-list" aria-label={`${filter} tasks`}>
              {visibleTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  busy={busyIds.has(task.id)}
                  onToggle={(item) => changeTask(item, "toggle")}
                  onStatusChange={(item, nextStatus) => changeTask(item, "status", nextStatus)}
                  onDelete={(item) => changeTask(item, "delete")}
                />
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">
                ✓
              </span>
              <h3>
                {filter === "All"
                  ? "A fresh start."
                  : `No ${filter.toLowerCase()} tasks.`}
              </h3>
              <p>
                {filter === "All"
                  ? "Add your first task above. Good things start with one small step."
                  : filter === "Pending"
                    ? "You’re all caught up. Add a task whenever you’re ready."
                    : "Complete a task and celebrate your first win."}
              </p>
            </div>
          )}
          <div className="workspace-footer">
            <span className="small-dot green" />
            <span>
              Tasks are stored in memory and reset when the server restarts.
            </span>
          </div>
        </section>
      </main>
      <footer className="page-footer">
        <span>Task Manager</span>
      </footer>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
}
