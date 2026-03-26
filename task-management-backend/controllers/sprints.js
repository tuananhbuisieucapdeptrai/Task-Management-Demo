import { Router } from 'express'
import { sql, poolPromise } from '../db.js' 

const sprintsRouter = Router()


sprintsRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM SPRINT');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  })


sprintsRouter.get('/:id', async (req, res) => {
  try {
    const sprintId = req.params.id
    const pool = await poolPromise
    const result = await pool
      .request()
      .input('sprintId', sql.Int, sprintId)
      .query('SELECT * FROM SPRINT WHERE sprint_id = @sprintId')

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Sprint not found' })
    }

    res.json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /sprints - create a new sprint
// Body: { project_id, sprint_name?, start_date?, end_date?, goal? }
sprintsRouter.post('/', async (req, res) => {
  const { project_id, sprint_name, start_date, end_date, goal } = req.body
  if (!project_id) {
    return res.status(400).json({ error: 'project_id is required' })
  }

  try {
    const pool = await poolPromise
    const result = await pool
      .request()
      .input('project_id', sql.Int, project_id)
      .input('sprint_name', sql.NVarChar(200), sprint_name ?? null)
      .input('start_date', sql.Date, start_date ?? null)
      .input('end_date', sql.Date, end_date ?? null)
      .input('goal', sql.NVarChar(500), goal ?? null)
      .query(`
        INSERT INTO SPRINT (project_id, sprint_name, start_date, end_date, goal)
        OUTPUT INSERTED.*
        VALUES (@project_id, @sprint_name, @start_date, @end_date, @goal)
      `)

    res.status(201).json(result.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /sprints/:id - delete sprint and all dependent rows
sprintsRouter.delete('/:id', async (req, res) => {
  try {
    const sprintId = req.params.id
    const pool = await poolPromise

    await pool
      .request()
      .input('sprintId', sql.Int, sprintId)
      .query(`
        BEGIN TRANSACTION;

        -- Notifications referencing tasks/comments inside this sprint.
        DELETE FROM NOTIFICATION
        WHERE task_id IN (SELECT task_id FROM TASK WHERE sprint_id = @sprintId);

        DELETE FROM NOTIFICATION
        WHERE comment_id IN (
          SELECT c.comment_id
          FROM COMMENT c
          INNER JOIN TASK t ON c.task_id = t.task_id
          WHERE t.sprint_id = @sprintId
        );

        -- Delete threaded comments leaf-first (avoids COMMENT.parent_comment_id FK issues).
        WHILE 1 = 1
        BEGIN
          DELETE FROM COMMENT
          WHERE task_id IN (SELECT task_id FROM TASK WHERE sprint_id = @sprintId)
          AND comment_id NOT IN (
            SELECT DISTINCT parent_comment_id
            FROM COMMENT cc
            WHERE cc.task_id IN (SELECT task_id FROM TASK WHERE sprint_id = @sprintId)
              AND cc.parent_comment_id IS NOT NULL
          );

          IF @@ROWCOUNT = 0 BREAK;
        END;

        DELETE FROM STEP WHERE task_id IN (SELECT task_id FROM TASK WHERE sprint_id = @sprintId);
        DELETE FROM ASSIGNMENT WHERE task_id IN (SELECT task_id FROM TASK WHERE sprint_id = @sprintId);
        DELETE FROM TASK_LABEL WHERE task_id IN (SELECT task_id FROM TASK WHERE sprint_id = @sprintId);
        DELETE FROM ATTACHMENT WHERE task_id IN (SELECT task_id FROM TASK WHERE sprint_id = @sprintId);

        DELETE FROM TASK WHERE sprint_id = @sprintId;
        DELETE FROM SPRINT WHERE sprint_id = @sprintId;

        COMMIT;
      `)

    res.json({ deleted: true, sprint_id: Number.parseInt(sprintId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /sprints/:id/tasks - tasks with state/priority info
sprintsRouter.get('/:id/tasks', async (req, res) => {
  try {
    const sprintId = req.params.id
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('sprintId', sql.Int, sprintId)
      .query(`
        SELECT
          t.task_id,
          t.task_name,
          t.description,
          t.due_date,
          st.state_name,
          pr.priority_name
        FROM TASK t
        LEFT JOIN STATE st ON t.state_id = st.state_id
        LEFT JOIN PRIORITY pr ON t.priority_id = pr.priority_id
        WHERE t.sprint_id = @sprintId
        ORDER BY t.task_id ASC
      `)

    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {sprintsRouter}