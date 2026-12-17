const express = require('express');
const Joi = require('joi');
const ScenarioAttempt = require('../models/ScenarioAttempt');
const Scenario = require('../models/Scenario');
const { validateRequest } = require('../middleware/validate');
const {
  RESPONSE_STEPS,
  getNextStep,
  getScoring,
  getStepConfig,
  getMaxScore,
  gradeStep,
  computeSpeedBonus,
  computeAttemptScore,
} = require('../services/grading');
const {
  toPublicScenario,
  getRevealedHints,
  buildDebrief,
} = require('../services/scenarios');
const { emitLeaderboardUpdate } = require('../sockets/socketHandler');

const router = express.Router();

const scenarioIdSchema = /^[a-z0-9_]{3,64}$/;

const attemptParams = Joi.object({
  id: Joi.string().uuid({ version: ['uuidv4'] }).required(),
});

const startSchema = Joi.object({
  scenarioId: Joi.string().pattern(scenarioIdSchema).required(),
});

const listQuery = Joi.object({
  status: Joi.string().valid('active', 'completed', 'paused').optional(),
});

const stepSchema = Joi.object({
  step: Joi.string().valid(...RESPONSE_STEPS).required(),
  selectedActionIds: Joi.array()
    .items(Joi.string().pattern(/^[A-Za-z0-9_-]{2,40}$/))
    .min(1)
    .max(12)
    .unique()
    .required(),
});

const hintSchema = Joi.object({
  step: Joi.string().valid(...RESPONSE_STEPS).required(),
});

async function findOwnAttempt(req) {
  return ScenarioAttempt.findOne({
    where: { id: req.params.id, userId: req.user.id },
  });
}

function startTimeMs(attempt) {
  const value = new Date(attempt.startTime).getTime();
  return Number.isNaN(value) ? Date.now() : value;
}

// POST /api/incidents — start or resume an active attempt
router.post(
  '/',
  validateRequest({ body: startSchema }),
  async (req, res, next) => {
    try {
      const { scenarioId } = req.body;
      const scenario = await Scenario.findById(scenarioId);
      if (!scenario || scenario.isPublished === false) {
        return res.status(404).json({ success: false, message: 'Scenario not found' });
      }
      if (Number(scenario.schemaVersion || 1) < 2) {
        return res.status(409).json({
          success: false,
          message: 'Scenario content must be upgraded to v2 before starting a drill',
        });
      }
      const activeAttempt = await ScenarioAttempt.findOne({
        where: { userId: req.user.id, scenarioId, status: 'active' },
      });
      if (activeAttempt) {
        return res.json({
          success: true,
          message: 'Active attempt already exists',
          data: { attempt: activeAttempt },
        });
      }
      const attempt = await ScenarioAttempt.create({
        userId: req.user.id,
        scenarioId,
        status: 'active',
        currentStep: 'identification',
        maxScore: getMaxScore(scenario),
        stepResults: [],
        hintUsage: {},
      });
      return res.status(201).json({
        success: true,
        message: 'Incident started successfully',
        data: { attempt },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// GET /api/incidents — own attempts
router.get(
  '/',
  validateRequest({ query: listQuery }),
  async (req, res, next) => {
    try {
      const where = { userId: req.user.id };
      const { status } = req.validatedQuery || {};
      if (status) where.status = status;
      const attempts = await ScenarioAttempt.findAll({
        where,
        order: [['createdAt', 'DESC']],
      });
      res.json({
        success: true,
        data: { attempts, count: attempts.length },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/incidents/:id — own attempt with sanitized scenario, paid hints and debrief
router.get(
  '/:id',
  validateRequest({ params: attemptParams }),
  async (req, res, next) => {
    try {
      const attempt = await findOwnAttempt(req);
      if (!attempt) {
        return res.status(404).json({ success: false, message: 'Incident attempt not found' });
      }
      const scenario = await Scenario.findById(attempt.scenarioId);
      if (!scenario) {
        return res.status(404).json({ success: false, message: 'Scenario not found' });
      }
      return res.json({
        success: true,
        data: {
          attempt,
          scenario: toPublicScenario(scenario),
          hintsRevealed: getRevealedHints(scenario, attempt.hintUsage),
          debrief: attempt.status === 'completed' ? buildDebrief(scenario, attempt) : null,
        },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// POST /api/incidents/:id/step — submit actions for the current step; server grades
router.post(
  '/:id/step',
  validateRequest({ params: attemptParams, body: stepSchema }),
  async (req, res, next) => {
    try {
      const { step, selectedActionIds } = req.body;
      const attempt = await findOwnAttempt(req);
      if (!attempt) {
        return res.status(404).json({ success: false, message: 'Incident attempt not found' });
      }
      if (attempt.status === 'completed') {
        return res.status(400).json({ success: false, message: 'Incident attempt already completed' });
      }
      if (attempt.currentStep !== step) {
        return res.status(409).json({
          success: false,
          message: `Step out of order. Current step is '${attempt.currentStep}'`,
        });
      }
      const scenario = await Scenario.findById(attempt.scenarioId);
      if (!scenario) {
        return res.status(404).json({ success: false, message: 'Scenario not found' });
      }
      const existingResults = Array.isArray(attempt.stepResults) ? attempt.stepResults : [];
      if (existingResults.some((result) => result.step === step)) {
        return res.status(409).json({ success: false, message: 'This step has already been graded' });
      }

      let result;
      try {
        result = gradeStep({ scenario, step, selectedActionIds });
      } catch (gradingError) {
        if (gradingError.statusCode === 400) {
          return res.status(400).json({ success: false, message: gradingError.message });
        }
        return next(gradingError);
      }

      const updatedStepResults = [...existingResults, result];
      const nextStep = getNextStep(step);
      const hintsUsed = Number(attempt.hintsUsed) || 0;
      let updateData = { stepResults: updatedStepResults };

      if (nextStep) {
        const calculated = computeAttemptScore({
          scenario,
          stepResults: updatedStepResults,
          hintsUsed,
          speedBonus: 0,
        });
        updateData = {
          ...updateData,
          currentStep: nextStep,
          score: calculated.score,
          maxScore: calculated.maxScore,
          speedBonus: 0,
        };
      } else {
        const timeTaken = Math.max(0, Math.floor((Date.now() - startTimeMs(attempt)) / 1000));
        const speedBonus = computeSpeedBonus(scenario, timeTaken);
        const calculated = computeAttemptScore({
          scenario,
          stepResults: updatedStepResults,
          hintsUsed,
          speedBonus,
        });
        updateData = {
          ...updateData,
          status: 'completed',
          endTime: new Date(),
          timeTaken,
          speedBonus,
          score: calculated.score,
          maxScore: calculated.maxScore,
        };
      }

      await attempt.update(updateData);
      if (!nextStep) {
        emitLeaderboardUpdate(req.app.get('io'), { scenarioId: attempt.scenarioId });
      }

      return res.json({
        success: true,
        message: nextStep ? 'Step graded successfully' : 'Incident response completed',
        data: {
          attempt,
          result,
          nextStep: nextStep || null,
        },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// POST /api/incidents/:id/hint — reveal only the next hint for the current step
router.post(
  '/:id/hint',
  validateRequest({ params: attemptParams, body: hintSchema }),
  async (req, res, next) => {
    try {
      const { step } = req.body;
      const attempt = await findOwnAttempt(req);
      if (!attempt) {
        return res.status(404).json({ success: false, message: 'Incident attempt not found' });
      }
      if (attempt.status === 'completed') {
        return res.status(400).json({ success: false, message: 'Incident attempt already completed' });
      }
      if (attempt.currentStep !== step) {
        return res.status(409).json({
          success: false,
          message: 'Hints are only available for the current step',
        });
      }
      const scenario = await Scenario.findById(attempt.scenarioId);
      if (!scenario) {
        return res.status(404).json({ success: false, message: 'Scenario not found' });
      }
      const stepConfig = getStepConfig(scenario, step);
      const hints = Array.isArray(stepConfig && stepConfig.hints) ? stepConfig.hints : [];
      const usage = (attempt.hintUsage && typeof attempt.hintUsage === 'object')
        ? { ...attempt.hintUsage }
        : {};
      const used = Number(usage[step]) || 0;
      if (used >= hints.length) {
        return res.status(400).json({
          success: false,
          message: 'No more hints available for this step',
        });
      }

      const penalty = getScoring(scenario).penaltyPerHint;
      usage[step] = used + 1;
      const hintsUsed = (Number(attempt.hintsUsed) || 0) + 1;
      const calculated = computeAttemptScore({
        scenario,
        stepResults: attempt.stepResults,
        hintsUsed,
        speedBonus: 0,
      });
      await attempt.update({
        hintUsage: usage,
        hintsUsed,
        score: calculated.score,
        maxScore: calculated.maxScore,
      });

      return res.json({
        success: true,
        message: 'Hint revealed',
        data: {
          attempt,
          hint: hints[used],
          hintsRemaining: hints.length - used - 1,
          penalty,
        },
      });
    } catch (error) {
      return next(error);
    }
  }
);

module.exports = router;
