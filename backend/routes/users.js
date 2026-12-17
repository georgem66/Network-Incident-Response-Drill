const express = require('express');
const Joi = require('joi');
const User = require('../models/User');
const { requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');

const router = express.Router();

const profileSchema = Joi.object({
  firstName: Joi.string().trim().min(1).max(50).optional(),
  lastName: Joi.string().trim().min(1).max(50).optional(),
}).min(1);

router.get('/profile', (req, res) => {
  res.json({
    success: true,
    data: { user: req.user.toJSON() },
  });
});

router.put(
  '/profile',
  validateRequest({ body: profileSchema }),
  async (req, res, next) => {
    try {
      const user = await User.findByPk(req.user.id);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      await user.update(req.body);
      return res.json({ success: true, data: { user: user.toJSON() } });
    } catch (error) {
      return next(error);
    }
  }
);

router.get('/', requireRole(['admin', 'instructor']), async (req, res, next) => {
  try {
    const users = await User.findAll({
      attributes: { exclude: ['passwordHash', 'failedLoginAttempts', 'lockedUntil'] },
      order: [['createdAt', 'DESC']],
    });
    res.json({
      success: true,
      data: {
        users,
        count: users.length,
      },
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
