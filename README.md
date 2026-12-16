# Task Manager Frontend

A React interface for creating and tracking tasks. It connects to the [Task Manager Backend](https://github.com/Nainil1412/Task-Manager-Backend), built with Node.js and Express.

## Features

- Add a task with a title, an optional description, and Pending or Completed status.
- View compact task previews, open full descriptions in a scrollable details dialog, change status using the inline dropdown or checkbox, and delete tasks.
- Filter tasks by All, Pending, or Completed.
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
  App.jsx           Task interface and API integration
  main.jsx          React entry point
  styles.css        Responsive styles
  App.test.jsx      Interface integration tests
  test-setup.js     Test environment setup
index.html          HTML entry point
vite.config.js      Development proxy and test configuration
```

## API integration

| Method | Frontend request | Purpose |
| --- | --- | --- |
| GET | `/api/tasks` | Load all tasks |
| POST | `/api/tasks` | Create a task |
| PUT | `/api/tasks/:id` | Change a task's status |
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
