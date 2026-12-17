// Scenario serialisation and content validation.
// Public responses never include answer keys, hints, explanations or IOCs.

const { RESPONSE_STEPS, STEP_FIELDS, getScoring } = require('./grading');

const toPlain = (doc) => {
  if (!doc) return null;
  if (typeof doc.toObject === 'function') return doc.toObject();
  return doc;
};

function publicStepConfig(stepConfig) {
  const config = stepConfig || {};
  const actions = Array.isArray(config.actions) ? config.actions : [];
  return {
    objective: config.objective || '',
    actions: actions.map((action) => ({ id: action.id, label: action.label })),
    hintCount: Array.isArray(config.hints) ? config.hints.length : 0,
  };
}

// Sanitized scenario for students and for scenario lists.
function toPublicScenario(doc, { summaryOnly = false } = {}) {
  const scenario = toPlain(doc);
  if (!scenario) return null;
  const scoring = getScoring(scenario);
  const responseSteps = {};
  for (const step of RESPONSE_STEPS) {
    responseSteps[step] = publicStepConfig(scenario.responseSteps && scenario.responseSteps[STEP_FIELDS[step]]);
  }
  const base = {
    _id: scenario._id,
    title: scenario.title,
    description: scenario.description,
    severity: scenario.severity,
    category: scenario.category,
    difficultyLevel: scenario.difficultyLevel,
    estimatedCompletionTime: scenario.estimatedCompletionTime,
    learningObjectives: scenario.learningObjectives || [],
    scoringCriteria: {
      stepPoints: scoring.stepPoints,
      penaltyPerHint: scoring.penaltyPerHint,
      speedBonus: scoring.speedBonus,
      maxScore: RESPONSE_STEPS.length * scoring.stepPoints + scoring.speedBonus,
    },
    isPublished: scenario.isPublished !== false,
    schemaVersion: scenario.schemaVersion || 1,
  };
  if (summaryOnly) {
    return base;
  }
  return {
    ...base,
    attackVector: scenario.attackVector
      ? {
          type: scenario.attackVector.type,
          target: scenario.attackVector.target,
          method: scenario.attackVector.method,
          initialAccess: scenario.attackVector.initialAccess,
        }
      : null,
    timeline: scenario.timeline || [],
    networkTopology: scenario.networkTopology || { segments: [], affectedHosts: [] },
    evidence: Array.isArray(scenario.evidence)
      ? scenario.evidence.map((item) => ({
          id: item.id,
          type: item.type,
          timestamp: item.timestamp,
          source: item.source,
          severity: item.severity,
          title: item.title,
          content: item.content,
        }))
      : [],
    responseSteps,
  };
}

// Full scenario for instructors/admins (includes answer keys).
function toAuthorScenario(doc) {
  const scenario = toPlain(doc);
  if (!scenario) return null;
  return {
    ...toPublicScenario(scenario, { summaryOnly: false }),
    authoring: {
      evidence: Array.isArray(scenario.evidence) ? scenario.evidence : [],
      indicatorsOfCompromise: scenario.indicatorsOfCompromise || {},
      responseSteps: RESPONSE_STEPS.reduce((acc, step) => {
        const config = (scenario.responseSteps && scenario.responseSteps[STEP_FIELDS[step]]) || {};
        acc[step] = {
          objective: config.objective || '',
          hints: Array.isArray(config.hints) ? config.hints : [],
          actions: Array.isArray(config.actions) ? config.actions : [],
          correctActionIds: Array.isArray(config.correctActionIds) ? config.correctActionIds : [],
          explanation: config.explanation || '',
        };
        return acc;
      }, {}),
    },
  };
}

// Only hints the student has already paid for are returned.
function getRevealedHints(doc, hintUsage) {
  const scenario = toPlain(doc);
  const usage = hintUsage || {};
  const revealed = {};
  for (const step of RESPONSE_STEPS) {
    const config = (scenario && scenario.responseSteps && scenario.responseSteps[STEP_FIELDS[step]]) || {};
    const hints = Array.isArray(config.hints) ? config.hints : [];
    const used = Math.max(0, Math.min(Number(usage[step]) || 0, hints.length));
    revealed[step] = hints.slice(0, used);
  }
  return revealed;
}

function buildDebrief(doc, attempt) {
  const scenario = toPlain(doc);
  const stepResults = Array.isArray(attempt && attempt.stepResults) ? attempt.stepResults : [];
  return {
    indicatorsOfCompromise: (scenario && scenario.indicatorsOfCompromise) || {},
    steps: stepResults.map((result) => ({
      step: result.step,
      earned: result.earned,
      max: result.max,
      explanation: result.explanation || '',
      selectedActions: result.selectedActions || [],
      correctActions: result.correctActions || [],
      missed: result.missed || [],
    })),
  };
}

// Validate scenario content (used by the Mongoose model and authoring API).
function validateScenarioContent(raw) {
  const problems = [];
  const scenario = toPlain(raw) || {};
  if (!scenario.title || typeof scenario.title !== 'string') problems.push('title is required');
  if (!scenario.description || typeof scenario.description !== 'string') problems.push('description is required');
  if (!['low', 'medium', 'high', 'critical'].includes(scenario.severity)) problems.push('severity is invalid');
  if (!['beginner', 'intermediate', 'advanced'].includes(scenario.difficultyLevel)) problems.push('difficultyLevel is invalid');
  if (!Number.isFinite(Number(scenario.estimatedCompletionTime)) || Number(scenario.estimatedCompletionTime) <= 0) {
    problems.push('estimatedCompletionTime must be a positive number of minutes');
  }
  const steps = scenario.responseSteps || {};
  for (const step of RESPONSE_STEPS) {
    const config = steps[STEP_FIELDS[step]];
    if (!config) {
      problems.push(`responseSteps.${step} is missing`);
      continue;
    }
    if (!config.objective || typeof config.objective !== 'string') {
      problems.push(`responseSteps.${step}.objective is required`);
    }
    if (!config.explanation || typeof config.explanation !== 'string') {
      problems.push(`responseSteps.${step}.explanation is required`);
    }
    if (!Array.isArray(config.hints) || config.hints.length === 0) {
      problems.push(`responseSteps.${step}.hints must contain at least one hint`);
    }
    const actions = Array.isArray(config.actions) ? config.actions : [];
    if (actions.length < 3) {
      problems.push(`responseSteps.${step}.actions must contain at least three options`);
    }
    const actionIds = new Set();
    for (const action of actions) {
      if (!action || !action.id || !action.label) {
        problems.push(`responseSteps.${step}.actions entries need id and label`);
        continue;
      }
      if (actionIds.has(action.id)) {
        problems.push(`responseSteps.${step}.actions has duplicate id '${action.id}'`);
      }
      actionIds.add(action.id);
    }
    const correct = Array.isArray(config.correctActionIds) ? config.correctActionIds : [];
    if (correct.length === 0) {
      problems.push(`responseSteps.${step}.correctActionIds must contain at least one action`);
    }
    for (const id of correct) {
      if (!actionIds.has(id)) {
        problems.push(`responseSteps.${step}.correctActionIds contains unknown id '${id}'`);
      }
    }
    if (correct.length === actions.length && actions.length > 0) {
      problems.push(`responseSteps.${step}.correctActionIds must leave at least one incorrect option`);
    }
  }
  return problems;
}

module.exports = {
  toPublicScenario,
  toAuthorScenario,
  getRevealedHints,
  buildDebrief,
  validateScenarioContent,
};
