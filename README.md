# WORK TRACKER - TANCAM

A date-based work logging system for the TANCAM construction/infrastructure project.

## Features

- Interactive monthly calendar with marked dates that contain logs.
- Add, edit, and delete work logs for any selected date.
- Log fields: title, description, status (`In Progress`, `Completed`, `Pending`, `Delayed`).
- Dashboard stats for total logs and status distribution.
- Recent activity feed showing latest updates.
- Light-theme UI with frosted glass cards, glow accents, reveal animations, and pointer-based parallax.
- Persistent SQLite database (data survives refresh/restart).

## Tech Stack

- Frontend: React + Vite
- Backend: Express + SQLite (`sqlite3`)
- Database file: `server/data/worktracker.db`

## Run Locally

Open two terminals from the workspace root.

### Terminal 1 - API server

```powershell
npm --prefix .\server run dev
```

Runs the API on `http://localhost:4000`.

### Terminal 2 - Web app

```powershell
npm --prefix .\client run dev
```

Runs the frontend on `http://localhost:5173`.

The frontend is configured to proxy `/api/*` requests to `http://localhost:4000`.

## Build

```powershell
npm --prefix .\client run build
npm --prefix .\server start
```

If `client/dist` exists, the backend also serves the production frontend.
