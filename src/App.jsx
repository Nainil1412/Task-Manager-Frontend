import DeleteTaskDialog from "./components/tasks/DeleteTaskDialog.jsx";
import DuplicateTaskDialog from "./components/tasks/DuplicateTaskDialog.jsx";
import { useDebouncedValue } from "./hooks/useDebouncedValue.js";
import TaskRow from "./components/tasks/TaskRow.jsx";
import RichTextEditor from "./components/forms/RichTextEditor.jsx";
import StatusSelect from "./components/forms/StatusSelect.jsx";
import { useEffect, useRef, useState } from "react";

import { request } from "./services/api.js";
import { useTasks } from "./hooks/useTasks.js";

const FILTERS = ["All", "Pending", "Completed"];


export default function App() {
  const [name, setName] = useState("");
  const [duplicateTask, setDuplicateTask] = useState(null);
  const [duplicateError, setDuplicateError] = useState("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300).trim();
  const [titleError, setTitleError] = useState("");
  const [description, setDescription] = useState({ text: "", html: "" });
  const [status, setStatus] = useState("Pending");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState("");
  const [deleteTask, setDeleteTask] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const deleteReturnFocus = useRef(null);
  const [filter, setFilter] = useState("All");
  const [adding, setAdding] = useState(false);
  const [busyIds, setBusyIds] = useState(new Set());
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const nameInput = useRef(null);
  const addLock = useRef(false);
  const taskLocks = useRef(new Set());

  const {
    tasks,
    counts,
    total,
    loading,
    loadingMore,
    error: loadError,
    hasMore,
    loadMore,
    reload,
  } = useTasks(filter, debouncedSearch);
  const loadSentinel = useRef(null);
  const displayedError = error || loadError;

  useEffect(() => {
    if (
      !hasMore ||
      loading ||
      loadingMore ||
      loadError ||
      adding ||
      busyIds.size ||
      !window.IntersectionObserver ||
      !loadSentinel.current
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "160px" },
    );
    observer.observe(loadSentinel.current);
    return () => observer.disconnect();
  }, [
    hasMore,
    loading,
    loadingMore,
    loadError,
    adding,
    busyIds.size,
    loadMore,
  ]);

  async function addTask(event, allowDuplicate = false) {
    event?.preventDefault();
    if (addLock.current) return;
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 200) {
      setTitleError(
        !trimmedName
          ? "Task title is required."
          : "Task title must be 200 characters or fewer.",
      );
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
    setDuplicateError("");
    try {
      const task = await request("", {
        method: "POST",
        body: JSON.stringify({
          name: trimmedName,
          description: description.text.trim(),
          descriptionHtml: description.text.trim() ? description.html : "",
          status,
          priority,
          dueDate: dueDate || null,
          ...(allowDuplicate ? { allowDuplicate: true } : {}),
        }),
      });
      reload();
      setName("");
      setDescription({ text: "", html: "" });
      setPriority("Medium");
      setDueDate("");
      setAnnouncement(`Added ${task.name}.`);
      setDuplicateTask(null);
    } catch (err) {
      if (err.code === "DUPLICATE_TITLE") setDuplicateTask({ title: trimmedName });
      else {
        const message = err.message === "Failed to fetch" ? "Could not connect to the server. Please try again." : err.message;
        if (allowDuplicate) setDuplicateError(message);
        else setError(message);
      }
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
    if (action === "delete") setDeleteError("");
    try {
      if (action === "delete") {
        await request(`/${encodeURIComponent(task.id)}`, { method: "DELETE" });
        reload();
        setAnnouncement(`Deleted ${task.name}.`);
        setDeleteTask(null);
      } else {
        const nextStatus =
          requestedStatus ??
          (task.status === "Pending" ? "Completed" : "Pending");
        const updated = await request(`/${encodeURIComponent(task.id)}`, {
          method: "PUT",
          body: JSON.stringify({ status: nextStatus }),
        });
        reload();
        setAnnouncement(`${task.name} marked ${nextStatus.toLowerCase()}.`);
      }
    } catch (err) {
      const message = err.message === "Failed to fetch" ? "Could not connect to the server. Please try again." : err.message;
      if (action === "delete") setDeleteError(message);
      else setError(message);
    } finally {
      taskLocks.current.delete(task.id);
      setBusyIds(new Set(taskLocks.current));
    }
  }

  const completedCount = counts.Completed;
  const pendingCount = counts.Pending;
  const visibleTasks = tasks;
  const completion = counts.All
    ? Math.round((completedCount / counts.All) * 100)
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
            <strong>{counts.All.toString().padStart(2, "0")}</strong>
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
              {counts.All && completedCount === counts.All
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
          <form
            className="add-form"
            onSubmit={addTask}
            aria-label="Add a task"
            noValidate
          >
            <div className="name-field">
              <label htmlFor="task-name">Task title</label>
              <input
                ref={nameInput}
                id="task-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (event.target.value.trim()) setTitleError("");
                }}
                aria-invalid={Boolean(titleError)}
                aria-describedby={titleError ? "task-title-error" : undefined}
                placeholder="What needs to get done?"
                maxLength={200}
                required
                disabled={adding || loading}
                autoComplete="off"
              />
              {titleError && (
                <p className="field-error" id="task-title-error" role="alert">
                  {titleError}
                </p>
              )}
            </div>
            <StatusSelect
              value={status}
              onChange={setStatus}
              disabled={adding || loading}
            />
            <div className="task-planning-fields">
              <StatusSelect label="Priority" options={["Low", "Medium", "High"]} value={priority} onChange={setPriority} disabled={adding || loading} />
              <div><label htmlFor="task-due-date">Due date <span className="optional-label">(optional)</span></label><input id="task-due-date" type="date" aria-label="Due date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} disabled={adding || loading} /></div>
            </div>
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
          {displayedError && (
            <div className="error-message" role="alert">
              <span>{displayedError}</span>
              {!loading && (
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    reload();
                  }}
                  disabled={adding || busyIds.size > 0}
                >
                  Reload tasks
                </button>
              )}
            </div>
          )}
          <div className="task-search"><label htmlFor="task-search">Search tasks</label><div className="search-field"><input id="task-search" type="search" value={search} maxLength={200} onChange={(event) => setSearch(event.target.value)} placeholder="Search by title or description…" />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>×</button>}</div></div>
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
              {total} {total === 1 ? "task" : "tasks"}
            </span>
          </div>
          {loading ? (
            <div className="empty-state" role="status">
              <span className="loading-indicator" />
              Loading your tasks…
            </div>
          ) : visibleTasks.length ? (
            <ul className="task-list" aria-label={`${filter} tasks`}>
              {visibleTasks.map((task, index) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  number={index + 1}
                  busy={busyIds.has(task.id)}
                  onStatusChange={(item, nextStatus) =>
                    changeTask(item, "status", nextStatus)
                  }
                  onDelete={(item, trigger) => { deleteReturnFocus.current = trigger || document.activeElement; setDeleteError(""); setDeleteTask(item); }}
                  onEdit={(updated) => { reload(); setAnnouncement(`Updated ${updated.name}.`); }}
                />
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">
                ✓
              </span>
              <h3>
                {debouncedSearch ? "No matching tasks." : filter === "All"
                  ? "A fresh start."
                  : `No ${filter.toLowerCase()} tasks.`}
              </h3>
              <p>
                {debouncedSearch ? "Try another search or change the status filter." : filter === "All"
                  ? "Add your first task above. Good things start with one small step."
                  : filter === "Pending"
                    ? "You’re all caught up. Add a task whenever you’re ready."
                    : "Complete a task and celebrate your first win."}
              </p>
            </div>
          )}
          {!loading && tasks.length > 0 && (
            <div className="pagination-footer" ref={loadSentinel}>
              <span role="status">
                Showing {tasks.length} of {total} tasks
                {loadingMore ? " · Loading more…" : ""}
              </span>
              {hasMore && (
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore || adding || busyIds.size > 0}
                >
                  {loadingMore
                    ? "Loading…"
                    : loadError
                      ? "Retry loading more"
                      : "Load more"}
                </button>
              )}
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
      {deleteTask && <DeleteTaskDialog task={deleteTask} busy={busyIds.has(deleteTask.id)} error={deleteError} returnFocusRef={deleteReturnFocus} onConfirm={() => changeTask(deleteTask, "delete")} onCancel={() => { setDeleteTask(null); setDeleteError(""); requestAnimationFrame(() => deleteReturnFocus.current?.isConnected && deleteReturnFocus.current.focus()); }} />}
      {duplicateTask && <DuplicateTaskDialog title={duplicateTask.title} busy={adding} error={duplicateError} onConfirm={() => addTask(null, true)} onRename={() => { setDuplicateTask(null); setDuplicateError(""); requestAnimationFrame(() => { nameInput.current?.focus(); nameInput.current?.select(); }); }} />}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
}
