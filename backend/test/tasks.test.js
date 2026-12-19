import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, beforeEach, test } from 'node:test'
import { createApp } from '../src/app.js'

let tasks
let nextId
let databaseReady
let server
let apiUrl

// Exercise the real HTTP routes with predictable storage and no database setup.
const store = {
  async checkConnection() {
    if (!databaseReady) throw new Error('Test database unavailable')
  },
  async list() {
    return [...tasks].reverse()
  },
  async create(fields) {
    const task = { id: nextId++, ...fields, completed: false }
    tasks.push(task)
    return task
  },
  async update(id, fields) {
    const task = tasks.find((item) => item.id === id)
    if (task) Object.assign(task, fields)
    return task
  },
  async remove(id) {
    const index = tasks.findIndex((item) => item.id === id)
    if (index === -1) return false
    tasks.splice(index, 1)
    return true
  },
}

before(async () => {
  server = createApp(store).listen(0, '127.0.0.1')
  await once(server, 'listening')
  apiUrl = `http://127.0.0.1:${server.address().port}/api`
})

beforeEach(() => {
  tasks = []
  nextId = 1
  databaseReady = true
})

after(() => {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })
})

function request(path, method = 'GET', fields) {
  return fetch(`${apiUrl}${path}`, {
    method,
    headers: fields ? { 'Content-Type': 'application/json' } : undefined,
    body: fields ? JSON.stringify(fields) : undefined,
  })
}

test('health reports availability of task storage', async () => {
  const healthy = await request('/health')
  assert.equal(healthy.status, 200)
  assert.deepEqual(await healthy.json(), { status: 'ok' })

  databaseReady = false
  const unavailable = await request('/health')
  assert.equal(unavailable.status, 503)
  assert.equal((await unavailable.json()).status, 'unavailable')
})

test('creates, lists, edits, completes, reopens, and deletes a task', async () => {
  const empty = await request('/tasks')
  assert.equal(empty.status, 200)
  assert.deepEqual(await empty.json(), [])

  const created = await request('/tasks', 'POST', { title: '  Practice CI  ' })
  assert.equal(created.status, 201)
  const task = await created.json()
  assert.deepEqual(task, { id: 1, title: 'Practice CI', description: '', completed: false })
  assert.deepEqual(await (await request('/tasks')).json(), [task])

  const edited = await request('/tasks/1', 'PATCH', { title: 'Build a pipeline', description: 'Start with a test job.' })
  assert.equal(edited.status, 200)
  const editedTask = await edited.json()
  assert.deepEqual(editedTask, { ...task, title: 'Build a pipeline', description: 'Start with a test job.' })

  const completed = await request('/tasks/1', 'PATCH', { completed: true })
  assert.equal(completed.status, 200)
  assert.deepEqual(await completed.json(), { ...editedTask, completed: true })
  const reopened = await request('/tasks/1', 'PATCH', { completed: false })
  assert.equal(reopened.status, 200)
  assert.deepEqual(await reopened.json(), editedTask)

  const deleted = await request('/tasks/1', 'DELETE')
  assert.equal(deleted.status, 204)
  assert.equal(await deleted.text(), '')
  assert.deepEqual(await (await request('/tasks')).json(), [])
})

test('rejects invalid fields and malformed JSON', async () => {
  const invalidTitle = await request('/tasks', 'POST', { title: '   ' })
  assert.equal(invalidTitle.status, 400)
  assert.match((await invalidTitle.json()).error, /Title/)

  const invalidCompleted = await request('/tasks/1', 'PATCH', { completed: 'true' })
  assert.equal(invalidCompleted.status, 400)
  assert.match((await invalidCompleted.json()).error, /Completed/)

  const invalidId = await request('/tasks/2147483648', 'DELETE')
  assert.equal(invalidId.status, 400)
  assert.match((await invalidId.json()).error, /Task ID/)

  const malformed = await fetch(`${apiUrl}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"title":',
  })
  assert.equal(malformed.status, 400)
  assert.match((await malformed.json()).error, /invalid JSON/)
  assert.deepEqual(await (await request('/tasks')).json(), [])
})

test('returns 404 when updating or deleting a missing task', async () => {
  const update = await request('/tasks/99', 'PATCH', { completed: true })
  assert.equal(update.status, 404)
  assert.deepEqual(await update.json(), { error: 'Task not found.' })

  const remove = await request('/tasks/99', 'DELETE')
  assert.equal(remove.status, 404)
})
