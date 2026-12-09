const express = require('express');
const rateLimit = require('express-rate-limit');
const { summarizeTask } = require('../controllers/aiController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { message: 'AI rate limit exceeded. Please wait a minute.' },
});

router.post('/summarize/:taskId', authenticate, aiLimiter, summarizeTask);

module.exports = router;
