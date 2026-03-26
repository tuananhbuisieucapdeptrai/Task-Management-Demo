import { Router } from 'express'
import multer from 'multer'
import { v2 as cloudinary } from 'cloudinary'
import { sql, poolPromise } from '../db.js'

const attachmentRouter = Router()


const upload = multer({
  storage: multer.memoryStorage(),
  limits: {

    fileSize: 25 * 1024 * 1024, 
  },
})

function extractCloudinaryPublicId(urlOrPath) {
  if (!urlOrPath || typeof urlOrPath !== 'string') return null
  const withoutQuery = urlOrPath.split('?')[0].split('#')[0]
  const match = withoutQuery.match(/\/v\d+\//)
  if (!match) return null

  const afterVersion = withoutQuery.split(match[0])[1]
  if (!afterVersion) return null

  
  const lastSlash = afterVersion.lastIndexOf('/')
  const lastDot = afterVersion.lastIndexOf('.')
  if (lastDot > lastSlash) return afterVersion.substring(0, lastDot)
  return afterVersion
}

async function ensureCloudinaryConfigured() {
  if (
    !process.env.CLOUDINARY_CLOUD_NAME ||
    !process.env.CLOUDINARY_API_KEY ||
    !process.env.CLOUDINARY_API_SECRET
  ) {
    throw new Error(
      'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET in .env'
    )
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  })
}

attachmentRouter.get('/', async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await pool.request().query('SELECT * FROM ATTACHMENT');
      res.json(result.recordset);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
})

attachmentRouter.get('/tasks/:taskId', async (req, res) => {
  try {
    const taskId = req.params.taskId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query('SELECT * FROM ATTACHMENT WHERE task_id = @taskId ORDER BY created_at DESC')

    res.json(result.recordset)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


attachmentRouter.post('/tasks/:taskId', upload.single('file'), async (req, res) => {
  try {
    const taskId = req.params.taskId
    const uploadedByUserIdRaw = req.body.uploaded_by_user_id
    const uploadedByUserId =
      uploadedByUserIdRaw === undefined || uploadedByUserIdRaw === null || uploadedByUserIdRaw === ''
        ? null
        : Number.parseInt(uploadedByUserIdRaw, 10)

    if (!req.file) {
      return res.status(400).json({ error: 'Missing file. Use multipart form field name `file`.' })
    }
    if (!Number.isFinite(Number.parseInt(taskId, 10))) {
      return res.status(400).json({ error: 'Invalid taskId' })
    }

    await ensureCloudinaryConfigured()

 
    const pool = await poolPromise
    const taskCheck = await pool
      .request()
      .input('taskId', sql.Int, taskId)
      .query('SELECT TOP 1 task_id FROM TASK WHERE task_id = @taskId')
    if (taskCheck.recordset.length === 0) {
      return res.status(404).json({ error: 'Task not found' })
    }

    const uploadResult = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: 'auto',
          folder: process.env.CLOUDINARY_FOLDER || undefined,
          original_filename: req.file.originalname,
        },
        (error, result) => {
          if (error) return reject(error)
          resolve(result)
        }
      )
      stream.end(req.file.buffer)
    })

    const inserted = await pool
      .request()
      .input('task_id', sql.Int, taskId)
      .input('uploaded_by_user_id', sql.Int, uploadedByUserId)
      .input('file_name', sql.NVarChar(255), req.file.originalname)
      .input('url_or_path', sql.NVarChar(500), uploadResult.secure_url)
      .query(`
        INSERT INTO ATTACHMENT (task_id, uploaded_by_user_id, file_name, url_or_path)
        OUTPUT INSERTED.*
        VALUES (@task_id, @uploaded_by_user_id, @file_name, @url_or_path)
      `)

    res.status(201).json(inserted.recordset[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

attachmentRouter.delete('/:attachmentId', async (req, res) => {
  try {
    const attachmentId = req.params.attachmentId
    const pool = await poolPromise

    const result = await pool
      .request()
      .input('attachmentId', sql.Int, attachmentId)
      .query('SELECT attachment_id, url_or_path FROM ATTACHMENT WHERE attachment_id = @attachmentId')

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Attachment not found' })
    }

    const urlOrPath = result.recordset[0].url_or_path
    const publicId = extractCloudinaryPublicId(urlOrPath)

    await ensureCloudinaryConfigured()

  
    if (publicId) {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'auto',
      })
    }

    await pool
      .request()
      .input('attachmentId', sql.Int, attachmentId)
      .query('DELETE FROM ATTACHMENT WHERE attachment_id = @attachmentId')

    res.json({ deleted: true, attachment_id: Number.parseInt(attachmentId, 10) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export {attachmentRouter}