import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const notificationRouter = Router()



notificationRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM NOTIFICATION');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })
 

notificationRouter.get('/users/:userId', async (req, res) => {
  try {
    const userId = req.params.userId
    const isReadRaw = req.query.is_read

    const pool = await poolPromise

    if (isReadRaw === undefined) {
      const result = await pool
        .request()
        .input('userId', sql.Int, userId)
        .query('SELECT * FROM NOTIFICATION WHERE user_id = @userId ORDER BY created_at DESC')
      return res.json(result.recordset)
    }

    const isRead = isReadRaw === '1' || isReadRaw === 1 || isReadRaw === true

    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('isRead', sql.Bit, isRead ? 1 : 0)
      .query(`
        SELECT * FROM NOTIFICATION
        WHERE user_id = @userId AND is_read = @isRead
        ORDER BY created_at DESC
      `)

    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

notificationRouter.patch('/:notificationId/read', async (req, res) => {
  try {
    const notificationId = req.params.notificationId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('notificationId', sql.Int, notificationId)
      .query(`
        UPDATE NOTIFICATION
        SET is_read = 1
        WHERE notification_id = @notificationId;

        SELECT * FROM NOTIFICATION WHERE notification_id = @notificationId;
      `)

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Notification not found' })
    }

    res.json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /notifications/:notificationId
notificationRouter.delete('/:notificationId', async (req, res) => {
  try {
    const notificationId = req.params.notificationId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('notificationId', sql.Int, notificationId)
      .query('SELECT 1 FROM NOTIFICATION WHERE notification_id = @notificationId')

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Notification not found' })
    }

    await pool
      .request()
      .input('notificationId', sql.Int, notificationId)
      .query('DELETE FROM NOTIFICATION WHERE notification_id = @notificationId')

    res.json({ deleted: true, notification_id: Number.parseInt(notificationId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {notificationRouter}