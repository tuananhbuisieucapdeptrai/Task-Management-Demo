import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const commentRouter = Router()

commentRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM COMMENT');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
})


commentRouter.get('/tasks/:taskId', async (req, res) => {
  try {
    const taskId = req.params.taskId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query(`
        SELECT
          c.comment_id,
          c.task_id,
          c.user_id,
          u.username,
          c.parent_comment_id,
          c.body,
          c.created_at
        FROM COMMENT c
        INNER JOIN [USER] u ON c.user_id = u.user_id
        WHERE c.task_id = @taskId
        ORDER BY c.created_at ASC, c.comment_id ASC
      `)

    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


commentRouter.post('/tasks/:taskId', async (req, res) => {
  const { user_id, body, parent_comment_id } = req.body
  if (!user_id || !body) {
    return res.status(400).json({ error: 'user_id and body are required' })
  }

  try {
    const taskId = req.params.taskId
    const pool = await poolPromise

    let normalizedParent = parent_comment_id ?? null
    if (normalizedParent === '') normalizedParent = null

    if (normalizedParent !== null) {
      // Ensure the parent comment belongs to the same task.
      const parentCheck = await pool
        .request()
        .input('taskId', sql.Int, taskId)
        .input('parentId', sql.Int, normalizedParent)
        .query('SELECT 1 FROM COMMENT WHERE comment_id = @parentId AND task_id = @taskId')
      if (parentCheck.recordset.length === 0) {
        return res.status(400).json({ error: 'parent_comment_id must be a comment within this task' })
      }
    }

    const result = await pool
      .request()
      .input('task_id', sql.Int, taskId)
      .input('user_id', sql.Int, user_id)
      .input('parent_comment_id', sql.Int, normalizedParent)
      .input('body', sql.NVarChar(sql.MAX), body)
      .query(`
        INSERT INTO COMMENT (task_id, user_id, parent_comment_id, body)
        OUTPUT INSERTED.*
        VALUES (@task_id, @user_id, @parent_comment_id, @body)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

commentRouter.delete('/:commentId', async (req, res) => {
  try {
    const commentId = req.params.commentId
    const pool = await poolPromise

    const children = await pool
      .request()
      .input('commentId', sql.Int, commentId)
      .query('SELECT COUNT(1) AS cnt FROM COMMENT WHERE parent_comment_id = @commentId')

    if (children.recordset[0].cnt > 0) {
      return res.status(409).json({ error: 'Cannot delete a comment that has replies. Delete replies first.' })
    }

    await pool
      .request()
      .input('commentId', sql.Int, commentId)
      .query(`
        BEGIN TRANSACTION;
        DELETE FROM NOTIFICATION WHERE comment_id = @commentId;
        DELETE FROM COMMENT WHERE comment_id = @commentId;
        COMMIT;
      `)

    res.json({ deleted: true, comment_id: Number.parseInt(commentId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {commentRouter}