
import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const projectRouter = Router()

projectRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM PROJECT');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })


projectRouter.get('/:id', async (req, res) => {
    try {
      const id = req.params.id; 
      const pool = await poolPromise;
      const result = await pool.request()
        .input('id', sql.Int, id) 
        .query('SELECT * FROM PROJECT WHERE project_id = @id'); 
      
      if (result.recordset.length === 0) {
        return res.status(404).json({ error: 'Project not found' });
      }
      res.json(result.recordset[0]); 
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });


projectRouter.get('/:id/members', async (req, res) => {
  try {
    const projectId = req.params.id
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('projectId', sql.Int, projectId)
      .query(`
        SELECT
          u.user_id,
          u.username,
          u.email,
          pm.project_role,
          pm.joined_at,
          pm.invited_by_user_id
        FROM PROJECT_MEMBER pm
        INNER JOIN [USER] u ON pm.user_id = u.user_id
        WHERE pm.project_id = @projectId
        ORDER BY pm.joined_at DESC, pm.user_id DESC
      `)

    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


projectRouter.get('/:id/tasks', async (req, res) => {
  try {
    const projectId = req.params.id
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('projectId', sql.Int, projectId)
      .query(`
        SELECT
          t.task_id,
          t.task_name,
          t.description,
          t.due_date,
          t.state_id,
          t.priority_id,
          st.state_name,
          pr.priority_name,
          sp.sprint_id,
          sp.sprint_name,
          sp.start_date AS sprint_start_date,
          sp.end_date AS sprint_end_date,
          sp.goal AS sprint_goal,
          (
            SELECT l.label_id, l.name, l.color
            FROM TASK_LABEL tl
            INNER JOIN LABEL l ON tl.label_id = l.label_id
            WHERE tl.task_id = t.task_id
            FOR JSON PATH
          ) AS labels_json,
          (
            SELECT a.user_id, u.username, a.role_in_task, a.status
            FROM ASSIGNMENT a
            INNER JOIN [USER] u ON a.user_id = u.user_id
            WHERE a.task_id = t.task_id
            FOR JSON PATH
          ) AS assignments_json
        FROM TASK t
        INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
        INNER JOIN PROJECT p ON sp.project_id = p.project_id
        LEFT JOIN STATE st ON t.state_id = st.state_id
        LEFT JOIN PRIORITY pr ON t.priority_id = pr.priority_id
        WHERE p.project_id = @projectId
        ORDER BY sp.sprint_id ASC, t.task_id ASC
      `)

    const rows = result.recordset.map((row) => {
      let labels = []
      if (row.labels_json) {
        try {
          labels = typeof row.labels_json === 'string' ? JSON.parse(row.labels_json) : row.labels_json
        } catch {
          labels = []
        }
      }
      let assignments = []
      if (row.assignments_json) {
        try {
          assignments =
            typeof row.assignments_json === 'string'
              ? JSON.parse(row.assignments_json)
              : row.assignments_json
        } catch {
          assignments = []
        }
      }
      const { labels_json, assignments_json, ...rest } = row
      return {
        ...rest,
        labels: Array.isArray(labels) ? labels : [],
        assignments: Array.isArray(assignments) ? assignments : [],
      }
    })

    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


projectRouter.get('/:id/tasks/by-sprint', async (req, res) => {
  try {
    const projectId = req.params.id
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('projectId', sql.Int, projectId)
      .query(`
        SELECT
          t.task_id,
          t.task_name,
          t.description,
          t.due_date,
          t.state_id,
          t.priority_id,
          st.state_name,
          pr.priority_name,
          sp.sprint_id,
          sp.sprint_name,
          sp.start_date AS sprint_start_date,
          sp.end_date AS sprint_end_date,
          sp.goal AS sprint_goal,
          (
            SELECT l.label_id, l.name, l.color
            FROM TASK_LABEL tl
            INNER JOIN LABEL l ON tl.label_id = l.label_id
            WHERE tl.task_id = t.task_id
            FOR JSON PATH
          ) AS labels_json,
          (
            SELECT a.user_id, u.username, a.role_in_task, a.status
            FROM ASSIGNMENT a
            INNER JOIN [USER] u ON a.user_id = u.user_id
            WHERE a.task_id = t.task_id
            FOR JSON PATH
          ) AS assignments_json
        FROM TASK t
        INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
        INNER JOIN PROJECT p ON sp.project_id = p.project_id
        LEFT JOIN STATE st ON t.state_id = st.state_id
        LEFT JOIN PRIORITY pr ON t.priority_id = pr.priority_id
        WHERE p.project_id = @projectId
        ORDER BY sp.sprint_id ASC, t.task_id ASC
      `)

    const rows = result.recordset.map((row) => {
      let labels = []
      if (row.labels_json) {
        try {
          labels = typeof row.labels_json === 'string' ? JSON.parse(row.labels_json) : row.labels_json
        } catch {
          labels = []
        }
      }
      let assignments = []
      if (row.assignments_json) {
        try {
          assignments =
            typeof row.assignments_json === 'string'
              ? JSON.parse(row.assignments_json)
              : row.assignments_json
        } catch {
          assignments = []
        }
      }
      const { labels_json, assignments_json, ...rest } = row
      return {
        ...rest,
        labels: Array.isArray(labels) ? labels : [],
        assignments: Array.isArray(assignments) ? assignments : [],
      }
    })

    const grouped = new Map()
    for (const row of rows) {
      const sprintId = row.sprint_id
      if (!grouped.has(sprintId)) {
        grouped.set(sprintId, {
          sprint_id: sprintId,
          sprint_name: row.sprint_name,
          sprint_start_date: row.sprint_start_date,
          sprint_end_date: row.sprint_end_date,
          sprint_goal: row.sprint_goal,
          tasks: [],
        })
      }

      const { sprint_name, sprint_start_date, sprint_end_date, sprint_goal, ...task } = row
      grouped.get(sprintId).tasks.push(task)
    }

    res.json(Array.from(grouped.values()))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

projectRouter.get('/:id/sprints', async (req, res) => {
    try {
      const id = req.params.id; 
      const pool = await poolPromise;
      const result = await pool.request()
        .input('id', sql.Int, id) 
        .query('SELECT * FROM SPRINT WHERE project_id = @id'); 
      
      res.json(result.recordset.length === 0 ? [] : result.recordset)
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
});


projectRouter.post('/', async (req, res) => {
  const { project_name, description, start_date, end_date } = req.body
  if (!project_name) {
    return res.status(400).json({ error: 'project_name is required' })
  }

  try {
    const pool = await poolPromise
    const result = await pool
      .request()
      .input('project_name', sql.NVarChar(200), project_name)
      .input('description', sql.NVarChar(sql.MAX), description ?? null)
      .input('start_date', sql.Date, start_date ?? null)
      .input('end_date', sql.Date, end_date ?? null)
      .query(`
        INSERT INTO PROJECT (project_name, description, start_date, end_date)
        OUTPUT INSERTED.*
        VALUES (@project_name, @description, @start_date, @end_date)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


projectRouter.delete('/:id', async (req, res) => {
  try {
    const projectId = req.params.id
    const pool = await poolPromise

    await pool
      .request()
      .input('projectId', sql.Int, projectId)
      .query(`
        BEGIN TRANSACTION;

        -- Project memberships reference PROJECT.
        DELETE FROM PROJECT_MEMBER WHERE project_id = @projectId;

        -- Notifications referencing this project.
        DELETE FROM NOTIFICATION WHERE project_id = @projectId;

        -- Notifications referencing tasks/comments inside this project.
        DELETE FROM NOTIFICATION
        WHERE task_id IN (
          SELECT t.task_id
          FROM TASK t
          INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
          WHERE sp.project_id = @projectId
        );

        DELETE FROM NOTIFICATION
        WHERE comment_id IN (
          SELECT c.comment_id
          FROM COMMENT c
          INNER JOIN TASK t ON c.task_id = t.task_id
          INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
          WHERE sp.project_id = @projectId
        );

        -- Delete threaded comments leaf-first (avoids COMMENT.parent_comment_id FK issues).
        WHILE 1 = 1
        BEGIN
          DELETE FROM COMMENT
          WHERE task_id IN (
            SELECT t.task_id
            FROM TASK t
            INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
            WHERE sp.project_id = @projectId
          )
          AND comment_id NOT IN (
            SELECT DISTINCT parent_comment_id
            FROM COMMENT cc
            WHERE cc.task_id IN (
              SELECT t.task_id
              FROM TASK t
              INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
              WHERE sp.project_id = @projectId
            )
            AND cc.parent_comment_id IS NOT NULL
          );

          IF @@ROWCOUNT = 0 BREAK;
        END;

        -- Now delete remaining task-dependent entities.
        DELETE FROM STEP
        WHERE task_id IN (
          SELECT t.task_id
          FROM TASK t
          INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
          WHERE sp.project_id = @projectId
        );

        DELETE FROM ASSIGNMENT
        WHERE task_id IN (
          SELECT t.task_id
          FROM TASK t
          INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
          WHERE sp.project_id = @projectId
        );

        DELETE FROM TASK_LABEL
        WHERE task_id IN (
          SELECT t.task_id
          FROM TASK t
          INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
          WHERE sp.project_id = @projectId
        );

        DELETE FROM ATTACHMENT
        WHERE task_id IN (
          SELECT t.task_id
          FROM TASK t
          INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
          WHERE sp.project_id = @projectId
        );

        DELETE FROM TASK
        WHERE task_id IN (
          SELECT t.task_id
          FROM TASK t
          INNER JOIN SPRINT sp ON t.sprint_id = sp.sprint_id
          WHERE sp.project_id = @projectId
        );

        -- Finally delete sprints and project.
        DELETE FROM SPRINT WHERE project_id = @projectId;
        DELETE FROM PROJECT WHERE project_id = @projectId;

        COMMIT;
      `)

    res.json({ deleted: true, project_id: Number.parseInt(projectId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


projectRouter.get('/:id1/sprints/:id2', async (req, res) => {
    try {
      const id1 = req.params.id1;
      const id2 = req.params.id2; 
      const pool = await poolPromise;
      const result = await pool.request()
        .input('id1', sql.Int, id1) 
        .input('id2', sql.Int, id2)
        .query('SELECT * FROM SPRINT WHERE project_id = @id1 AND sprint_id = @id2'); 
      
      if (result.recordset.length === 0) {
        return res.status(404).json({ error: 'Sprint not found' });
      }
      res.json(result.recordset[0]); 
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
});


export {projectRouter}