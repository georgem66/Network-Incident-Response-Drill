// Server-side grading for incident response drills.
// All scoring is derived from stored scenario answer keys and attempt records.
// The client never sends a score.

const RESPONSE_STEPS = ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned'];

// MongoDB field names differ from API step names for lessons_learned.
const STEP_FIELDS = {
  identification: 'identification',
  containment: 'containment',
  eradication: 'eradication',
  recovery: 'recovery',
  lessons_learned: 'lessonsLearned',
};

const DEFAULT_SCORING = {
  stepPoints: 16,
  penaltyPerHint: 2,
  speedBonus: 20,
};

// A wrong selection cancels half of one correct selection.
const WRONG_ACTION_PENALTY = 0.5;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const toFiniteNumber = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

function getScoring(scenario) {
  const criteria = (scenario && scenario.scoringCriteria) || {};
  return {
    stepPoints: toFiniteNumber(criteria.stepPoints, DEFAULT_SCORING.stepPoints),
    penaltyPerHint: toFiniteNumber(criteria.penaltyPerHint, DEFAULT_SCORING.penaltyPerHint),
    speedBonus: toFiniteNumber(criteria.speedBonus, DEFAULT_SCORING.speedBonus),
  };
}

function getMaxScore(scenario) {
  const scoring = getScoring(scenario);
  return RESPONSE_STEPS.length * scoring.stepPoints + scoring.speedBonus;
}

function getStepConfig(scenario, step) {
  const field = STEP_FIELDS[step];
  if (!field || !scenario || !scenario.responseSteps) return null;
  return scenario.responseSteps[field] || null;
}

function getStepActions(scenario, step) {
  const config = getStepConfig(scenario, step);
  return Array.isArray(config && config.actions) ? config.actions : [];
}

// Grade one submitted response step. Throws on malformed scenario content.
function gradeStep({ scenario, step, selectedActionIds }) {
  const stepConfig = getStepConfig(scenario, step);
  if (!stepConfig) {
    throw new Error(`Scenario has no configuration for step '${step}'`);
  }
  const actions = Array.isArray(stepConfig.actions) ? stepConfig.actions : [];
  const actionById = new Map(actions.map((action) => [action.id, action]));
  const correctIds = (stepConfig.correctActionIds || []).filter((id) => actionById.has(id));
  if (correctIds.length === 0) {
    throw new Error(`Scenario step '${step}' has no valid correct actions`);
  }
  const selected = Array.isArray(selectedActionIds) ? selectedActionIds : [];
  const uniqueSelected = [...new Set(selected)];
  const unknown = uniqueSelected.filter((id) => !actionById.has(id));
  if (unknown.length > 0) {
    const error = new Error(`Unknown action id(s) for step '${step}': ${unknown.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const correctSet = new Set(correctIds);
  const selectedSet = new Set(uniqueSelected);
  const correctSelected = uniqueSelected.filter((id) => correctSet.has(id));
  const wrongSelected = uniqueSelected.filter((id) => !correctSet.has(id));
  const missed = correctIds.filter((id) => !selectedSet.has(id));

  const scoring = getScoring(scenario);
  const ratio = clamp(
    (correctSelected.length - WRONG_ACTION_PENALTY * wrongSelected.length) / correctIds.length,
    0,
    1
  );
  const earned = Math.round(scoring.stepPoints * ratio);

  const correctActions = correctIds.map((id) => ({ id, label: actionById.get(id).label }));
  const selectedActions = uniqueSelected.map((id) => ({
    id,
    label: actionById.get(id).label,
    correct: correctSet.has(id),
  }));

  return {
    step,
    selectedActionIds: uniqueSelected,
    correctActionIds: correctIds,
    correctActions,
    selectedActions,
    correctSelected,
    wrongSelected,
    missed,
    earned,
    max: scoring.stepPoints,
    explanation: stepConfig.explanation || '',
    submittedAt: new Date().toISOString(),
  };
}

// Speed bonus depends on the scenario's estimated completion time.
function computeSpeedBonus(scenario, timeTakenSeconds) {
  const scoring = getScoring(scenario);
  const parMinutes = toFiniteNumber(scenario && scenario.estimatedCompletionTime, 0);
  if (scoring.speedBonus <= 0 || parMinutes <= 0) return 0;
  const parSeconds = parMinutes * 60;
  if (timeTakenSeconds <= parSeconds) return scoring.speedBonus;
  if (timeTakenSeconds <= parSeconds * 1.5) return Math.round(scoring.speedBonus / 2);
  return 0;
}

function sumStepEarned(stepResults) {
  return (Array.isArray(stepResults) ? stepResults : []).reduce(
    (sum, result) => sum + toFiniteNumber(result && result.earned, 0),
    0
  );
}

// Score is always recomputed from stored data so it cannot drift.
function computeAttemptScore({ scenario, stepResults, hintsUsed, speedBonus }) {
  const scoring = getScoring(scenario);
  const stepTotal = sumStepEarned(stepResults);
  const hintPenalties = Math.max(0, toFiniteNumber(hintsUsed, 0)) * scoring.penaltyPerHint;
  const safeSpeedBonus = Math.max(0, toFiniteNumber(speedBonus, 0));
  const maxScore = getMaxScore(scenario);
  const score = clamp(Math.round(stepTotal - hintPenalties + safeSpeedBonus), 0, maxScore);
  return {
    score,
    maxScore,
    stepTotal,
    hintPenalties,
    speedBonus: safeSpeedBonus,
  };
}

function getNextStep(step) {
  const index = RESPONSE_STEPS.indexOf(step);
  if (index === -1) return null;
  return RESPONSE_STEPS[index + 1] || null;
}

function getStepIndex(step) {
  return RESPONSE_STEPS.indexOf(step);
}

module.exports = {
  RESPONSE_STEPS,
  STEP_FIELDS,
  DEFAULT_SCORING,
  WRONG_ACTION_PENALTY,
  getScoring,
  getMaxScore,
  getStepConfig,
  getStepActions,
  getNextStep,
  getStepIndex,
  gradeStep,
  computeSpeedBonus,
  computeAttemptScore,
};
