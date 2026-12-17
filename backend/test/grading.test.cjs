const test = require('node:test');
const assert = require('node:assert/strict');
const {
  RESPONSE_STEPS,
  getScoring,
  getMaxScore,
  gradeStep,
  computeSpeedBonus,
  computeAttemptScore,
  getNextStep,
} = require('../services/grading');

function scenarioWithStep(overrides = {}) {
  const step = {
    objective: 'Find the problem',
    hints: ['hint one', 'hint two'],
    actions: [
      { id: 'a1', label: 'Correct action one' },
      { id: 'a2', label: 'Correct action two' },
      { id: 'a3', label: 'Correct action three' },
      { id: 'b1', label: 'Wrong action one' },
      { id: 'b2', label: 'Wrong action two' },
    ],
    correctActionIds: ['a1', 'a2', 'a3'],
    explanation: 'This is why those actions were correct.',
    ...overrides,
  };
  const steps = {};
  for (const key of ['identification', 'containment', 'eradication', 'recovery', 'lessonsLearned']) {
    steps[key] = step;
  }
  return {
    estimatedCompletionTime: 45,
    scoringCriteria: { stepPoints: 16, penaltyPerHint: 2, speedBonus: 20 },
    responseSteps: steps,
  };
}

test('RESPONSE_STEPS keeps the five phases in order', () => {
  assert.deepEqual(RESPONSE_STEPS, ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned']);
  assert.equal(getNextStep('identification'), 'containment');
  assert.equal(getNextStep('lessons_learned'), null);
  assert.equal(getNextStep('unknown'), null);
});

test('default scoring totals 100 points', () => {
  const scenario = scenarioWithStep();
  assert.deepEqual(getScoring(scenario), { stepPoints: 16, penaltyPerHint: 2, speedBonus: 20 });
  assert.equal(getMaxScore(scenario), 100);
  assert.equal(getMaxScore({}), 100); // defaults: 5*16 + 20
});

test('gradeStep awards full points when every correct action is selected', () => {
  const result = gradeStep({
    scenario: scenarioWithStep(),
    step: 'identification',
    selectedActionIds: ['a1', 'a2', 'a3'],
  });
  assert.equal(result.earned, 16);
  assert.equal(result.max, 16);
  assert.deepEqual(result.missed, []);
  assert.deepEqual(result.wrongSelected, []);
  assert.deepEqual(result.correctActionIds, ['a1', 'a2', 'a3']);
  assert.equal(result.explanation, 'This is why those actions were correct.');
  assert.equal(result.selectedActions.every((action) => action.correct), true);
});

test('gradeStep scales by correct selections and penalises wrong ones', () => {
  const scenario = scenarioWithStep();
  // 2 of 3 correct, no wrong: round(16 * 2/3) = 11
  const partial = gradeStep({ scenario, step: 'identification', selectedActionIds: ['a1', 'a2'] });
  assert.equal(partial.earned, 11);
  assert.deepEqual(partial.missed, ['a3']);

  // 3 correct + 1 wrong: (3 - 0.5) / 3 * 16 = 13.33 -> 13
  const withWrong = gradeStep({ scenario, step: 'identification', selectedActionIds: ['a1', 'a2', 'a3', 'b1'] });
  assert.equal(withWrong.earned, 13);
  assert.deepEqual(withWrong.wrongSelected, ['b1']);

  // 1 correct + 2 wrong: (1 - 1) / 3 = 0
  const cancelled = gradeStep({ scenario, step: 'identification', selectedActionIds: ['a1', 'b1', 'b2'] });
  assert.equal(cancelled.earned, 0);

  // Only wrong answers: clamped to 0
  const wrongOnly = gradeStep({ scenario, step: 'identification', selectedActionIds: ['b1'] });
  assert.equal(wrongOnly.earned, 0);
});

test('gradeStep rejects unknown action ids with status 400', () => {
  assert.throws(
    () => gradeStep({ scenario: scenarioWithStep(), step: 'identification', selectedActionIds: ['nope'] }),
    (error) => error.statusCode === 400 && /Unknown action id/.test(error.message)
  );
});

test('computeSpeedBonus gives full, half or zero bonus around the par time', () => {
  const scenario = scenarioWithStep(); // par 45 min = 2700 s
  assert.equal(computeSpeedBonus(scenario, 2700), 20);
  assert.equal(computeSpeedBonus(scenario, 2701), 10);
  assert.equal(computeSpeedBonus(scenario, 4050), 10);
  assert.equal(computeSpeedBonus(scenario, 4051), 0);
  assert.equal(computeSpeedBonus({ estimatedCompletionTime: 45, scoringCriteria: { speedBonus: 0 } }, 60), 0);
  assert.equal(computeSpeedBonus({ estimatedCompletionTime: 0 }, 60), 0);
});

test('computeAttemptScore matches the worked example', () => {
  const scenario = scenarioWithStep();
  const stepResults = [14, 16, 12, 16, 14].map((earned) => ({ earned }));
  const result = computeAttemptScore({
    scenario,
    stepResults,
    hintsUsed: 1,
    speedBonus: 20,
  });
  assert.equal(result.stepTotal, 72);
  assert.equal(result.hintPenalties, 2);
  assert.equal(result.score, 90);
  assert.equal(result.maxScore, 100);
});

test('computeAttemptScore never drops below zero or exceeds maxScore', () => {
  const scenario = scenarioWithStep();
  const low = computeAttemptScore({ scenario, stepResults: [], hintsUsed: 10, speedBonus: 0 });
  assert.equal(low.score, 0);
  const high = computeAttemptScore({
    scenario,
    stepResults: [16, 16, 16, 16, 16].map((earned) => ({ earned })),
    hintsUsed: 0,
    speedBonus: 20,
  });
  assert.equal(high.score, 100);
});
