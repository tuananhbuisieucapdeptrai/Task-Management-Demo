
import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const stateRouter = Router()

stateRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM STATE');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
})

stateRouter.get('/:id', async (req, res) => {
    try {
      const id = req.params.id; 
      const pool = await poolPromise;
      const result = await pool.request()
        .input('id', sql.Int, id) 
        .query('SELECT * FROM STATE WHERE state_id = @id'); 
      
      if (result.recordset.length === 0) {
        return res.status(404).json({ error: 'State not found' });
      }
      res.json(result.recordset[0]); 
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });



// POST /states - create a state
// Body: { state_name }
stateRouter.post('/', async (req, res) => {
  const { state_name } = req.body
  if (!state_name) {
    return res.status(400).json({ error: 'state_name is required' })
  }

  try {
    const pool = await poolPromise
    const result = await pool
      .request()
      .input('state_name', sql.NVarChar(50), state_name)
      .query(`
        INSERT INTO STATE (state_name)
        OUTPUT INSERTED.*
        VALUES (@state_name)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /states/:id - delete state if not used by tasks
stateRouter.delete('/:id', async (req, res) => {
  try {
    const id = req.params.id
    const pool = await poolPromise

    const usage = await pool
      .request()
      .input('id', sql.Int, id)
      .query('SELECT COUNT(1) AS cnt FROM TASK WHERE state_id = @id')

    if (usage.recordset[0].cnt > 0) {
      return res.status(409).json({ error: 'Cannot delete state: it is used by tasks' })
    }

    await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM STATE WHERE state_id = @id')

    res.json({ deleted: true, state_id: Number.parseInt(id, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {stateRouter}