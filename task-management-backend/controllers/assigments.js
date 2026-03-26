
import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const assignmentRouter = Router()


assignmentRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM ASSIGNMENT');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })


assignmentRouter.get('/tasks/:taskId', async (req, res) => {
  try {
    const taskId = req.params.taskId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query(`
        SELECT
          a.user_id,
          u.username,
          u.email,
          a.role_in_task,
          a.status,
          a.assigned_at
        FROM ASSIGNMENT a
        INNER JOIN [USER] u ON a.user_id = u.user_id
        WHERE a.task_id = @taskId
        ORDER BY a.assigned_at DESC
      `)

    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


assignmentRouter.post('/tasks/:taskId', async (req, res) => {
  const { user_id, role_in_task, status } = req.body
  if (!user_id || !role_in_task) {
    return res.status(400).json({ error: 'user_id and role_in_task are required' })
  }

  try {
    const taskId = req.params.taskId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('user_id', sql.Int, user_id)
      .input('taskId', sql.Int, taskId)
      .input('role_in_task', sql.NVarChar(100), role_in_task)
      .input('status', sql.NVarChar(20), status ?? 'ACTIVE')
      .query(`
        INSERT INTO ASSIGNMENT (user_id, task_id, role_in_task, status)
        OUTPUT INSERTED.*
        VALUES (@user_id, @taskId, @role_in_task, @status)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    if (err.number === 2627) {
      return res.status(409).json({ error: 'This user is already assigned to the task' })
    }
    res.status(500).json({ error: err.message })
  }
})


assignmentRouter.delete('/tasks/:taskId/users/:userId', async (req, res) => {
  try {
    const { taskId, userId } = req.params
    const pool = await poolPromise

    await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .input('userId', sql.Int, userId)
      .query('DELETE FROM ASSIGNMENT WHERE task_id = @taskId AND user_id = @userId')

    res.json({ deleted: true, task_id: Number.parseInt(taskId, 10), user_id: Number.parseInt(userId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})
  

export {assignmentRouter}
  
  