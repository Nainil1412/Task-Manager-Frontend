# Task Manager Frontend

A React interface for creating and tracking tasks. It connects to the [Task Manager Backend](https://github.com/Nainil1412/Task-Manager-Backend), built with Node.js and Express.

## Features

- Add a task with a title, rich description, status, priority, and optional due date.
- Edit existing tasks without losing rich formatting, with duplicate-title confirmation when renaming.
- Confirm or cancel deletion before a task is removed.
- See Low/Medium/High priorities, due dates, and overdue indicators for pending tasks.
- View compact task previews, open full descriptions in a scrollable details dialog, change status using the inline dropdown, and delete tasks.
- Filter tasks by All, Pending, or Completed with accurate server totals.
- Search titles and full descriptions with a 300 ms debounce.
- Confirm duplicate titles before creating another task, or keep the draft and change its title.
- Load tasks in batches of 15 with infinite scrolling, a Load more fallback, and continuous row numbering.
- See task totals and completion progress.
- Use the responsive interface with keyboard controls, loading indicators, validation, and error messages.

Task data is stored in the backend's memory. Restarting the backend clears all tasks. No database is required.

## Requirements

- Node.js 22 or newer
- npm
- Git

## Run locally

Clone the two repositories as sibling folders:

```bash
git clone https://github.com/Nainil1412/Task-Manager-Frontend.git frontend
git clone https://github.com/Nainil1412/Task-Manager-Backend.git backend
```

Start the backend in one terminal:

```bash
cd backend
npm ci
npm run dev
```

Start the frontend in a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Keep both terminals running. The backend runs on port **3001**; Vite proxies frontend requests under `/api` to `http://127.0.0.1:3001`.

## Checks

Run these commands from the frontend folder:

```bash
npm test
npm run build
npm audit
```

The tests use Vitest and React Testing Library to verify task actions, filtering, validation, loading, and error handling. The production build is generated in `dist/`.

GitHub Actions runs dependency installation, tests, a production build, and a dependency security audit on pushes and pull requests.

## Project structure

```text
src/
  components/
    tasks/          TaskRow and full-description dialog
    forms/          Status select, rich text editor, and their tests
  hooks/            Paginated task loading and hook tests
  services/         Shared HTTP API client
  styles/           Global and rich text editor styles
  test/             Shared test environment setup
  App.jsx           Main task workflow and page layout
  App.test.jsx      Application integration tests
  main.jsx          React entry point
e2e/                Desktop and mobile browser tests
index.html          HTML entry point
vite.config.js      Development proxy, build, and unit test configuration
playwright.config.js Browser test configuration
```

## API integration

| Method | Frontend request | Purpose |
| --- | --- | --- |
| GET | `/api/tasks?limit=15&status=All` | Load a page of task previews and counts |
| GET | `/api/tasks/:id` | Load the complete task for the details modal |
| POST | `/api/tasks` | Create a task |
| PUT | `/api/tasks/:id` | Change a task's status |
| PATCH | `/api/tasks/:id` | Edit title, description, status, priority, or due date |
| DELETE | `/api/tasks/:id` | Delete a task |

Task titles are trimmed and limited to 200 characters. Optional rich text descriptions support bold, italic, underline, strikethrough, and lists. Descriptions are trimmed and limited to 32,767 characters. The API stores the task title in its `name` field. Requests use JSON, and the backend validates submitted values. React renders task names as text.

For a production deployment, serve the frontend over HTTPS and route `/api` to the backend under the same origin. Vite's development proxy is only active during `npm run dev`.

## Browser tests

With both repositories cloned into sibling folders named frontend and backend:

```bash
npx playwright install chromium
npm run test:e2e
```

This builds the frontend, starts the backend on port 3101, and checks real task workflows on desktop and mobile viewports. If Chrome is already installed, use `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` instead. Test traces and screenshots are written to `test-results/` and excluded from Git.

## Pagination

The list loads 15 tasks at a time, newest first. Scrolling near the bottom automatically requests the next cursor; the Load more button provides a keyboard-accessible fallback. Status filtering runs on the backend and starts a fresh page. Rows show continuous numbers within the selected list. Page requests return short previews, while View details fetches the full task description. Failed page loads retain the visible tasks and can be retried. Adding, deleting, or updating a task refreshes the first page and current counts.

## Duplicate titles and search

The backend detects duplicate titles across every task, ignoring case and extra whitespace. The confirmation popup offers Create with same title or Change title. The description stays intact while renaming. Explicit confirmation adds `allowDuplicate: true` to creation; unconfirmed duplicates are rejected.

Search waits 300 ms after typing stops, then sends `q` with the selected status and pagination cursor. It searches full descriptions, including text beyond the list preview. Changing search resets the page and cancels stale requests.
