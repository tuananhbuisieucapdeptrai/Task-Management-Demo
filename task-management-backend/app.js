import express from 'express'
import { sql, poolPromise } from './db.js';
import {priorityRouter} from './controllers/priorities.js'
import {projectRouter} from './controllers/projects.js'
import {stateRouter} from './controllers/states.js'
import {userRouter } from './controllers/users.js';
import { assignmentRouter } from './controllers/assigments.js';
import { attachmentRouter } from './controllers/attachments.js';
import { commentRouter} from './controllers/comments.js'
import { labelRouter } from './controllers/labels.js';
import { notificationRouter } from './controllers/notifications.js';
import { projectmemberRouter } from './controllers/projectmember.js';
import { sprintsRouter } from './controllers/sprints.js';
import { stepRouter } from './controllers/steps.js';
import { taskRouter } from './controllers/tasks.js';
import { tasklabelRouter } from './controllers/tasklabels.js';
import cors from 'cors'





const app = express()
app.use(express.json()) 
app.use(cors())
app.use('/users', userRouter)
app.use('/projects', projectRouter)
app.use('/states', stateRouter)
app.use('/priorities', priorityRouter)
app.use('/assignments', assignmentRouter)
app.use('/attachments', attachmentRouter)
app.use('/comments', commentRouter)
app.use('/labels', labelRouter)
app.use('/notifications', notificationRouter)
app.use('/projectmembers', projectmemberRouter)
app.use('/sprints', sprintsRouter)
app.use('/steps', stepRouter)
app.use('/tasks', taskRouter)
app.use('/tasklabels', tasklabelRouter)



export default app