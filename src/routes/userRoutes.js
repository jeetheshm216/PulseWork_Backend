const express = require('express');
const { z } = require('zod');
const { listUsers, getUser, updateRoleStatus } = require('../controllers/userController');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');

const router = express.Router();

const updateUserSchema = z.object({
  role: z.enum(['Admin', 'Member']).optional(),
  isActive: z.boolean().optional(),
});

router.use(authenticate);

// Authenticated users can list team members for chat; Admin-only for user management updates
router.get('/', listUsers);
router.get('/:id', authorizeRoles('Admin'), getUser);
router.patch('/:id', authorizeRoles('Admin'), validateBody(updateUserSchema), updateRoleStatus);

module.exports = router;
