# TaskDock

TaskDock is a local task manager for practicing full-stack development and DevOps. Use it to add, edit, complete, reopen, and delete tasks. PostgreSQL keeps tasks across browser reloads and backend restarts.

## Project layout

| Path | Purpose |
| --- | --- |
| `compose.yaml` | Runs the frontend, API, and PostgreSQL together in Docker |
| `frontend/src/` | React interface, styles, and API requests |
| `frontend/vite.config.js` | Vite configuration |
| `backend/src/server.js` | Reads environment variables, connects to PostgreSQL, and starts the API |
| `backend/src/app.js` | Express routes, validation, and error responses |
| `backend/src/task-store.js` | PostgreSQL queries |
| `backend/db/schema.sql` | Creates the tasks table |
| `backend/test/tasks.test.js` | HTTP tests using an in-memory task store |
| `backend/integration/tasks.postgres.js` | Task store integration test using PostgreSQL |
| `.env.example`, `frontend/.env.example`, `backend/.env.example` | Environment templates for Compose and direct local runs |
| `.gitignore`, `frontend/.gitignore`, `backend/.gitignore` | Rules for ignoring local configuration and generated files |

Each app has its own `package.json` and `package-lock.json`, so dependencies can be installed independently.

## Run with Docker Compose on Windows

With Docker Desktop running, open PowerShell at the project root. Compose builds the `frontend` and `backend` services from their existing Dockerfiles. The Windows browser loads the frontend at [http://localhost:5173](http://localhost:5173) and sends API requests to `http://localhost:3001/api`. The API allows requests from the frontend's exact origin, `http://localhost:5173`. Within the Compose network, the backend connects to PostgreSQL at `db:5432`.

The `db` service uses its own PostgreSQL 18 container and the project-scoped `postgres_data` volume. PostgreSQL runs [the existing schema](backend/db/schema.sql) the first time it initializes an empty volume. The backend starts after the database can accept connections and query the tasks table. Both web ports are published on Windows loopback, and PostgreSQL is reachable by the backend over the Compose network.

### Configure and start

Create the root `.env` once, then edit it locally. Replace the placeholder `POSTGRES_PASSWORD` with your own password before the first start. The root `.gitignore` excludes `.env`, and Compose passes database credentials only to the running database and API containers. Use `docker compose config --quiet` to validate settings without printing resolved values.

```powershell
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
notepad.exe .env
```

After saving and closing Notepad, run these commands from the project root.

```powershell
docker compose config --quiet
docker compose build
docker compose up --wait
docker compose ps
Invoke-RestMethod http://localhost:3001/api/health
```

The health response should show `status: ok`. Open [TaskDock](http://localhost:5173) to use the UI. If a host port is occupied, change `TASKDOCK_FRONTEND_PORT` or `TASKDOCK_API_PORT` in the root `.env` and run `docker compose up --build --wait`. Use the new ports in the browser and health check. Changing the API port rebuilds the public URL into the frontend.

Keep the same database settings when reusing a volume. Editing the root `.env` after initialization does not change credentials or database names already stored in PostgreSQL.

### Check persistence and stop

Create a task in the browser and give it a recognizable title. Restart the PostgreSQL container, wait for the stack, and list the tasks again.

```powershell
docker compose restart db
docker compose up --wait
Invoke-RestMethod http://localhost:3001/api/tasks
```

The saved task should be listed. Run `docker compose stop` when you are done. The named volume retains its data for the next `docker compose up --wait`.

## Run directly on Windows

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

The frontend output is written to `frontend/dist/`. The API tests exercise real HTTP routes with an in-memory store, so they run without PostgreSQL.

### PostgreSQL integration test

GitHub Actions starts a fresh PostgreSQL service for the backend job, waits for it to be ready, and applies `backend/db/schema.sql` before running `npm run test:integration`. The test calls the real task store to insert a task and read it back, then rolls back the transaction.

For a local run, start a separate disposable PostgreSQL container with `POSTGRES_DB=taskdock_test` and `POSTGRES_USER=taskdock_test`. Publish its port on Windows loopback with `-p 127.0.0.1::5432` and initialize that database with `backend/db/schema.sql`. After installing backend dependencies, set these variables in PowerShell and run the test from the project root.

```powershell
$env:TEST_PGPORT = '<published container port from docker port>'
$env:TEST_PGPASSWORD = '<password set on the disposable container>'
npm.cmd --prefix backend run test:integration
```

The integration test uses only the test database and role on `127.0.0.1` and requires an explicit port other than `5432`. Keep your app's database credentials in `backend/.env` for normal development. To check persistence in the app itself, create a task in the browser, stop and restart the backend, and reload the page.

## API

| Method and path | Purpose | Success |
| --- | --- | --- |
| `GET /api/health` | Check whether the tasks table is reachable | `200` (`503` when unavailable) |
| `GET /api/tasks` | List tasks, newest first | `200` |
| `POST /api/tasks` | Create a task with a title and optional description | `201` |
| `PATCH /api/tasks/:id` | Update any of `title`, `description`, or `completed` | `200` |
| `DELETE /api/tasks/:id` | Delete a task | `204` |

Use JSON for POST and PATCH requests. A title can contain up to 120 characters and a description up to 1,000. The `completed` field is a boolean. Invalid task data returns `400`, and updates or deletes for missing tasks return `404`.
