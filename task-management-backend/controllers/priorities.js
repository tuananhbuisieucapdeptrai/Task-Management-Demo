
import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const priorityRouter = Router()

priorityRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM PRIORITY');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })


priorityRouter.get('/:id', async (req, res) => {
    try {
      const id = req.params.id; 
      const pool = await poolPromise;
      const result = await pool.request()
        .input('id', sql.Int, id) 
        .query('SELECT * FROM PRIORITY WHERE priority_id = @id'); 
      
      if (result.recordset.length === 0) {
        return res.status(404).json({ error: 'Priority not found' });
      }
      res.json(result.recordset[0]); 
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }); 


priorityRouter.post('/', async (req, res) => {
  const { priority_name, sort_order } = req.body
  if (!priority_name) {
    return res.status(400).json({ error: 'priority_name is required' })
  }

  try {
    const pool = await poolPromise
    const result = await pool
      .request()
      .input('priority_name', sql.NVarChar(50), priority_name)
      .input('sort_order', sql.Int, sort_order ?? null)
      .query(`
        INSERT INTO PRIORITY (priority_name, sort_order)
        OUTPUT INSERTED.*
        VALUES (@priority_name, @sort_order)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


priorityRouter.delete('/:id', async (req, res) => {
  try {
    const id = req.params.id
    const pool = await poolPromise

    const usage = await pool
      .request()
      .input('id', sql.Int, id)
      .query('SELECT COUNT(1) AS cnt FROM TASK WHERE priority_id = @id')

    if (usage.recordset[0].cnt > 0) {
      return res.status(409).json({ error: 'Cannot delete priority: it is used by tasks' })
    }

    await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM PRIORITY WHERE priority_id = @id')

    res.json({ deleted: true, priority_id: Number.parseInt(id, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {priorityRouter}