const express = require('express');
const Joi = require('joi');
const ScenarioAttempt = require('../models/ScenarioAttempt');
const User = require('../models/User');
const { requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');

const router = express.Router();

const leaderboardQuery = Joi.object({
  scenario: Joi.string().pattern(/^[a-z0-9_]{3,64}$/).optional(),
  limit: Joi.number().integer().min(1).max(100).default(10),
});

const attemptsQuery = Joi.object({
  scenario: Joi.string().pattern(/^[a-z0-9_]{3,64}$/).optional(),
  status: Joi.string().valid('active', 'completed', 'paused').optional(),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

// GET /api/scores/leaderboard
router.get(
  '/leaderboard',
  validateRequest({ query: leaderboardQuery }),
  async (req, res, next) => {
    try {
      const { scenario, limit } = req.validatedQuery;
      const where = { status: 'completed' };
      if (scenario) where.scenarioId = scenario;
      const attempts = await ScenarioAttempt.findAll({
        where,
        include: [{
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'firstName', 'lastName'],
        }],
        order: [
          ['score', 'DESC'],
          ['timeTaken', 'ASC'],
        ],
        limit,
      });
      const leaderboard = attempts.map((attempt, index) => ({
        rank: index + 1,
        user: attempt.user ? {
          username: attempt.user.username,
          firstName: attempt.user.firstName,
          lastName: attempt.user.lastName,
        } : null,
        scenarioId: attempt.scenarioId,
        score: attempt.score,
        maxScore: attempt.maxScore,
        speedBonus: attempt.speedBonus,
        timeTaken: attempt.timeTaken,
        hintsUsed: attempt.hintsUsed,
        completedAt: attempt.endTime,
      }));
      res.json({
        success: true,
        data: {
          leaderboard,
          total: leaderboard.length,
          filter: { scenario: scenario || null },
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/scores/user — own completed attempts and statistics
router.get('/user', async (req, res, next) => {
  try {
    const attempts = await ScenarioAttempt.findAll({
      where: { userId: req.user.id, status: 'completed' },
      order: [['endTime', 'DESC']],
    });
    const totalScore = attempts.reduce((sum, attempt) => sum + (attempt.score || 0), 0);
    const stats = {
      totalAttempts: attempts.length,
      totalScore,
      averageScore: attempts.length > 0 ? Math.round(totalScore / attempts.length) : 0,
      bestScore: attempts.length > 0 ? Math.max(...attempts.map((attempt) => attempt.score || 0)) : 0,
      totalTime: attempts.reduce((sum, attempt) => sum + (attempt.timeTaken || 0), 0),
      scenariosCompleted: [...new Set(attempts.map((attempt) => attempt.scenarioId))].length,
    };
    res.json({
      success: true,
      data: { attempts, stats },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/scores/attempts — instructor/admin view of all attempts
router.get(
  '/attempts',
  requireRole(['admin', 'instructor']),
  validateRequest({ query: attemptsQuery }),
  async (req, res, next) => {
    try {
      const { scenario, status, limit } = req.validatedQuery;
      const where = {};
      if (scenario) where.scenarioId = scenario;
      if (status) where.status = status;
      const attempts = await ScenarioAttempt.findAll({
        where,
        include: [{
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'firstName', 'lastName', 'role'],
        }],
        order: [['createdAt', 'DESC']],
        limit,
      });
      const rows = attempts.map((attempt) => ({
        id: attempt.id,
        scenarioId: attempt.scenarioId,
        status: attempt.status,
        currentStep: attempt.currentStep,
        score: attempt.score,
        maxScore: attempt.maxScore,
        hintsUsed: attempt.hintsUsed,
        timeTaken: attempt.timeTaken,
        speedBonus: attempt.speedBonus,
        startTime: attempt.startTime,
        endTime: attempt.endTime,
        user: attempt.user ? {
          username: attempt.user.username,
          firstName: attempt.user.firstName,
          lastName: attempt.user.lastName,
          role: attempt.user.role,
        } : null,
      }));
      res.json({
        success: true,
        data: { attempts: rows, count: rows.length },
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
