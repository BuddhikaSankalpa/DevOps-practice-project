export function createTaskStore(pool) {
  return {
    async checkConnection() {
      await pool.query('SELECT 1 FROM tasks LIMIT 1')
    },

    async list() {
      const { rows } = await pool.query('SELECT * FROM tasks ORDER BY id DESC')
      return rows
    },

    async create({ title, description }) {
      const { rows } = await pool.query(
        'INSERT INTO tasks (title, description) VALUES ($1, $2) RETURNING *',
        [title, description],
      )
      return rows[0]
    },

    async update(id, { title, description, completed }) {
      // Keep existing values for omitted fields in the same SQL statement.
      const { rows } = await pool.query(
        `UPDATE tasks
         SET title = COALESCE($1, title),
             description = COALESCE($2, description),
             completed = COALESCE($3, completed)
         WHERE id = $4
         RETURNING *`,
        [title ?? null, description ?? null, completed ?? null, id],
      )
      return rows[0]
    },

    async remove(id) {
      const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [id])
      return rowCount > 0
    },
  }
}
