import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const projectmemberRouter = Router()




projectmemberRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM PROJECT_MEMBER');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })


projectmemberRouter.post('/projects/:projectId/members', async (req, res) => {
  const { user_id, project_role, invited_by_user_id } = req.body
  if (!user_id || !project_role) {
    return res.status(400).json({ error: 'user_id and project_role are required' })
  }

  try {
    const projectId = req.params.projectId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('projectId', sql.Int, projectId)
      .input('user_id', sql.Int, user_id)
      .input('project_role', sql.NVarChar(20), project_role)
      .input('invited_by_user_id', sql.Int, invited_by_user_id ?? null)
      .query(`
        INSERT INTO PROJECT_MEMBER (project_id, user_id, project_role, invited_by_user_id)
        OUTPUT INSERTED.*
        VALUES (@projectId, @user_id, @project_role, @invited_by_user_id)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    if (err.number === 2627) {
      return res.status(409).json({ error: 'User is already a member of the project' })
    }
    res.status(500).json({ error: err.message })
  }
})


projectmemberRouter.patch('/projects/:projectId/members/:userId', async (req, res) => {
  const { project_role } = req.body
  if (!project_role) {
    return res.status(400).json({ error: 'project_role is required' })
  }

  try {
    const projectId = req.params.projectId
    const userId = req.params.userId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('projectId', sql.Int, projectId)
      .input('userId', sql.Int, userId)
      .input('project_role', sql.NVarChar(20), project_role)
      .query(`
        UPDATE PROJECT_MEMBER
        SET project_role = @project_role
        OUTPUT INSERTED.*
        WHERE project_id = @projectId AND user_id = @userId
      `)

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Membership not found' })
    }

    res.json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


projectmemberRouter.delete('/projects/:projectId/members/:userId', async (req, res) => {
  try {
    const projectId = req.params.projectId
    const userId = req.params.userId
    const pool = await poolPromise

    await pool
      .request()
      .input('projectId', sql.Int, projectId)
      .input('userId', sql.Int, userId)
      .query('DELETE FROM PROJECT_MEMBER WHERE project_id = @projectId AND user_id = @userId')

    res.json({ deleted: true, project_id: Number.parseInt(projectId, 10), user_id: Number.parseInt(userId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {projectmemberRouter}