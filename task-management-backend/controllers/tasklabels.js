import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const tasklabelRouter = Router()


tasklabelRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM TASK_LABEL');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })


tasklabelRouter.get('/tasks/:taskId', async (req, res) => {
  try {
    const taskId = req.params.taskId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query(`
        SELECT
          tl.task_id,
          tl.label_id,
          l.name,
          l.color,
          tl.created_at
        FROM TASK_LABEL tl
        INNER JOIN LABEL l ON tl.label_id = l.label_id
        WHERE tl.task_id = @taskId
        ORDER BY tl.created_at DESC
      `)

    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


tasklabelRouter.post('/tasks/:taskId', async (req, res) => {
  const { label_id } = req.body
  if (!label_id) {
    return res.status(400).json({ error: 'label_id is required' })
  }

  try {
    const taskId = req.params.taskId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .input('label_id', sql.Int, label_id)
      .query(`
        INSERT INTO TASK_LABEL (task_id, label_id)
        OUTPUT INSERTED.*
        VALUES (@taskId, @label_id)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    if (err.number === 2627) {
      return res.status(409).json({ error: 'This label is already added to the task' })
    }
    res.status(500).json({ error: err.message })
  }
})


tasklabelRouter.delete('/tasks/:taskId/labels/:labelId', async (req, res) => {
  try {
    const { taskId, labelId } = req.params
    const pool = await poolPromise

    await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .input('labelId', sql.Int, labelId)
      .query('DELETE FROM TASK_LABEL WHERE task_id = @taskId AND label_id = @labelId')

    res.json({ deleted: true, task_id: Number.parseInt(taskId, 10), label_id: Number.parseInt(labelId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {tasklabelRouter}