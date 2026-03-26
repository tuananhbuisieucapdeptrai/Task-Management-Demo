
import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const labelRouter = Router()

labelRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM LABEL');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })


// POST /labels - create label
// Body: { name, color? }
labelRouter.post('/', async (req, res) => {
  const { name, color } = req.body
  if (!name) {
    return res.status(400).json({ error: 'name is required' })
  }

  try {
    const pool = await poolPromise
    const result = await pool
      .request()
      .input('name', sql.NVarChar(100), name)
      .input('color', sql.NVarChar(20), color ?? null)
      .query(`
        INSERT INTO LABEL (name, color)
        OUTPUT INSERTED.*
        VALUES (@name, @color)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /labels/:labelId - remove label and its TASK_LABEL links
labelRouter.delete('/:labelId', async (req, res) => {
  try {
    const labelId = req.params.labelId
    const pool = await poolPromise

    await pool
      .request()
      .input('labelId', sql.Int, labelId)
      .query(`
        BEGIN TRANSACTION;
        DELETE FROM TASK_LABEL WHERE label_id = @labelId;
        DELETE FROM LABEL WHERE label_id = @labelId;
        COMMIT;
      `)

    res.json({ deleted: true, label_id: Number.parseInt(labelId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {labelRouter}