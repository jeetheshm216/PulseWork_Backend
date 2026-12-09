const express = require('express');
const { getMessageHistory } = require('../controllers/chatController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/messages/:userId', getMessageHistory);

module.exports = router;
