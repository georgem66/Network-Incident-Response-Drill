const express = require('express');
const ScenarioAttempt = require('../models/ScenarioAttempt');
const Scenario = require('../models/Scenario');
const router = express.Router();

const RESPONSE_STEPS = ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned'];

router.post('/', async (req, res, next) => {
  try {
    const { scenarioId } = req.body;
    if (!scenarioId) {
      return res.status(400).json({
        success: false,
        message: 'scenarioId is required'
      });
    }
    const scenario = await Scenario.findById(scenarioId);
    if (!scenario) {
      return res.status(404).json({
        success: false,
        message: 'Scenario not found'
      });
    }
    const activeAttempt = await ScenarioAttempt.findOne({
      where: {
        userId: req.user.id,
        scenarioId,
        status: 'active'
      }
    });
    if (activeAttempt) {
      return res.json({
        success: true,
        message: 'Active attempt already exists',
        data: { attempt: activeAttempt }
      });
    }
    const attempt = await ScenarioAttempt.create({
      userId: req.user.id,
      scenarioId,
      maxScore: 100
    });
    res.status(201).json({
      success: true,
      message: 'Incident started successfully',
      data: { attempt }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const { status } = req.query;
    if (status && !['active', 'completed', 'paused'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status filter'
      });
    }
    const where = { userId: req.user.id };
    if (status) {
      where.status = status;
    }
    const attempts = await ScenarioAttempt.findAll({
      where,
      order: [['createdAt', 'DESC']]
    });
    res.json({
      success: true,
      data: {
        attempts,
        count: attempts.length
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const attempt = await ScenarioAttempt.findOne({
      where: {
        id,
        userId: req.user.id
      }
    });
    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'Incident attempt not found'
      });
    }
    const scenario = await Scenario.findById(attempt.scenarioId);
    res.json({
      success: true,
      data: {
        attempt,
        scenario
      }
    });
  } catch (error) {
    next(error);
  }
});

// Completes the step the attempt is currently on and advances to the next one.
// Completing 'lessons_learned' closes the attempt and records elapsed time.
router.put('/:id/step', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { step, score = 0 } = req.body;
    if (!RESPONSE_STEPS.includes(step)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid step'
      });
    }
    const stepScore = Number(score);
    if (!Number.isFinite(stepScore) || stepScore < 0 || stepScore > 100) {
      return res.status(400).json({
        success: false,
        message: 'score must be a number between 0 and 100'
      });
    }
    const attempt = await ScenarioAttempt.findOne({
      where: {
        id,
        userId: req.user.id
      }
    });
    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'Incident attempt not found'
      });
    }
    if (attempt.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Incident attempt already completed'
      });
    }
    if (attempt.currentStep !== step) {
      return res.status(409).json({
        success: false,
        message: `Step out of order. Current step is '${attempt.currentStep}'`
      });
    }

    const nextStep = RESPONSE_STEPS[RESPONSE_STEPS.indexOf(step) + 1];
    const updateData = {
      score: Math.round(attempt.score + stepScore)
    };
    if (nextStep) {
      updateData.currentStep = nextStep;
    } else {
      updateData.status = 'completed';
      updateData.endTime = new Date();
      updateData.timeTaken = Math.max(0, Math.floor((Date.now() - new Date(attempt.startTime).getTime()) / 1000));
    }
    await attempt.update(updateData);
    res.json({
      success: true,
      message: nextStep ? 'Step completed successfully' : 'Incident response completed',
      data: { attempt }
    });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/hint', async (req, res, next) => {
  try {
    const { id } = req.params;
    const attempt = await ScenarioAttempt.findOne({
      where: {
        id,
        userId: req.user.id
      }
    });
    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'Incident attempt not found'
      });
    }
    if (attempt.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Incident attempt already completed'
      });
    }
    const scenario = await Scenario.findById(attempt.scenarioId);
    const penalty = scenario?.scoringCriteria?.penaltyPerHint || 2;
    await attempt.update({
      hintsUsed: attempt.hintsUsed + 1,
      score: Math.max(0, attempt.score - penalty)
    });
    res.json({
      success: true,
      message: 'Hint used successfully',
      data: {
        attempt,
        penalty
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
