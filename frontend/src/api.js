const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3000/api').replace(/\/+$/, '')

export async function taskRequest(path = '', { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch(`${apiUrl}/tasks${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Could not reach the TaskDock API. Check that the backend is running.')
  }

  if (response.status === 204) return
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw new Error(data?.error || 'The API returned an unexpected response. Check the API URL and try again.')
  }
  return data
}
