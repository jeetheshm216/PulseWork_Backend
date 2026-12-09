const Task = require('../models/Task');
const Notification = require('../models/Notification');
const { uploadBufferToCloudinary } = require('../config/cloudinary');
const logger = require('../utils/logger');

function canAccessTask(user, task) {
  if (user.role === 'Admin') return true;
  const userId = user._id.toString();
  const createdById = (task.createdBy?._id || task.createdBy)?.toString();
  const assignedToId = (task.assignedTo?._id || task.assignedTo)?.toString();
  return userId === createdById || userId === assignedToId;
}

async function emitTaskNotification(req, recipientId, message, taskId) {
  if (!recipientId) return;
  const notification = await Notification.create({
    userId: recipientId,
    message,
    taskId,
  });
  const io = req.app.get('io');
  if (io) {
    io.to(recipientId.toString()).emit('notification:new', notification);
  }
}

function emitActivity(req, message) {
  const io = req.app.get('io');
  if (io) {
    io.emit('activity:new', {
      _id: Date.now().toString(),
      message,
      createdAt: new Date().toISOString(),
    });
  }
}

async function listTasks(req, res, next) {
  try {
    const filter = {};
    if (req.user.role !== 'Admin') {
      filter.$or = [{ createdBy: req.user._id }, { assignedTo: req.user._id }];
    } else if (req.query.assignedTo) {
      filter.assignedTo = req.query.assignedTo;
    }

    const tasks = await Task.find(filter)
      .populate('assignedTo', 'name email role')
      .populate('createdBy', 'name email')
      .sort({ updatedAt: -1 });

    return res.json({ tasks });
  } catch (err) {
    return next(err);
  }
}

async function getTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id)
      .populate('assignedTo', 'name email role')
      .populate('createdBy', 'name email');

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    if (!canAccessTask(req.user, task)) {
      return res.status(403).json({ message: 'Forbidden: access denied' });
    }
    return res.json({ task });
  } catch (err) {
    return next(err);
  }
}

async function createTask(req, res, next) {
  try {
    const { title, description, priority, status, dueDate, assignedTo } = req.body;
    let attachmentUrl = '';

    if (req.file) {
      const uploaded = await uploadBufferToCloudinary(req.file.buffer, req.file.originalname);
      attachmentUrl = uploaded.secure_url;
    }

    const assignee = req.user.role === 'Admin' && assignedTo ? assignedTo : null;

    const task = await Task.create({
      title,
      description,
      priority: priority || 'Medium',
      status: status || 'Pending',
      dueDate: dueDate || undefined,
      assignedTo: assignee,
      attachmentUrl,
      createdBy: req.user._id,
    });

    const populated = await task.populate([
      { path: 'assignedTo', select: 'name email role' },
      { path: 'createdBy', select: 'name email' },
    ]);

    logger.info('Task created', {
      action: 'TASK_CREATE',
      user: req.user._id.toString(),
      taskId: task._id.toString(),
      endpoint: 'POST /api/tasks',
    });

    if (assignee) {
      await emitTaskNotification(
        req,
        assignee,
        `You were assigned to task "${task.title}"`,
        task._id
      );
    }
    emitActivity(req, `${req.user.name} created task "${task.title}"`);

    return res.status(201).json({ task: populated });
  } catch (err) {
    return next(err);
  }
}

async function updateTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    if (!canAccessTask(req.user, task)) {
      return res.status(403).json({ message: 'Forbidden: access denied' });
    }

    const allowedFields = ['title', 'description', 'priority', 'status', 'dueDate'];
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        task[field] = req.body[field] || undefined;
      }
    });

    const previousAssignee = task.assignedTo?.toString();
    if (req.user.role === 'Admin' && req.body.assignedTo !== undefined) {
      task.assignedTo = req.body.assignedTo || null;
    }

    await task.save();
    const populated = await task.populate([
      { path: 'assignedTo', select: 'name email role' },
      { path: 'createdBy', select: 'name email' },
    ]);

    logger.info('Task updated', {
      action: 'TASK_UPDATE',
      user: req.user._id.toString(),
      taskId: task._id.toString(),
      endpoint: `PUT /api/tasks/${req.params.id}`,
    });

    const currentAssignee = task.assignedTo?._id?.toString();
    if (currentAssignee && currentAssignee !== previousAssignee) {
      await emitTaskNotification(
        req,
        currentAssignee,
        `You were assigned to task "${task.title}"`,
        task._id
      );
    } else if (currentAssignee) {
      await emitTaskNotification(
        req,
        currentAssignee,
        `Task "${task.title}" was updated (${task.status})`,
        task._id
      );
    }
    emitActivity(req, `${req.user.name} updated task "${task.title}"`);

    return res.json({ task: populated });
  } catch (err) {
    return next(err);
  }
}

async function deleteTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    await task.deleteOne();
    logger.info('Task deleted', {
      action: 'TASK_DELETE',
      user: req.user._id.toString(),
      taskId: req.params.id,
      endpoint: `DELETE /api/tasks/${req.params.id}`,
    });
    emitActivity(req, `${req.user.name} deleted task "${task.title}"`);

    return res.json({ message: 'Task deleted' });
  } catch (err) {
    return next(err);
  }
}

async function assignTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    task.assignedTo = req.body.assignedTo || null;
    await task.save();

    const populated = await task.populate([
      { path: 'assignedTo', select: 'name email role' },
      { path: 'createdBy', select: 'name email' },
    ]);

    logger.info('Task assigned', {
      action: 'TASK_ASSIGN',
      user: req.user._id.toString(),
      taskId: task._id.toString(),
      endpoint: `PATCH /api/tasks/${req.params.id}/assign`,
    });

    if (task.assignedTo) {
      await emitTaskNotification(
        req,
        task.assignedTo._id,
        `You were assigned to task "${task.title}"`,
        task._id
      );
    }

    return res.json({ task: populated });
  } catch (err) {
    return next(err);
  }
}

async function uploadTaskAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    if (!canAccessTask(req.user, task)) {
      return res.status(403).json({ message: 'Forbidden: access denied' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const uploaded = await uploadBufferToCloudinary(req.file.buffer, req.file.originalname);
    task.attachmentUrl = uploaded.secure_url;
    await task.save();

    return res.json({ attachmentUrl: task.attachmentUrl, task });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  assignTask,
  uploadTaskAttachment,
};
