# TaskDock

TaskDock is a local task manager for practicing full-stack development and DevOps. Use it to add, edit, complete, reopen, and delete tasks. PostgreSQL keeps tasks across browser reloads and backend restarts.

## Project layout

| Path | Purpose |
| --- | --- |
| `frontend/src/` | React interface, styles, and API requests |
| `frontend/vite.config.js` | Vite configuration |
| `backend/src/server.js` | Reads environment variables, connects to PostgreSQL, and starts the API |
| `backend/src/app.js` | Express routes, validation, and error responses |
| `backend/src/task-store.js` | PostgreSQL queries |
| `backend/db/schema.sql` | Creates the tasks table |
| `backend/test/tasks.test.js` | HTTP tests using an in-memory task store |
| `frontend/.env.example`, `backend/.env.example` | Environment variable templates |
| `.gitignore`, `frontend/.gitignore`, `backend/.gitignore` | Rules for ignoring local configuration and generated files |

Each app has its own `package.json` and `package-lock.json`, so dependencies can be installed independently.

## Set up on Windows

### 1. Install the prerequisites

Install a supported [Node.js LTS release](https://nodejs.org/en/download) at version 22.12 or later. Open a PowerShell terminal and confirm Node.js and npm are available.

```powershell
node --version
npm.cmd --version
```

Use an existing local PostgreSQL installation or install the server and command-line tools using the [PostgreSQL Windows installer](https://www.postgresql.org/download/windows/). During installation, note the password for the `postgres` administrator and the port, which defaults to `5432`.

### 2. Create the database

From the project root, set the path to `psql.exe`. Adjust the version number or directory to match your installation. If your PostgreSQL instance uses a different port, substitute it for `5432` in both commands.

```powershell
$taskDockPsql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
& $taskDockPsql -h 127.0.0.1 -p 5432 -U postgres -d postgres -W
```

Enter the administrator password at the prompt. At the `postgres=#` prompt, run each line in order. The password command prompts you twice for a new password for the app's database role.

```sql
CREATE ROLE taskdock_app LOGIN;
\password taskdock_app
CREATE DATABASE taskdock OWNER taskdock_app;
\q
```

Back in PowerShell, apply the schema using the app role and its password.

```powershell
& $taskDockPsql -h 127.0.0.1 -p 5432 -U taskdock_app -d taskdock -W -v ON_ERROR_STOP=1 -f .\backend\db\schema.sql
```

You should see `CREATE TABLE`. For an existing TaskDock database, apply the schema directly. It can be run again without clearing saved tasks.

### 3. Install npm dependencies and copy the environment templates

Run these commands from the project root.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
Copy-Item .\backend\.env.example .\backend\.env
Copy-Item .\frontend\.env.example .\frontend\.env
```

The copy commands are for first-time setup. Keep your existing `.env` files on later runs.

Open `backend/.env` and replace `PGPASSWORD` with the password you set for `taskdock_app`. Also update `PGPORT` if your PostgreSQL port differs. If your password includes a `#`, enclose the value in quotes so Node reads the whole password.

The frontend uses `VITE_API_URL` from `frontend/.env`. Its default is `http://localhost:3000/api`. If you change the API port, update both `PORT` in the backend and `VITE_API_URL` in the frontend. Keep `FRONTEND_ORIGIN` equal to the address you open in the browser. Vite includes its `VITE_` values in the client bundle, so keep database credentials in the backend environment file.

### 4. Start both apps

From the project root, start the API in one PowerShell terminal.

```powershell
npm.cmd --prefix backend run dev
```

Start Vite in a second PowerShell terminal.

```powershell
npm.cmd --prefix frontend run dev
```

Open [TaskDock](http://localhost:5173). To check the API and database from PowerShell, run the command below. A ready response contains `status: ok`.

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

If health returns HTTP 503, check that PostgreSQL is running, the backend credentials match your app role, and the schema was applied to the configured database. Restart the corresponding dev server after changing an environment file. Press Ctrl+C in each terminal to stop the apps.

## Build and test

Run these commands from the project root after installing dependencies.

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix backend test
```

The frontend output is written to `frontend/dist/`. The API tests exercise real HTTP routes with an in-memory store, so they run without PostgreSQL. To check persistence locally, create a task in the browser, stop and restart the backend, and reload the page. The task should still be listed.

## API

| Method and path | Purpose | Success |
| --- | --- | --- |
| `GET /api/health` | Check whether the tasks table is reachable | `200` (`503` when unavailable) |
| `GET /api/tasks` | List tasks, newest first | `200` |
| `POST /api/tasks` | Create a task with a title and optional description | `201` |
| `PATCH /api/tasks/:id` | Update any of `title`, `description`, or `completed` | `200` |
| `DELETE /api/tasks/:id` | Delete a task | `204` |

Use JSON for POST and PATCH requests. A title can contain up to 120 characters and a description up to 1,000. The `completed` field is a boolean. Invalid task data returns `400`, and updates or deletes for missing tasks return `404`.
