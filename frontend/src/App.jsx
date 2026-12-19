import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle, Anchor, CheckCircle2, Circle, ClipboardList, LayoutList,
  LoaderCircle, Pencil, Plus, Trash2, X,
} from 'lucide-react'
import { taskRequest } from './api.js'

const views = [
  { id: 'all', label: 'All tasks', icon: LayoutList },
  { id: 'open', label: 'Open', icon: Circle },
  { id: 'completed', label: 'Completed', icon: CheckCircle2 },
]

function TaskDialog({ dialog, onClose, onSave, busy, error }) {
  const windowRef = useRef(null)
  const titleRef = useRef(null)
  const task = dialog.task
  const deleting = dialog.type === 'delete'
  const heading = deleting ? 'Delete task?' : task ? 'Edit task' : 'New task'

  useEffect(() => {
    windowRef.current.showModal()
    titleRef.current?.focus()
  }, [])

  function submit(event) {
    event.preventDefault()
    if (deleting) return onSave()
    const fields = new FormData(event.currentTarget)
    const title = fields.get('title').trim()
    if (!title) {
      titleRef.current.setCustomValidity('Enter a task title.')
      titleRef.current.reportValidity()
      return
    }
    onSave({ title, description: fields.get('description').trim() })
  }

  return (
    <dialog
      ref={windowRef}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <form onSubmit={submit} aria-busy={busy}>
        <div className="dialog-header">
          <h2 id="dialog-title">{heading}</h2>
          <button type="button" className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {deleting ? (
          <p className="delete-description">“{task.title}” will be permanently deleted.</p>
        ) : (
          <fieldset disabled={busy}>
            <label htmlFor="task-title">Title</label>
            <input
              id="task-title"
              ref={titleRef}
              name="title"
              placeholder="What needs to get done?"
              defaultValue={task?.title}
              maxLength={120}
              required
              onChange={(event) => event.target.setCustomValidity('')}
            />
            <label htmlFor="task-description">Description <span>Optional</span></label>
            <textarea id="task-description" name="description" rows={4} maxLength={1000} defaultValue={task?.description} />
          </fieldset>
        )}
        {error && <p className="message error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button>
          <button className={deleting ? 'danger-button' : 'primary-button'} disabled={busy}>
            {busy ? (deleting ? 'Deleting…' : 'Saving…') : deleting ? 'Delete task' : task ? 'Save changes' : 'Add task'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export default function App() {
  const [tasks, setTasks] = useState([])
  const [view, setView] = useState('all')
  const [load, setLoad] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [saving, setSaving] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [actionError, setActionError] = useState('')
  const [dialogError, setDialogError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    taskRequest('', { signal: controller.signal })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('The API returned an unexpected task list.')
        setTasks(data)
        setLoad({ status: 'ready' })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoad({ status: 'error', message: error.message })
      })
    return () => controller.abort()
  }, [attempt])

  const completed = tasks.filter((task) => task.completed).length
  const counts = { all: tasks.length, open: tasks.length - completed, completed }
  const visibleTasks = view === 'all' ? tasks : tasks.filter((task) => task.completed === (view === 'completed'))
  const ready = load.status === 'ready'

  function retry() {
    setLoad({ status: 'loading' })
    setAttempt((current) => current + 1)
  }

  function openDialog(type, task) {
    setDialogError('')
    setActionError('')
    setDialog({ type, task })
  }

  function replaceTask(saved) {
    setTasks((current) => current.map((task) => task.id === saved.id ? saved : task))
  }

  async function saveTask(fields) {
    setSaving(true)
    setDialogError('')
    try {
      if (dialog.type === 'delete') {
        await taskRequest(`/${dialog.task.id}`, { method: 'DELETE' })
        setTasks((current) => current.filter((task) => task.id !== dialog.task.id))
      } else if (dialog.task) {
        const saved = await taskRequest(`/${dialog.task.id}`, { method: 'PATCH', body: fields })
        replaceTask(saved)
      } else {
        const saved = await taskRequest('', { method: 'POST', body: fields })
        setTasks((current) => [saved, ...current])
        if (view === 'completed') setView('all')
      }
      setDialog(null)
    } catch (error) {
      setDialogError(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggleTask(task) {
    setUpdating(true)
    setActionError('')
    try {
      const saved = await taskRequest(`/${task.id}`, { method: 'PATCH', body: { completed: !task.completed } })
      replaceTask(saved)
    } catch (error) {
      setActionError(error.message)
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark"><Anchor size={21} /></span>TaskDock</div>
        <nav aria-label="Task views">
          {views.map(({ id, label, icon: Icon }) => (
            <button key={id} className="view-button" aria-pressed={view === id} onClick={() => setView(id)}>
              <Icon size={17} />
              {label}
              {ready && <span className="view-count" aria-hidden="true">{counts[id]}</span>}
            </button>
          ))}
        </nav>
      </aside>

      <main className="main">
        <div className="page-heading">
          <div>
            <h1>My tasks</h1>
            <p>Keep track of what needs to get done.</p>
          </div>
          <button className="primary-button" disabled={!ready || updating} onClick={() => openDialog('add')}>
            <Plus size={19} /> New task
          </button>
        </div>

        <div className="summary" aria-label="Task summary">
          {views.map(({ id, label, icon: Icon }) => (
            <div key={id} className="summary-card">
              <span className={`summary-icon ${id}`}><Icon size={20} /></span>
              <div><span>{id === 'all' ? 'Total tasks' : label}</span><strong>{ready ? counts[id] : '—'}</strong></div>
            </div>
          ))}
        </div>

        <section className="task-panel" aria-labelledby="list-heading" aria-busy={load.status === 'loading' || updating}>
          <div className="panel-heading">
            <h2 id="list-heading">{view === 'all' ? 'All tasks' : view === 'open' ? 'Open tasks' : 'Completed tasks'}</h2>
            {ready && <span>{visibleTasks.length} {visibleTasks.length === 1 ? 'task' : 'tasks'}</span>}
          </div>

          {actionError && <div className="message error panel-error" role="alert"><AlertCircle size={18} />{actionError}</div>}
          {load.status === 'loading' && <div className="empty-state" role="status"><LoaderCircle className="spinner" />Loading tasks…</div>}
          {load.status === 'error' && (
            <div className="empty-state">
              <div className="empty-icon"><AlertCircle size={25} /></div>
              <h3>Couldn’t load tasks</h3>
              <p role="alert">{load.message}</p>
              <button className="secondary-button" onClick={retry}>Try again</button>
            </div>
          )}
          {ready && visibleTasks.length === 0 && (
            <div className="empty-state">
              <div className="empty-icon"><ClipboardList size={26} /></div>
              <h3>{view === 'all' ? 'No tasks yet' : view === 'open' ? 'No open tasks' : 'No completed tasks'}</h3>
              <p>{view === 'all' ? 'Add a task to start organizing your work.' : view === 'open'
                ? 'New and reopened tasks appear here.' : 'Tasks appear here when you mark them complete.'}</p>
            </div>
          )}
          {visibleTasks.length > 0 && (
            <ul className="task-list">
              {visibleTasks.map((task) => (
                <li key={task.id} className="task-row">
                  <input
                    type="checkbox"
                    className="task-checkbox"
                    checked={task.completed}
                    disabled={updating}
                    onChange={() => toggleTask(task)}
                    aria-label={`Mark ${task.title} as ${task.completed ? 'open' : 'completed'}`}
                  />
                  <div className="task-copy">
                    <h3 className={task.completed ? 'done' : undefined}>{task.title}</h3>
                    {task.description && <p>{task.description}</p>}
                  </div>
                  <div className="task-actions">
                    <button className="icon-button" disabled={updating} onClick={() => openDialog('edit', task)} aria-label={`Edit ${task.title}`} title="Edit task">
                      <Pencil size={17} />
                    </button>
                    <button className="icon-button delete-icon" disabled={updating} onClick={() => openDialog('delete', task)} aria-label={`Delete ${task.title}`} title="Delete task">
                      <Trash2 size={18} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      {dialog && (
        <TaskDialog dialog={dialog} onClose={() => setDialog(null)} onSave={saveTask} busy={saving} error={dialogError} />
      )}
    </div>
  )
}
