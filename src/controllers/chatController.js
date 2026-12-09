const Message = require('../models/Message');

async function getMessageHistory(req, res, next) {
  try {
    const myId = req.user._id;
    const peerId = req.params.userId;

    const messages = await Message.find({
      $or: [
        { senderId: myId, recipientId: peerId },
        { senderId: peerId, recipientId: myId },
      ],
    })
      .sort({ createdAt: 1 })
      .limit(100);

    return res.json({ messages });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getMessageHistory };
