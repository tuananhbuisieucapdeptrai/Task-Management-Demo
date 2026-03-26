import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const stepRouter = Router()



stepRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM STEP');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })


stepRouter.get('/tasks/:taskId', async (req, res) => {
  try {
    const taskId = req.params.taskId
    const pool = await poolPromise
    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query('SELECT * FROM STEP WHERE task_id = @taskId ORDER BY step_no ASC')
    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


stepRouter.post('/tasks/:taskId', async (req, res) => {
  const { step_no, step_description, is_done } = req.body
  if (step_no === undefined || step_no === null || step_description === undefined) {
    return res.status(400).json({ error: 'step_no and step_description are required' })
  }

  try {
    const taskId = req.params.taskId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .input('step_no', sql.Int, step_no)
      .input('step_description', sql.NVarChar(500), step_description)
      .input('is_done', sql.Bit, is_done ?? false)
      .query(`
        INSERT INTO STEP (task_id, step_no, step_description, is_done)
        OUTPUT INSERTED.*
        VALUES (@taskId, @step_no, @step_description, @is_done)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    if (err.number === 2627) {
      return res.status(409).json({ error: 'Step already exists for this step_no' })
    }
    res.status(500).json({ error: err.message })
  }
})


stepRouter.patch('/tasks/:taskId/:stepNo', async (req, res) => {
  const { step_description, is_done } = req.body
  if (step_description === undefined && is_done === undefined) {
    return res.status(400).json({ error: 'Provide step_description and/or is_done' })
  }

  try {
    const taskId = req.params.taskId
    const stepNo = req.params.stepNo
    const pool = await poolPromise

    const existing = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .input('stepNo', sql.Int, stepNo)
      .query('SELECT step_description, is_done FROM STEP WHERE task_id = @taskId AND step_no = @stepNo')

    if (existing.recordset.length === 0) {
      return res.status(404).json({ error: 'Step not found' })
    }

    const nextDescription = step_description ?? existing.recordset[0].step_description
    const nextIsDone = is_done ?? existing.recordset[0].is_done

    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .input('stepNo', sql.Int, stepNo)
      .input('step_description', sql.NVarChar(500), nextDescription)
      .input('is_done', sql.Bit, nextIsDone)
      .query(`
        UPDATE STEP
        SET step_description = @step_description,
            is_done = @is_done
        WHERE task_id = @taskId AND step_no = @stepNo;

        SELECT * FROM STEP WHERE task_id = @taskId AND step_no = @stepNo;
      `)

    res.json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /steps/tasks/:taskId/:stepNo
stepRouter.delete('/tasks/:taskId/:stepNo', async (req, res) => {
  try {
    const taskId = req.params.taskId
    const stepNo = req.params.stepNo
    const pool = await poolPromise

    await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .input('stepNo', sql.Int, stepNo)
      .query('DELETE FROM STEP WHERE task_id = @taskId AND step_no = @stepNo')

    res.json({ deleted: true, task_id: Number.parseInt(taskId, 10), step_no: Number.parseInt(stepNo, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {stepRouter}
