const User = require('../models/User');
const logger = require('../utils/logger');

async function listUsers(_req, res, next) {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    return res.json({ users });
  } catch (err) {
    return next(err);
  }
}

async function getUser(req, res, next) {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
}

async function updateRoleStatus(req, res, next) {
  try {
    const { role, isActive } = req.body;
    const updates = {};
    if (role !== undefined) updates.role = role;
    if (isActive !== undefined) updates.isActive = isActive;

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    logger.info('Admin updated user', {
      action: 'ADMIN_UPDATE_USER',
      user: req.user._id.toString(),
      targetUser: user._id.toString(),
      endpoint: `PATCH /api/users/${req.params.id}`,
    });

    return res.json({ user });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listUsers, getUser, updateRoleStatus };
