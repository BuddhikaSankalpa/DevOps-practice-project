import assert from 'node:assert/strict'
import test from 'node:test'
import pg from 'pg'
import { createTaskStore } from '../src/task-store.js'

test('saves a task and reads it back from PostgreSQL', async (t) => {
  const port = Number(process.env.TEST_PGPORT)
  const password = process.env.TEST_PGPASSWORD
  assert.ok(
    Number.isInteger(port) && port > 0 && port <= 65535 && port !== 5432,
    'Set TEST_PGPORT to the disposable PostgreSQL container’s published port (other than 5432).',
  )
  assert.ok(password, 'Set TEST_PGPASSWORD to the disposable PostgreSQL container’s password.')

  const client = new pg.Client({
    host: '127.0.0.1',
    port,
    database: 'taskdock_test',
    user: 'taskdock_test',
    password,
    connectionTimeoutMillis: 3000,
  })
  t.after(() => client.end())
  await client.connect()

  // A single connection keeps both store calls in the same transaction.
  await client.query('BEGIN')
  try {
    const store = createTaskStore(client)
    const title = 'Verify PostgreSQL storage'
    const description = 'A task created by the integration test.'
    const created = await store.create({ title, description })
    assert.ok(Number.isInteger(created.id))

    const tasks = await store.list()
    const saved = tasks.find((task) => task.id === created.id)
    assert.ok(saved, 'The saved task should appear in the database query.')
    assert.equal(saved.title, title)
    assert.equal(saved.description, description)
    assert.equal(saved.completed, false)
  } finally {
    await client.query('ROLLBACK')
  }
})
