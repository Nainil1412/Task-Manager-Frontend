export default function TaskMetadata({ task }) {
  const priority = ['Low', 'Medium', 'High'].includes(task.priority) ? task.priority : 'Medium';
  const today = new Date();
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const overdue = task.status === 'Pending' && task.dueDate && task.dueDate < localToday;
  const parts = task.dueDate?.split('-').map(Number);
  const date = parts?.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : null;
  return (
    <div className="task-enhancement-meta">
      <span className={`priority-badge priority-${priority.toLowerCase()}`}>{priority} priority</span>
      {date && !Number.isNaN(date.getTime()) && <time dateTime={task.dueDate} className={overdue ? 'task-due is-overdue' : 'task-due'}>Due {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)}</time>}
      {overdue && <span className="overdue-badge">Overdue</span>}
    </div>
  );
}
