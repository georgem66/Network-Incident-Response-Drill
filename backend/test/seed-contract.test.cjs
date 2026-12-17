const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const Scenario = require('../models/Scenario');
const ScenarioAttempt = require('../models/ScenarioAttempt');
const User = require('../models/User');

function loadSeed() {
  const collections = {};
  const inserted = {};
  const collectionFor = (name) => {
    if (!collections[name]) {
      collections[name] = {
        insertMany(docs) { inserted[name] = docs; },
        createIndex() {},
        deleteMany() {},
      };
    }
    return collections[name];
  };
  const db = {
    getSiblingDB: () => db,
    createCollection: (name) => collectionFor(name),
    print: () => {},
  };
  for (const name of ['scenarios', 'incidents', 'logs', 'network_traffic', 'alerts']) {
    db[name] = collectionFor(name);
  }
  const source = fs.readFileSync(path.resolve(__dirname, '../database/mongo-init.js'), 'utf8');
  vm.runInNewContext(source, { db, print() {}, Date });
  return inserted;
}

test('mongo-init.js seeds v2 scenarios that pass the Mongoose Scenario schema', () => {
  const inserted = loadSeed();
  const scenarios = inserted.scenarios;
  assert.equal(scenarios.length, 5);
  assert.deepEqual(
    Array.from(scenarios, (scenario) => scenario._id).sort(),
    ['ai_agent_outage_accident', 'ai_assistant_prompt_injection', 'brute_force_ssh', 'phishing_campaign', 'sql_injection_attack']
  );
  for (const raw of scenarios) {
    assert.equal(raw.schemaVersion, 2);
    const doc = new Scenario(raw);
    const error = doc.validateSync();
    assert.equal(error, undefined, `${raw._id} failed validation: ${error?.message}`);
    assert.ok(doc.evidence.length >= 6, `${raw._id} has evidence artifacts`);
    assert.ok(doc.learningObjectives.length > 0);
    assert.ok(doc.attackVector.type);
    assert.ok(doc.indicatorsOfCompromise !== undefined);
    assert.ok(Number.isFinite(doc.estimatedCompletionTime));
    assert.ok(['beginner', 'intermediate', 'advanced'].includes(doc.difficultyLevel));
    assert.deepEqual(
      Object.keys(doc.responseSteps.toObject()).sort(),
      ['containment', 'eradication', 'identification', 'lessonsLearned', 'recovery']
    );
    for (const key of ['identification', 'containment', 'eradication', 'recovery', 'lessonsLearned']) {
      const step = doc.responseSteps[key];
      assert.ok(step.objective.length > 0, `${raw._id}.${key} has an objective`);
      assert.ok(step.hints.length > 0, `${raw._id}.${key} has hints`);
      assert.ok(step.actions.length >= 5, `${raw._id}.${key} has action options`);
      assert.ok(step.correctActionIds.length >= 2, `${raw._id}.${key} has correct answers`);
      assert.ok(step.explanation.length > 0, `${raw._id}.${key} has an explanation`);
    }
  }
});

test('Scenario model rejects content whose correct ids are not options', async () => {
  const inserted = loadSeed();
  const raw = JSON.parse(JSON.stringify(inserted.scenarios[0]));
  raw.responseSteps.identification.correctActionIds = ['not-an-option'];
  await assert.rejects(
    () => new Scenario(raw).validate(),
    /unknown id 'not-an-option'/
  );
});

test('ScenarioAttempt includes grading columns and is associated with User', () => {
  const association = ScenarioAttempt.associations.user;
  assert.ok(association, 'ScenarioAttempt.belongsTo(User, { as: "user" }) is registered');
  assert.equal(association.target, User);
  assert.equal(association.as, 'user');
  assert.equal(association.foreignKey, 'userId');
  assert.ok(User.associations.attempts);
  assert.ok(ScenarioAttempt.rawAttributes.stepResults);
  assert.ok(ScenarioAttempt.rawAttributes.hintUsage);
  assert.ok(ScenarioAttempt.rawAttributes.speedBonus);
  assert.ok(User.rawAttributes.failedLoginAttempts);
  assert.ok(User.rawAttributes.lockedUntil);
});
