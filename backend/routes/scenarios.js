const express = require('express');
const Joi = require('joi');
const Scenario = require('../models/Scenario');
const ScenarioAttempt = require('../models/ScenarioAttempt');
const { requireRole } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { RESPONSE_STEPS, STEP_FIELDS, DEFAULT_SCORING } = require('../services/grading');
const {
  toPublicScenario,
  toAuthorScenario,
  validateScenarioContent,
} = require('../services/scenarios');

const router = express.Router();

const SCENARIO_ID_PATTERN = /^[a-z0-9_]{3,64}$/;
const SEVERITIES = ['low', 'medium', 'high', 'critical'];
const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];

const idParam = Joi.object({
  id: Joi.string().pattern(SCENARIO_ID_PATTERN).required(),
});

const listQuery = Joi.object({
  severity: Joi.string().valid(...SEVERITIES).optional(),
  difficulty: Joi.string().valid(...DIFFICULTIES).optional(),
  category: Joi.string().pattern(/^[a-z0-9_]{2,50}$/).optional(),
  includeUnpublished: Joi.boolean().optional(),
});

const stringList = (max) => Joi.array().items(Joi.string().trim().min(1).max(300)).max(max);

const stepSchema = Joi.object({
  objective: Joi.string().trim().min(5).max(500).required(),
  hints: Joi.array().items(Joi.string().trim().min(5).max(500)).min(1).max(5).required(),
  actions: Joi.array().items(Joi.object({
    id: Joi.string().pattern(/^[A-Za-z0-9_-]{2,40}$/).required(),
    label: Joi.string().trim().min(5).max(300).required(),
  })).min(3).max(10).required(),
  correctActionIds: Joi.array().items(Joi.string().pattern(/^[A-Za-z0-9_-]{2,40}$/)).min(1).max(9).required(),
  explanation: Joi.string().trim().min(10).max(2000).required(),
});

const baseScenarioFields = {
  title: Joi.string().trim().min(5).max(150).required(),
  description: Joi.string().trim().min(20).max(2000).required(),
  severity: Joi.string().valid(...SEVERITIES).required(),
  category: Joi.string().pattern(/^[a-z0-9_]{2,50}$/).required(),
  learningObjectives: stringList(12).optional(),
  attackVector: Joi.object({
    type: Joi.string().trim().min(2).max(100).required(),
    target: Joi.string().trim().min(2).max(150).required(),
    method: Joi.string().trim().min(2).max(150).required(),
    initialAccess: Joi.date().iso().required(),
  }).required(),
  indicatorsOfCompromise: Joi.object({
    ipAddresses: stringList(50).optional(),
    suspiciousQueries: stringList(50).optional(),
    fileHashes: stringList(50).optional(),
    domains: stringList(50).optional(),
    userAgents: stringList(50).optional(),
  }).optional(),
  timeline: Joi.array().items(Joi.object({
    timestamp: Joi.date().iso().required(),
    event: Joi.string().trim().min(3).max(300).required(),
    source: Joi.string().trim().min(2).max(100).required(),
  })).max(30).optional(),
  networkTopology: Joi.object({
    segments: stringList(20).optional(),
    affectedHosts: stringList(30).optional(),
  }).optional(),
  evidence: Joi.array().items(Joi.object({
    id: Joi.string().pattern(/^[A-Za-z0-9_-]{2,40}$/).required(),
    type: Joi.string().valid('ids_alert', 'syslog', 'pcap', 'email', 'edr').required(),
    timestamp: Joi.date().iso().required(),
    source: Joi.string().trim().min(2).max(150).required(),
    severity: Joi.string().valid(...SEVERITIES).optional(),
    title: Joi.string().trim().min(3).max(200).required(),
    content: Joi.string().min(10).max(5000).required(),
  })).max(20).optional(),
  responseSteps: Joi.object({
    identification: stepSchema.required(),
    containment: stepSchema.required(),
    eradication: stepSchema.required(),
    recovery: stepSchema.required(),
    lessons_learned: stepSchema.required(),
  }).required(),
  scoringCriteria: Joi.object({
    stepPoints: Joi.number().integer().min(1).max(100).optional(),
    penaltyPerHint: Joi.number().min(0).max(20).optional(),
    speedBonus: Joi.number().integer().min(0).max(100).optional(),
  }).optional(),
  estimatedCompletionTime: Joi.number().integer().min(5).max(480).required(),
  difficultyLevel: Joi.string().valid(...DIFFICULTIES).required(),
  isPublished: Joi.boolean().optional(),
};

const createSchema = Joi.object({
  _id: Joi.string().pattern(SCENARIO_ID_PATTERN).optional(),
  ...baseScenarioFields,
});

const updateSchema = Joi.object(baseScenarioFields);

const publishSchema = Joi.object({
  isPublished: Joi.boolean().required(),
});

function slugify(title) {
  const slug = String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return slug.length >= 3 ? slug : `scenario_${Date.now()}`;
}

function buildScenarioDocument(input) {
  const steps = {};
  for (const step of RESPONSE_STEPS) {
    const config = input.responseSteps[step];
    steps[STEP_FIELDS[step]] = {
      objective: config.objective,
      hints: config.hints,
      actions: config.actions,
      correctActionIds: config.correctActionIds,
      explanation: config.explanation,
    };
  }
  return {
    title: input.title,
    description: input.description,
    severity: input.severity,
    category: input.category,
    learningObjectives: input.learningObjectives || [],
    attackVector: {
      type: input.attackVector.type,
      target: input.attackVector.target,
      method: input.attackVector.method,
      initialAccess: new Date(input.attackVector.initialAccess),
    },
    indicatorsOfCompromise: {
      ipAddresses: [],
      suspiciousQueries: [],
      fileHashes: [],
      domains: [],
      userAgents: [],
      ...(input.indicatorsOfCompromise || {}),
    },
    timeline: (input.timeline || []).map((item) => ({
      timestamp: new Date(item.timestamp),
      event: item.event,
      source: item.source,
    })),
    networkTopology: {
      segments: [],
      affectedHosts: [],
      ...(input.networkTopology || {}),
    },
    evidence: (input.evidence || []).map((item) => ({
      ...item,
      timestamp: new Date(item.timestamp),
    })),
    responseSteps: steps,
    scoringCriteria: {
      stepPoints: DEFAULT_SCORING.stepPoints,
      penaltyPerHint: DEFAULT_SCORING.penaltyPerHint,
      speedBonus: DEFAULT_SCORING.speedBonus,
      ...(input.scoringCriteria || {}),
    },
    estimatedCompletionTime: input.estimatedCompletionTime,
    difficultyLevel: input.difficultyLevel,
    schemaVersion: 2,
    isPublished: input.isPublished !== false,
  };
}

function contentError(res, problems) {
  return res.status(400).json({
    success: false,
    message: 'Validation error',
    errors: problems.map((problem) => ({ field: 'scenario', message: problem })),
  });
}

const canAuthor = (user) => user && ['instructor', 'admin'].includes(user.role);

// GET /api/scenarios
router.get(
  '/',
  validateRequest({ query: listQuery }),
  async (req, res, next) => {
    try {
      const query = req.validatedQuery || {};
      const filter = {};
      if (query.severity) filter.severity = query.severity;
      if (query.difficulty) filter.difficultyLevel = query.difficulty;
      if (query.category) filter.category = query.category;
      const showAll = query.includeUnpublished === true && canAuthor(req.user);
      if (!showAll) filter.isPublished = true;

      const scenarios = await Scenario.find(filter).sort({ createdAt: -1 });
      res.json({
        success: true,
        data: {
          scenarios: scenarios.map((scenario) => toPublicScenario(scenario, { summaryOnly: true })),
          count: scenarios.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/scenarios/:id
router.get(
  '/:id',
  validateRequest({ params: idParam }),
  async (req, res, next) => {
    try {
      const scenario = await Scenario.findById(req.params.id);
      if (!scenario || (scenario.isPublished === false && !canAuthor(req.user))) {
        return res.status(404).json({ success: false, message: 'Scenario not found' });
      }
      return res.json({
        success: true,
        data: { scenario: toPublicScenario(scenario) },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// POST /api/scenarios — authoring (instructor/admin)
router.post(
  '/',
  requireRole(['instructor', 'admin']),
  validateRequest({ body: createSchema }),
  async (req, res, next) => {
    try {
      const id = req.body._id || slugify(req.body.title);
      const existing = await Scenario.findById(id);
      if (existing) {
        return res.status(409).json({ success: false, message: 'Scenario id already exists' });
      }
      const document = { _id: id, ...buildScenarioDocument(req.body) };
      const problems = validateScenarioContent(document);
      if (problems.length > 0) return contentError(res, problems);
      const created = await Scenario.create(document);
      return res.status(201).json({
        success: true,
        message: 'Scenario created',
        data: { scenario: toAuthorScenario(created) },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// PUT /api/scenarios/:id — authoring (instructor/admin)
router.put(
  '/:id',
  requireRole(['instructor', 'admin']),
  validateRequest({ params: idParam, body: updateSchema }),
  async (req, res, next) => {
    try {
      const scenario = await Scenario.findById(req.params.id);
      if (!scenario) {
        return res.status(404).json({ success: false, message: 'Scenario not found' });
      }
      const document = buildScenarioDocument(req.body);
      const problems = validateScenarioContent(document);
      if (problems.length > 0) return contentError(res, problems);
      scenario.set(document);
      await scenario.save();
      return res.json({
        success: true,
        message: 'Scenario updated',
        data: { scenario: toAuthorScenario(scenario) },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// PATCH /api/scenarios/:id/publish — instructor/admin
router.patch(
  '/:id/publish',
  requireRole(['instructor', 'admin']),
  validateRequest({ params: idParam, body: publishSchema }),
  async (req, res, next) => {
    try {
      const scenario = await Scenario.findById(req.params.id);
      if (!scenario) {
        return res.status(404).json({ success: false, message: 'Scenario not found' });
      }
      scenario.set({ isPublished: req.body.isPublished });
      await scenario.save();
      return res.json({
        success: true,
        message: req.body.isPublished ? 'Scenario published' : 'Scenario unpublished',
        data: { scenario: toAuthorScenario(scenario) },
      });
    } catch (error) {
      return next(error);
    }
  }
);

// DELETE /api/scenarios/:id — admin only
router.delete(
  '/:id',
  requireRole(['admin']),
  validateRequest({ params: idParam }),
  async (req, res, next) => {
    try {
      const scenario = await Scenario.findById(req.params.id);
      if (!scenario) {
        return res.status(404).json({ success: false, message: 'Scenario not found' });
      }
      const attempts = await ScenarioAttempt.count({ where: { scenarioId: req.params.id } });
      if (attempts > 0) {
        return res.status(409).json({
          success: false,
          message: 'Scenario has recorded attempts. Unpublish it instead of deleting it.',
        });
      }
      await Scenario.deleteOne({ _id: req.params.id });
      return res.json({ success: true, message: 'Scenario deleted' });
    } catch (error) {
      return next(error);
    }
  }
);

module.exports = router;
