import pg from 'pg'
import { createApp } from './app.js'
import { createTaskStore } from './task-store.js'

const required = ['PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD']
const missing = required.filter((name) => !process.env[name])
if (missing.length > 0) {
  console.error(`Configure backend/.env. Missing: ${missing.join(', ')}`)
  process.exit(1)
}

const port = Number(process.env.PORT ?? 3000)
const pool = new pg.Pool({ connectionTimeoutMillis: 3000 })
pool.on('error', (error) => console.error('Idle database connection error:', error.message))

const app = createApp(createTaskStore(pool), { frontendOrigin: process.env.FRONTEND_ORIGIN })
app.listen(port, '127.0.0.1', () => {
  console.log(`TaskDock API listening on http://localhost:${port}/api`)
})
