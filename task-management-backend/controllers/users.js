
import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const userRouter = Router()

/* First get all users */
userRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM [USER]');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
})

/* Second get user by ids */
userRouter.get('/:id', async (req, res) => {
    try {
      const id = req.params.id; 
      const pool = await poolPromise;
      const result = await pool.request()
        .input('id', sql.Int, id) 
        .query('SELECT * FROM [USER] WHERE user_id = @id'); 
      
      if (result.recordset.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      res.json(result.recordset[0]); 
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

// GET /users/:id/projects - projects the user joined (PROJECT_MEMBER)
userRouter.get('/:id/projects', async (req, res) => {
  try {
    const userId = req.params.id
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query(`
        SELECT
          pr.project_id,
          pr.project_name,
          pr.description,
          pr.start_date,
          pr.end_date,
          pm.project_role
        FROM PROJECT_MEMBER pm
        INNER JOIN PROJECT pr ON pm.project_id = pr.project_id
        WHERE pm.user_id = @userId
        ORDER BY pr.start_date DESC, pr.project_id DESC
      `)

    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


/* Add a new user to the list */
userRouter.post('/', async (req, res) => {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'username, email and password are required' });
    }
    try {
      const pool = await poolPromise;
      const result = await pool.request()
        .input('username', sql.NVarChar(100), username)
        .input('email', sql.NVarChar(150), email)
        .input('password', sql.NVarChar(255), password)
        .query(`
          INSERT INTO [USER] (username, email, [password])
          OUTPUT INSERTED.user_id, INSERTED.username, INSERTED.email
          VALUES (@username, @email, @password)
        `);
  
      res.status(201).json(result.recordset[0]);
    } catch (err) {
      if (err.number === 2627) {
        return res.status(409).json({ error: 'Email already exists' });
      }
      res.status(500).json({ error: err.message });
    }
  })

userRouter.delete('/:id', async (req, res) => {
  try {
    const userId = req.params.id
    const pool = await poolPromise

    
    const blocking = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query(`
        SELECT TOP 1 1 AS blocking
        FROM COMMENT parent
        WHERE parent.user_id = @userId
          AND EXISTS (
            SELECT 1
            FROM COMMENT child
            WHERE child.parent_comment_id = parent.comment_id
          );
      `)

    if (blocking.recordset.length > 0) {
      return res.status(409).json({ error: 'Cannot delete user: delete comment replies first' })
    }

    await pool
      .request()
      .input('userId', sql.Int, userId)
      .query(`
        BEGIN TRANSACTION;

        DELETE FROM NOTIFICATION
        WHERE user_id = @userId OR sender_id = @userId;

        DELETE FROM ASSIGNMENT
        WHERE user_id = @userId;

        DELETE FROM ATTACHMENT
        WHERE uploaded_by_user_id = @userId;

        DELETE FROM COMMENT
        WHERE user_id = @userId;

        DELETE FROM PROJECT_MEMBER
        WHERE user_id = @userId OR invited_by_user_id = @userId;

        DELETE FROM [USER]
        WHERE user_id = @userId;

        COMMIT;
      `)

    res.json({ deleted: true, user_id: Number.parseInt(userId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {userRouter}