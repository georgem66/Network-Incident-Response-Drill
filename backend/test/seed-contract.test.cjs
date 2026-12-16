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

test('mongo-init.js seeds scenarios that match the Mongoose Scenario schema', () => {
  const inserted = loadSeed();
  const scenarios = inserted.scenarios;
  assert.equal(scenarios.length, 3);
  assert.deepEqual(
    Array.from(scenarios, (scenario) => scenario._id).sort(),
    ['brute_force_ssh', 'phishing_campaign', 'sql_injection_attack']
  );
  for (const raw of scenarios) {
    const doc = new Scenario(raw);
    const error = doc.validateSync();
    assert.equal(error, undefined, `${raw._id} failed validation: ${error?.message}`);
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
      assert.ok(doc.responseSteps[key].tasks.length > 0, `${raw._id}.${key} has tasks`);
      assert.ok(doc.responseSteps[key].hints.length > 0, `${raw._id}.${key} has hints`);
    }
  }
});

test('ScenarioAttempt is associated with User so leaderboard includes work', () => {
  const association = ScenarioAttempt.associations.user;
  assert.ok(association, 'ScenarioAttempt.belongsTo(User, { as: "user" }) is registered');
  assert.equal(association.target, User);
  assert.equal(association.as, 'user');
  assert.equal(association.foreignKey, 'userId');
  assert.ok(User.associations.attempts);
});
