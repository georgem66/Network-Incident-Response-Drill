const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {
  toPublicScenario,
  toAuthorScenario,
  getRevealedHints,
  buildDebrief,
  validateScenarioContent,
} = require('../services/scenarios');
const { RESPONSE_STEPS, STEP_FIELDS, gradeStep, computeAttemptScore } = require('../services/grading');

function loadSeedDocs() {
  const docs = [];
  const collection = () => ({
    insertMany(inserted) { docs.push(...inserted); },
    createIndex() {},
    deleteMany() {},
  });
  const db = { getSiblingDB: () => db, createCollection() {}, print() {} };
  for (const name of ['scenarios', 'incidents', 'logs', 'network_traffic', 'alerts']) {
    db[name] = collection();
  }
  const source = fs.readFileSync(path.resolve(__dirname, '../database/mongo-init.js'), 'utf8');
  vm.runInNewContext(source, { db, Date, print() {} });
  return JSON.parse(JSON.stringify(docs));
}

const seedDocs = loadSeedDocs();
const seed = seedDocs.find((doc) => doc._id === 'sql_injection_attack');

test('seed defines five complete v2 scenarios, including AI incidents', () => {
  assert.equal(seedDocs.length, 5);
  assert.deepEqual(seedDocs.map((doc) => doc._id).sort(), ['ai_agent_outage_accident', 'ai_assistant_prompt_injection', 'brute_force_ssh', 'phishing_campaign', 'sql_injection_attack']);
  const categories = seedDocs.map((doc) => doc.category);
  assert.ok(categories.includes('ai_application_attack'), 'prompt injection scenario exists');
  assert.ok(categories.includes('ai_agent_accident'), 'AI agent accident scenario exists');
  for (const doc of seedDocs) {
    assert.equal(doc.schemaVersion, 2);
    assert.equal(doc.isPublished, true);
    assert.equal(validateScenarioContent(doc).length, 0, `${doc._id} content is valid`);
    assert.ok(doc.evidence.length >= 6, `${doc._id} has evidence`);
    const evidenceIds = new Set(doc.evidence.map((item) => item.id));
    assert.equal(evidenceIds.size, doc.evidence.length, `${doc._id} evidence ids are unique`);
    for (const step of RESPONSE_STEPS) {
      const config = doc.responseSteps[STEP_FIELDS[step]];
      assert.ok(config.actions.length >= 5, `${doc._id}.${step} has options`);
      assert.ok(config.correctActionIds.length >= 2, `${doc._id}.${step} has multiple correct actions`);
      assert.equal(new Set(config.actions.map((action) => action.id)).size, config.actions.length);
    }
    // Full-correct run is a perfect score with no hints.
    const perfect = RESPONSE_STEPS.reduce((sum, step) => {
      const { earned } = gradeStep({
        scenario: doc,
        step,
        selectedActionIds: doc.responseSteps[STEP_FIELDS[step]].correctActionIds,
      });
      return sum + earned;
    }, 0);
    const totals = computeAttemptScore({ scenario: doc, stepResults: RESPONSE_STEPS.map(() => ({ earned: 16 })), hintsUsed: 0, speedBonus: 20 });
    assert.equal(perfect, 80);
    assert.equal(totals.score, 100);
  }
});

test('toPublicScenario strips answer keys, hints, explanations and IOCs', () => {
  const publicScenario = toPublicScenario(seed);
  const serialized = JSON.stringify(publicScenario);
  assert.equal(publicScenario._id, 'sql_injection_attack');
  assert.equal(publicScenario.evidence.length, 6);
  assert.equal(publicScenario.indicatorsOfCompromise, undefined);
  assert.equal(serialized.includes('correctActionIds'), false);
  assert.equal(serialized.includes('hints'), false);
  assert.equal(serialized.includes('explanation'), false);
  assert.equal(serialized.includes('indicatorsOfCompromise'), false);
  assert.equal(serialized.includes('sqli-id-1'), true); // action option is public
  assert.equal(publicScenario.responseSteps.identification.hintCount, 2);
  assert.equal(publicScenario.responseSteps.identification.actions.length, 6);
  assert.deepEqual(Object.keys(publicScenario.responseSteps.identification).sort(), ['actions', 'hintCount', 'objective']);
  assert.equal(publicScenario.scoringCriteria.maxScore, 100);
});

test('summaryOnly scenario omits evidence details', () => {
  const summary = toPublicScenario(seed, { summaryOnly: true });
  assert.equal(summary.evidence, undefined);
  assert.equal(summary.responseSteps, undefined);
  assert.equal(summary.title, seed.title);
});

test('toAuthorScenario includes hidden answer data for instructors', () => {
  const authored = toAuthorScenario(seed);
  assert.deepEqual(authored.authoring.responseSteps.identification.correctActionIds, ['sqli-id-1', 'sqli-id-2', 'sqli-id-3']);
  assert.equal(authored.authoring.responseSteps.identification.hints.length, 2);
  assert.ok(authored.authoring.indicatorsOfCompromise.ipAddresses.length > 0);
});

test('getRevealedHints only returns hints already paid for', () => {
  const revealed = getRevealedHints(seed, { identification: 1, containment: 99 });
  assert.equal(revealed.identification.length, 1);
  assert.equal(revealed.identification[0], seed.responseSteps.identification.hints[0]);
  assert.equal(revealed.containment.length, 2); // capped at available hints
  assert.equal(revealed.recovery.length, 0);
  assert.equal(JSON.stringify(getRevealedHints(seed, {})).includes(seed.responseSteps.identification.hints[1]), false);
});

test('buildDebrief reveals IOCs and graded steps only', () => {
  const stepResult = gradeStep({ scenario: seed, step: 'identification', selectedActionIds: ['sqli-id-1', 'sqli-id-2'] });
  const debrief = buildDebrief(seed, { stepResults: [stepResult] });
  assert.ok(debrief.indicatorsOfCompromise.ipAddresses.includes('192.168.1.100'));
  assert.equal(debrief.steps.length, 1);
  assert.equal(debrief.steps[0].explanation, stepResult.explanation);
  assert.deepEqual(debrief.steps[0].missed, ['sqli-id-3']);
});

test('validateScenarioContent reports concrete problems', () => {
  const broken = JSON.parse(JSON.stringify(seed));
  delete broken.responseSteps.containment;
  broken.responseSteps.identification.correctActionIds = ['sqli-id-1', 'missing-id'];
  broken.responseSteps.eradication.correctActionIds = broken.responseSteps.eradication.actions.map((a) => a.id);
  const problems = validateScenarioContent(broken);
  assert.ok(problems.some((problem) => problem.includes('responseSteps.containment is missing')));
  assert.ok(problems.some((problem) => problem.includes("unknown id 'missing-id'")));
  assert.ok(problems.some((problem) => problem.includes('leave at least one incorrect option')));
});
