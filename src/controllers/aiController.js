const { GoogleGenAI } = require('@google/genai');
const Task = require('../models/Task');
const logger = require('../utils/logger');

async function summarizeTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const isOwnerOrAssignee =
      req.user.role === 'Admin' ||
      task.createdBy?.toString() === req.user._id.toString() ||
      task.assignedTo?.toString() === req.user._id.toString();

    if (!isOwnerOrAssignee) {
      return res.status(403).json({ message: 'Forbidden: access denied' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ message: 'GEMINI_API_KEY is not configured' });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const prompt = `Summarize the following workspace task concisely in 2-3 plain-text sentences with key action items:\n\nTitle: ${task.title}\nPriority: ${task.priority}\nStatus: ${task.status}\nDescription: ${task.description}`;

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
      contents: prompt,
    });

    const summary = response.text?.trim() || 'Unable to generate summary.';
    task.aiSummary = summary;
    await task.save();

    logger.info('AI task summary generated', {
      action: 'AI_SUMMARIZE',
      user: req.user._id.toString(),
      taskId: task._id.toString(),
      endpoint: `POST /api/ai/summarize/${req.params.taskId}`,
    });

    return res.json({ summary });
  } catch (err) {
    return next(err);
  }
}

module.exports = { summarizeTask };
