import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const taskRouter = Router()
taskRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM TASK');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
    
  })


taskRouter.get('/:id', async (req, res) => {
  try {
    const taskId = req.params.id
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query(`
        SELECT
          t.*,
          st.state_name,
          pr.priority_name,
          sp.sprint_name,
          sp.start_date AS sprint_start_date,
          sp.end_date AS sprint_end_date,
          sp.goal AS sprint_goal,
          p.project_id,
          p.project_name
        FROM TASK t
        LEFT JOIN STATE st ON t.state_id = st.state_id
        LEFT JOIN PRIORITY pr ON t.priority_id = pr.priority_id
        INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
        INNER JOIN PROJECT p ON sp.project_id = p.project_id
        WHERE t.task_id = @taskId
      `)

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Task not found' })
    }

    res.json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


taskRouter.patch('/:id', async (req, res) => {
  const taskId = Number.parseInt(req.params.id, 10)
  if (Number.isNaN(taskId)) {
    return res.status(400).json({ error: 'Invalid task id' })
  }

  const { state_id, sprint_id, priority_id, task_name, description, due_date } = req.body
  const has =
    state_id !== undefined ||
    sprint_id !== undefined ||
    priority_id !== undefined ||
    task_name !== undefined ||
    description !== undefined ||
    due_date !== undefined

  if (!has) {
    return res.status(400).json({ error: 'No fields to update' })
  }

  try {
    const pool = await poolPromise

    const current = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query(`
        SELECT t.task_id, sp.project_id
        FROM TASK t
        INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
        WHERE t.task_id = @taskId
      `)

    if (current.recordset.length === 0) {
      return res.status(404).json({ error: 'Task not found' })
    }

    const projectId = current.recordset[0].project_id

    if (sprint_id !== undefined) {
      const sp = await pool
        .request()
        .input('sprintId', sql.Int, sprint_id)
        .query('SELECT project_id FROM SPRINT WHERE sprint_id = @sprintId')

      if (sp.recordset.length === 0) {
        return res.status(404).json({ error: 'Sprint not found' })
      }
      if (sp.recordset[0].project_id !== projectId) {
        return res.status(400).json({ error: 'Sprint not in the same project as task' })
      }
    }

    const req2 = pool.request().input('taskId', sql.Int, taskId)

    const sets = []
    if (state_id !== undefined) {
      if (state_id === null) {
        sets.push('state_id = NULL')
      } else {
        req2.input('state_id', sql.Int, state_id)
        sets.push('state_id = @state_id')
      }
    }
    if (sprint_id !== undefined) {
      req2.input('sprint_id', sql.Int, sprint_id)
      sets.push('sprint_id = @sprint_id')
    }
    if (priority_id !== undefined) {
      if (priority_id === null) {
        sets.push('priority_id = NULL')
      } else {
        req2.input('priority_id', sql.Int, priority_id)
        sets.push('priority_id = @priority_id')
      }
    }
    if (task_name !== undefined) {
      req2.input('task_name', sql.NVarChar(200), task_name)
      sets.push('task_name = @task_name')
    }
    if (description !== undefined) {
      req2.input('description', sql.NVarChar(sql.MAX), description ?? null)
      sets.push('description = @description')
    }
    if (due_date !== undefined) {
      req2.input('due_date', sql.Date, due_date ?? null)
      sets.push('due_date = @due_date')
    }

    const result = await req2.query(`
      UPDATE TASK
      SET ${sets.join(', ')}
      OUTPUT INSERTED.*
      WHERE task_id = @taskId
    `)

    res.json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /tasks - create a task
// Body: { sprint_id, state_id?, priority_id?, task_name, description?, due_date? }
taskRouter.post('/', async (req, res) => {
  const { sprint_id, state_id, priority_id, task_name, description, due_date } = req.body
  if (!sprint_id || !task_name) {
    return res.status(400).json({ error: 'sprint_id and task_name are required' })
  }

  try {
    const pool = await poolPromise
    const result = await pool
      .request()
      .input('sprint_id', sql.Int, sprint_id)
      .input('state_id', sql.Int, state_id ?? null)
      .input('priority_id', sql.Int, priority_id ?? null)
      .input('task_name', sql.NVarChar(200), task_name)
      .input('description', sql.NVarChar(sql.MAX), description ?? null)
      .input('due_date', sql.Date, due_date ?? null)
      .query(`
        INSERT INTO TASK (state_id, priority_id, sprint_id, task_name, description, due_date)
        OUTPUT INSERTED.*
        VALUES (@state_id, @priority_id, @sprint_id, @task_name, @description, @due_date)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


taskRouter.delete('/:id', async (req, res) => {
  try {
    const taskId = req.params.id
    const pool = await poolPromise

    await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query(`
        BEGIN TRANSACTION;

        -- Remove notifications first (they reference TASK/COMMENT).
        DELETE FROM NOTIFICATION
        WHERE task_id = @taskId;

        DELETE FROM NOTIFICATION
        WHERE comment_id IN (SELECT comment_id FROM COMMENT WHERE task_id = @taskId);

        DELETE FROM COMMENT WHERE task_id = @taskId;
        DELETE FROM STEP WHERE task_id = @taskId;
        DELETE FROM ASSIGNMENT WHERE task_id = @taskId;
        DELETE FROM TASK_LABEL WHERE task_id = @taskId;
        DELETE FROM ATTACHMENT WHERE task_id = @taskId;

        DELETE FROM TASK WHERE task_id = @taskId;

        COMMIT;
      `)

    res.json({ deleted: true, task_id: Number.parseInt(taskId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})
export {taskRouter}