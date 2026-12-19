import cors from 'cors'
import express from 'express'

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 })
}

function validId(value) {
  const id = Number(value)
  if (!/^[1-9]\d*$/.test(value) || id > 2147483647) {
    throw badRequest('Task ID must be a positive integer within range.')
  }
  return id
}

function readTask(body, isUpdate = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send a JSON object with the task fields.')
  }

  const allowedFields = isUpdate ? ['title', 'description', 'completed'] : ['title', 'description']
  const fields = Object.keys(body)
  if (fields.some((field) => !allowedFields.includes(field)) || (isUpdate && fields.length === 0)) {
    throw badRequest(`Provide task fields from this list: ${allowedFields.join(', ')}.`)
  }

  const task = {}
  if (!isUpdate || Object.hasOwn(body, 'title')) {
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 120 || body.title.includes('\u0000')) {
      throw badRequest('Title must contain 1 to 120 characters and no null characters.')
    }
    task.title = body.title.trim()
  }
  if (Object.hasOwn(body, 'description')) {
    if (typeof body.description !== 'string' || body.description.length > 1000 || body.description.includes('\u0000')) {
      throw badRequest('Description must be text of up to 1,000 characters with no null characters.')
    }
    task.description = body.description.trim()
  } else if (!isUpdate) {
    task.description = ''
  }
  if (Object.hasOwn(body, 'completed')) {
    if (typeof body.completed !== 'boolean') {
      throw badRequest('Completed must be true or false.')
    }
    task.completed = body.completed
  }
  return task
}

export function createApp(taskStore, { frontendOrigin = 'http://localhost:5173' } = {}) {
  const app = express()
  app.use(cors({ origin: frontendOrigin }))
  app.use(express.json({ limit: '16kb' }))

  app.get('/api/health', async (_request, response) => {
    try {
      await taskStore.checkConnection()
      response.json({ status: 'ok' })
    } catch (error) {
      console.error('Health check failed:', error.message)
      response.status(503).json({ status: 'unavailable', error: 'Task database is unavailable.' })
    }
  })

  app.get('/api/tasks', async (_request, response) => {
    response.json(await taskStore.list())
  })

  app.post('/api/tasks', async (request, response) => {
    const task = await taskStore.create(readTask(request.body))
    response.status(201).json(task)
  })

  app.patch('/api/tasks/:id', async (request, response) => {
    const id = validId(request.params.id)
    const task = await taskStore.update(id, readTask(request.body, true))
    if (!task) return response.status(404).json({ error: 'Task not found.' })
    response.json(task)
  })

  app.delete('/api/tasks/:id', async (request, response) => {
    const removed = await taskStore.remove(validId(request.params.id))
    if (!removed) return response.status(404).json({ error: 'Task not found.' })
    response.sendStatus(204)
  })

  app.use((_request, response) => {
    response.status(404).json({ error: 'Endpoint not found.' })
  })

  app.use((error, _request, response, _next) => {
    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ error: 'Request body contains invalid JSON.' })
    }
    if (error.type === 'entity.too.large') {
      return response.status(413).json({ error: 'Request body is too large.' })
    }
    if (error.status && error.status >= 400 && error.status < 500) {
      return response.status(error.status).json({ error: error.message })
    }
    console.error('Task API error:', error.message)
    response.status(500).json({ error: 'The server could not complete the request. Please try again.' })
  })

  return app
}
