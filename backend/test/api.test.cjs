const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const bcrypt = require('bcrypt');
const request = require('supertest');
const { Op } = require('sequelize');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef';
process.env.CORS_ORIGIN = 'http://localhost:3000';

const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const ScenarioAttempt = require('../models/ScenarioAttempt');
const Scenario = require('../models/Scenario');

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
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../database/mongo-init.js'), 'utf8'), { db, Date, print() {} });
  return JSON.parse(JSON.stringify(docs));
}

const SEED = loadSeedDocs();
const SQLI = SEED.find((doc) => doc._id === 'sql_injection_attack');
const STEP_FIELDS = {
  identification: 'identification',
  containment: 'containment',
  eradication: 'eradication',
  recovery: 'recovery',
  lessons_learned: 'lessonsLearned',
};

let users;
let attempts;
let refreshTokens;
let scenarios;
let ioEvents;

function makeUser(data) {
  const user = {
    id: data.id || crypto.randomUUID(),
    username: data.username,
    email: data.email,
    passwordHash: data.passwordHash,
    firstName: data.firstName || null,
    lastName: data.lastName || null,
    role: data.role || 'student',
    avatarUrl: null,
    isActive: data.isActive !== false,
    lastLogin: null,
    failedLoginAttempts: 0,
    lockedUntil: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    async validatePassword(password) {
      return bcrypt.compare(password, this.passwordHash);
    },
    async update(values) {
      const next = { ...values };
      if (next.passwordHash !== undefined && !/^\$2[aby]\$/.test(next.passwordHash)) {
        next.passwordHash = bcrypt.hashSync(next.passwordHash, 4);
      }
      Object.assign(this, next);
      return this;
    },
    toJSON() {
      return {
        id: this.id,
        username: this.username,
        email: this.email,
        firstName: this.firstName,
        lastName: this.lastName,
        role: this.role,
        avatarUrl: this.avatarUrl,
        isActive: this.isActive,
        lastLogin: this.lastLogin,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
      };
    },
  };
  return user;
}

function makeScenarioDoc(raw) {
  const doc = JSON.parse(JSON.stringify(raw));
  doc.toObject = function toObject() { return this; };
  doc.set = function set(data) { Object.assign(this, data); return this; };
  doc.save = async function save() { return this; };
  return doc;
}

function makeAttempt(data) {
  return {
    id: data.id || crypto.randomUUID(),
    userId: data.userId,
    scenarioId: data.scenarioId,
    status: data.status || 'active',
    currentStep: data.currentStep || 'identification',
    startTime: data.startTime || new Date(),
    endTime: data.endTime || null,
    score: data.score || 0,
    maxScore: data.maxScore || 100,
    hintsUsed: data.hintsUsed || 0,
    timeTaken: data.timeTaken === undefined ? null : data.timeTaken,
    speedBonus: data.speedBonus || 0,
    stepResults: data.stepResults ? JSON.parse(JSON.stringify(data.stepResults)) : [],
    hintUsage: data.hintUsage ? { ...data.hintUsage } : {},
    createdAt: new Date(),
    updatedAt: new Date(),
    async update(values) {
      Object.assign(this, values);
      return this;
    },
  };
}

function matchesWhere(record, where = {}) {
  return Object.entries(where).every(([key, value]) => record[key] === value);
}

function seedUser({ username, role = 'student', password = 'CorrectHorse9!' }) {
  const user = makeUser({
    username,
    email: `${username}@example.com`,
    passwordHash: bcrypt.hashSync(password, 4),
    role,
  });
  users.push(user);
  return user;
}

function installFakes() {
  User.findOne = async ({ where }) => {
    if (where[Op.or]) {
      return users.find((user) => where[Op.or].some((condition) =>
        Object.entries(condition).every(([key, value]) => user[key] === value)
      )) || null;
    }
    return users.find((user) => matchesWhere(user, where)) || null;
  };
  User.findByPk = async (id) => users.find((user) => user.id === id) || null;
  User.create = async (data) => {
    if (users.some((user) => user.username === data.username || user.email === data.email)) {
      throw new Error('duplicate');
    }
    const user = makeUser({
      ...data,
      passwordHash: bcrypt.hashSync(data.passwordHash, 4),
    });
    users.push(user);
    return user;
  };
  User.findAll = async () => users;

  RefreshToken.create = async (data) => {
    const record = {
      id: crypto.randomUUID(),
      userId: data.userId,
      tokenHash: data.tokenHash,
      expiresAt: data.expiresAt,
      revokedAt: null,
      createdAt: new Date(),
      async update(values) { Object.assign(this, values); return this; },
    };
    refreshTokens.push(record);
    return record;
  };
  RefreshToken.findOne = async ({ where }) =>
    refreshTokens.find((record) => record.tokenHash === where.tokenHash) || null;
  RefreshToken.update = async (values, { where }) => {
    let count = 0;
    for (const record of refreshTokens) {
      const matchesUser = record.userId === where.userId;
      const matchesRevoked = where.revokedAt === null ? !record.revokedAt : true;
      if (matchesUser && matchesRevoked) {
        Object.assign(record, values);
        count += 1;
      }
    }
    return [count];
  };

  ScenarioAttempt.findOne = async ({ where }) =>
    attempts.find((attempt) => matchesWhere(attempt, where)) || null;
  ScenarioAttempt.create = async (data) => {
    const attempt = makeAttempt(data);
    attempts.push(attempt);
    return attempt;
  };
  ScenarioAttempt.findAll = async ({ where = {}, include, limit, order } = {}) => {
    let rows = attempts.filter((attempt) => matchesWhere(attempt, where));
    if (order && order.length > 0) {
      rows = [...rows].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
    if (limit) rows = rows.slice(0, limit);
    return rows.map((attempt) => {
      const copy = { ...attempt };
      delete copy.update;
      if (include && include.length > 0) {
        const owner = users.find((user) => user.id === attempt.userId);
        copy.user = owner ? {
          id: owner.id,
          username: owner.username,
          firstName: owner.firstName,
          lastName: owner.lastName,
          role: owner.role,
        } : null;
      }
      return copy;
    });
  };
  ScenarioAttempt.count = async ({ where = {} } = {}) =>
    attempts.filter((attempt) => matchesWhere(attempt, where)).length;

  Scenario.findById = async (id) => scenarios.find((scenario) => scenario._id === id) || null;
  Scenario.find = (filter = {}) => ({
    sort: async () => scenarios.filter((scenario) => matchesWhere(scenario, filter)),
  });
  Scenario.create = async (document) => {
    if (scenarios.some((scenario) => scenario._id === document._id)) {
      throw new Error('duplicate scenario id');
    }
    const created = makeScenarioDoc({ ...document, createdAt: new Date(), updatedAt: new Date() });
    scenarios.push(created);
    return created;
  };
  Scenario.deleteOne = async ({ _id }) => {
    const index = scenarios.findIndex((scenario) => scenario._id === _id);
    if (index >= 0) scenarios.splice(index, 1);
    return { deletedCount: index >= 0 ? 1 : 0 };
  };
}

installFakes();
const createApp = require('../app');
const app = createApp();
app.set('io', {
  to(room) {
    return {
      emit(event, payload) {
        ioEvents.push({ room, event, payload });
      },
    };
  },
});

test.beforeEach(() => {
  users = [];
  attempts = [];
  refreshTokens = [];
  scenarios = SEED.map(makeScenarioDoc);
  ioEvents = [];
});

async function csrfFor(agent) {
  const response = await agent.get('/api/auth/csrf');
  assert.equal(response.status, 200);
  return response.body.data.csrfToken;
}

async function postWithCsrf(agent, csrf, url, body) {
  return agent.post(url).set('X-CSRF-Token', csrf).send(body);
}

async function registerStudent(username, password = 'CorrectHorse9!') {
  const agent = request.agent(app);
  const csrf = await csrfFor(agent);
  const response = await postWithCsrf(agent, csrf, '/api/auth/register', {
    username,
    email: `${username}@example.com`,
    password,
    firstName: 'Test',
    lastName: 'Student',
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return { agent, csrf: response.body.data.csrfToken, user: response.body.data.user, response };
}

async function loginAgent(username, password = 'CorrectHorse9!') {
  const agent = request.agent(app);
  const csrf = await csrfFor(agent);
  const response = await postWithCsrf(agent, csrf, '/api/auth/login', { username, password });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return { agent, csrf: response.body.data.csrfToken, response };
}

function refreshCookieFrom(response) {
  const line = (response.headers['set-cookie'] || []).find((cookie) => cookie.startsWith('ir_refresh='));
  assert.ok(line, 'refresh cookie is set');
  return line.split(';')[0];
}

function authorPayload(doc, overrides = {}) {
  const step = (config) => ({
    objective: config.objective,
    hints: config.hints,
    actions: config.actions,
    correctActionIds: config.correctActionIds,
    explanation: config.explanation,
  });
  return {
    title: `${doc.title} (modified)`,
    description: doc.description,
    severity: doc.severity,
    category: doc.category,
    learningObjectives: doc.learningObjectives,
    attackVector: doc.attackVector,
    indicatorsOfCompromise: doc.indicatorsOfCompromise,
    timeline: doc.timeline,
    networkTopology: doc.networkTopology,
    evidence: doc.evidence,
    responseSteps: {
      identification: step(doc.responseSteps.identification),
      containment: step(doc.responseSteps.containment),
      eradication: step(doc.responseSteps.eradication),
      recovery: step(doc.responseSteps.recovery),
      lessons_learned: step(doc.responseSteps.lessonsLearned),
    },
    scoringCriteria: doc.scoringCriteria,
    estimatedCompletionTime: doc.estimatedCompletionTime,
    difficultyLevel: doc.difficultyLevel,
    ...overrides,
  };
}

test('blocks unauthenticated API access and CSRF-less mutations', async () => {
  const agent = request.agent(app);
  const response = await agent.get('/api/scenarios');
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'AUTH_REQUIRED');

  const csrf = await csrfFor(agent);
  const noCsrf = await agent.post('/api/auth/register').send({
    username: 'nocsrf',
    email: 'nocsrf@example.com',
    password: 'CorrectHorse9!',
  });
  assert.equal(noCsrf.status, 403);
  assert.match(noCsrf.body.message, /CSRF/);

  const wrongCsrf = await agent.post('/api/auth/register')
    .set('X-CSRF-Token', 'a'.repeat(64))
    .send({ username: 'nocsrf', email: 'nocsrf@example.com', password: 'CorrectHorse9!' });
  assert.equal(wrongCsrf.status, 403);

  const badOrigin = await agent.post('/api/auth/register')
    .set('X-CSRF-Token', csrf)
    .set('Origin', 'http://evil.example')
    .send({ username: 'nocsrf', email: 'nocsrf@example.com', password: 'CorrectHorse9!' });
  assert.equal(badOrigin.status, 403);
});

test('registers a student with a strong password and forces the student role', async () => {
  const agent = request.agent(app);
  let csrf = await csrfFor(agent);
  const weak = await postWithCsrf(agent, csrf, '/api/auth/register', {
    username: 'weakuser',
    email: 'weak@example.com',
    password: 'password123',
  });
  assert.equal(weak.status, 400);
  assert.ok(weak.body.errors.some((item) => /at least 10|uppercase|common/i.test(item.message)));

  const created = await postWithCsrf(agent, csrf, '/api/auth/register', {
    username: 'newstudent',
    email: 'newstudent@example.com',
    password: 'CorrectHorse9!',
    firstName: 'New',
    role: 'admin',
    isActive: false,
  });
  assert.equal(created.status, 201);
  csrf = created.body.data.csrfToken;
  assert.equal(created.body.data.user.role, 'student');
  assert.equal(created.body.data.user.isActive, true);
  assert.equal(users.find((user) => user.username === 'newstudent').role, 'student');
  assert.equal(created.body.data.user.passwordHash, undefined);
  assert.equal(created.body.data.user.failedLoginAttempts, undefined);

  const cookies = created.headers['set-cookie'];
  const access = cookies.find((line) => line.startsWith('ir_access='));
  const refresh = cookies.find((line) => line.startsWith('ir_refresh='));
  const csrfCookie = cookies.find((line) => line.startsWith('ir_csrf='));
  assert.match(access, /HttpOnly/);
  assert.match(refresh, /HttpOnly/);
  assert.equal(/HttpOnly/.test(csrfCookie), false);

  const me = await agent.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.username, 'newstudent');

  const duplicate = await postWithCsrf(agent, csrf, '/api/auth/register', {
    username: 'newstudent',
    email: 'other@example.com',
    password: 'CorrectHorse9!',
  });
  assert.equal(duplicate.status, 409);
});

test('starts a guest demo session without personal information', async () => {
  const agent = request.agent(app);
  const csrf = await csrfFor(agent);

  const noCsrf = await agent.post('/api/auth/demo');
  assert.equal(noCsrf.status, 403);

  const started = await postWithCsrf(agent, csrf, '/api/auth/demo', {});
  assert.equal(started.status, 201);
  assert.equal(started.body.data.demo, true);
  assert.equal(started.body.data.user.role, 'student');
  assert.equal(started.body.data.user.firstName, 'Guest');
  assert.match(started.body.data.user.username, /^guest[a-f0-9]{16}$/);
  assert.match(started.body.data.user.email, /^guest[a-f0-9]{16}@demo\.local$/);
  assert.equal(started.body.data.user.passwordHash, undefined);

  const me = await agent.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.id, started.body.data.user.id);

  const scenarios = await agent.get('/api/scenarios');
  assert.equal(scenarios.status, 200);

  const authoring = await postWithCsrf(agent, started.body.data.csrfToken, '/api/scenarios', { title: 'not allowed' });
  assert.equal(authoring.status, 403);
});

test('locks an account after five failed logins', async () => {
  seedUser({ username: 'lockme', password: 'CorrectHorse9!' });
  const agent = request.agent(app);
  const csrf = await csrfFor(agent);
  for (let i = 0; i < 5; i += 1) {
    const failed = await postWithCsrf(agent, csrf, '/api/auth/login', {
      username: 'lockme',
      password: 'WrongPassword9!',
    });
    assert.equal(failed.status, 401);
    assert.equal(failed.body.message, 'Invalid username or password');
  }
  const lockedUser = users.find((user) => user.username === 'lockme');
  assert.ok(lockedUser.lockedUntil instanceof Date);
  assert.ok(lockedUser.lockedUntil.getTime() > Date.now());

  const blocked = await postWithCsrf(agent, csrf, '/api/auth/login', {
    username: 'lockme',
    password: 'CorrectHorse9!',
  });
  assert.equal(blocked.status, 423);
  assert.match(blocked.body.message, /locked/i);
});

test('login, profile update, logout and session revocation work', async () => {
  seedUser({ username: 'alice', password: 'CorrectHorse9!', role: 'student' });
  const { agent, csrf } = await loginAgent('alice');
  const me = await agent.get('/api/auth/me');
  assert.equal(me.body.data.user.username, 'alice');
  assert.equal(me.body.data.user.lastLogin !== null, true);

  const profile = await agent.put('/api/users/profile')
    .set('X-CSRF-Token', csrf)
    .send({ firstName: 'Alicia', lastName: 'Mokoena' });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.data.user.firstName, 'Alicia');

  const logout = await agent.post('/api/auth/logout').set('X-CSRF-Token', csrf);
  assert.equal(logout.status, 200);
  const afterLogout = await agent.get('/api/auth/me');
  assert.equal(afterLogout.status, 401);
  assert.equal(refreshTokens.every((record) => record.revokedAt !== null), true);
});

test('refresh rotates tokens and reuse revokes every session', async () => {
  seedUser({ username: 'bob', password: 'CorrectHorse9!' });
  const { agent, csrf, response: loginResponse } = await loginAgent('bob');
  const oldRefresh = refreshCookieFrom(loginResponse);

  const rotated = await agent.post('/api/auth/refresh').set('X-CSRF-Token', csrf);
  assert.equal(rotated.status, 200);
  const newRefresh = refreshCookieFrom(rotated);
  assert.notEqual(oldRefresh, newRefresh);
  assert.equal(refreshTokens.filter((record) => !record.revokedAt).length, 1);

  // Reuse the already-rotated token from a fresh client.
  const plain = request(app);
  const reuse = await plain.post('/api/auth/refresh')
    .set('Cookie', `${oldRefresh}; ir_csrf=${csrf}`)
    .set('X-CSRF-Token', csrf);
  assert.equal(reuse.status, 401);
  assert.match(reuse.body.message, /reuse/i);
  assert.equal(refreshTokens.every((record) => record.revokedAt !== null), true);

  // Even the newest refresh token is revoked after reuse detection.
  const afterReuse = await request(app).post('/api/auth/refresh')
    .set('Cookie', `${newRefresh}; ir_csrf=${csrf}`)
    .set('X-CSRF-Token', csrf);
  assert.equal(afterReuse.status, 401);
});

test('change password enforces policy and revokes old sessions', async () => {
  seedUser({ username: 'carol', password: 'CorrectHorse9!' });
  const { agent, csrf } = await loginAgent('carol');

  const weak = await agent.post('/api/auth/change-password')
    .set('X-CSRF-Token', csrf)
    .send({ currentPassword: 'CorrectHorse9!', newPassword: 'weakpass' });
  assert.equal(weak.status, 400);

  const wrongCurrent = await agent.post('/api/auth/change-password')
    .set('X-CSRF-Token', csrf)
    .send({ currentPassword: 'WrongCurrent9!', newPassword: 'BrandNewPass9!' });
  assert.equal(wrongCurrent.status, 401);

  const same = await agent.post('/api/auth/change-password')
    .set('X-CSRF-Token', csrf)
    .send({ currentPassword: 'CorrectHorse9!', newPassword: 'CorrectHorse9!' });
  assert.equal(same.status, 400);

  const changed = await agent.post('/api/auth/change-password')
    .set('X-CSRF-Token', csrf)
    .send({ currentPassword: 'CorrectHorse9!', newPassword: 'BrandNewPass9!' });
  assert.equal(changed.status, 200);
  assert.equal(refreshTokens.filter((record) => !record.revokedAt).length, 1);

  const newLogin = request.agent(app);
  const newCsrf = await csrfFor(newLogin);
  const oldPassword = await postWithCsrf(newLogin, newCsrf, '/api/auth/login', {
    username: 'carol',
    password: 'CorrectHorse9!',
  });
  assert.equal(oldPassword.status, 401);
  const newPassword = await postWithCsrf(newLogin, newCsrf, '/api/auth/login', {
    username: 'carol',
    password: 'BrandNewPass9!',
  });
  assert.equal(newPassword.status, 200);
});

test('scenario responses hide hints, answers, explanations and IOCs', async () => {
  await registerStudent('scanner');
  const { agent } = await registerStudent('scanner2');

  const list = await agent.get('/api/scenarios');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.count, SEED.length);
  const serializedList = JSON.stringify(list.body.data.scenarios);
  assert.equal(serializedList.includes('correctActionIds'), false);
  assert.equal(serializedList.includes('evidence'), false);

  const detail = await agent.get('/api/scenarios/sql_injection_attack');
  assert.equal(detail.status, 200);
  const serialized = JSON.stringify(detail.body);
  assert.equal(serialized.includes('correctActionIds'), false);
  assert.equal(serialized.includes('indicatorsOfCompromise'), false);
  assert.equal(serialized.includes('"hints"'), false);
  assert.equal(serialized.includes('"explanation"'), false);
  assert.equal(serialized.includes('sqli-id-1'), true);
  assert.equal(detail.body.data.scenario.evidence.length, 6);
  assert.equal(detail.body.data.scenario.responseSteps.identification.hintCount, 2);

  const hintsEndpoint = await agent.get('/api/scenarios/sql_injection_attack/hints?step=identification');
  assert.equal(hintsEndpoint.status, 404);
});

test('server grades each step, tracks hints, and completes the drill', async () => {
  const { agent, csrf } = await registerStudent('player');

  const started = await postWithCsrf(agent, csrf, '/api/incidents', { scenarioId: 'sql_injection_attack' });
  assert.equal(started.status, 201);
  const attemptId = started.body.data.attempt.id;
  assert.equal(started.body.data.attempt.maxScore, 100);
  assert.equal(started.body.data.attempt.status, 'active');

  const resumed = await postWithCsrf(agent, csrf, '/api/incidents', { scenarioId: 'sql_injection_attack' });
  assert.equal(resumed.status, 200);
  assert.equal(resumed.body.data.attempt.id, attemptId);

  const loaded = await agent.get(`/api/incidents/${attemptId}`);
  assert.equal(loaded.status, 200);
  assert.deepEqual(loaded.body.data.hintsRevealed.identification, []);
  assert.equal(loaded.body.data.debrief, null);
  assert.equal(JSON.stringify(loaded.body).includes('correctActionIds'), false);

  const wrongStepHint = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/hint`, { step: 'containment' });
  assert.equal(wrongStepHint.status, 409);

  const hint1 = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/hint`, { step: 'identification' });
  assert.equal(hint1.status, 200);
  assert.equal(hint1.body.data.hint, SQLI.responseSteps.identification.hints[0]);
  assert.equal(hint1.body.data.penalty, 2);
  assert.equal(hint1.body.data.hintsRemaining, 1);
  assert.equal(hint1.body.data.attempt.score, 0);

  const hint2 = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/hint`, { step: 'identification' });
  assert.equal(hint2.status, 200);
  assert.equal(hint2.body.data.hintsRemaining, 0);
  assert.equal(hint2.body.data.attempt.hintsUsed, 2);
  const hint3 = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/hint`, { step: 'identification' });
  assert.equal(hint3.status, 400);

  const loadedWithHints = await agent.get(`/api/incidents/${attemptId}`);
  assert.equal(loadedWithHints.body.data.hintsRevealed.identification.length, 2);

  // Submit only 2 of 3 correct actions and try to inject a client score.
  const step1 = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/step`, {
    step: 'identification',
    selectedActionIds: ['sqli-id-1', 'sqli-id-2'],
    score: 100,
  });
  assert.equal(step1.status, 200);
  assert.equal(step1.body.data.result.earned, 11); // round(16 * 2/3)
  assert.deepEqual(step1.body.data.result.missed, ['sqli-id-3']);
  assert.deepEqual(step1.body.data.result.correctActionIds, ['sqli-id-1', 'sqli-id-2', 'sqli-id-3']);
  assert.equal(step1.body.data.nextStep, 'containment');
  assert.equal(step1.body.data.attempt.score, 7); // 11 earned - 4 hint penalties
  assert.equal(step1.body.data.attempt.currentStep, 'containment');

  const resubmit = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/step`, {
    step: 'identification',
    selectedActionIds: ['sqli-id-1', 'sqli-id-2', 'sqli-id-3'],
  });
  assert.equal(resubmit.status, 409);

  const outOfOrder = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/step`, {
    step: 'eradication',
    selectedActionIds: ['sqli-er-1'],
  });
  assert.equal(outOfOrder.status, 409);

  const invalidAction = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/step`, {
    step: 'containment',
    selectedActionIds: ['not-a-real-action'],
  });
  assert.equal(invalidAction.status, 400);

  let lastStep;
  for (const step of ['containment', 'eradication', 'recovery', 'lessons_learned']) {
    const field = STEP_FIELDS[step];
    lastStep = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/step`, {
      step,
      selectedActionIds: SQLI.responseSteps[field].correctActionIds,
    });
    assert.equal(lastStep.status, 200, `${step}: ${JSON.stringify(lastStep.body)}`);
    assert.equal(lastStep.body.data.result.earned, 16);
  }
  assert.equal(lastStep.body.data.nextStep, null);
  const completed = lastStep.body.data.attempt;
  assert.equal(completed.status, 'completed');
  assert.equal(completed.speedBonus, 20);
  assert.equal(completed.score, 91); // (11 + 4*16) - 4 hint penalties + 20 speed bonus
  assert.equal(completed.maxScore, 100);
  assert.ok(completed.timeTaken >= 0);
  assert.equal(ioEvents.some((event) => event.room === 'leaderboard' && event.event === 'leaderboard:updated'), true);

  const afterComplete = await agent.get(`/api/incidents/${attemptId}`);
  assert.equal(afterComplete.status, 200);
  assert.ok(afterComplete.body.data.debrief.indicatorsOfCompromise.ipAddresses.includes('192.168.1.100'));
  assert.equal(afterComplete.body.data.debrief.steps.length, 5);
  assert.ok(afterComplete.body.data.debrief.steps[0].explanation.length > 10);

  const lateHint = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/hint`, { step: 'lessons_learned' });
  assert.equal(lateHint.status, 400);
  const lateStep = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/step`, {
    step: 'lessons_learned',
    selectedActionIds: ['sqli-le-1'],
  });
  assert.equal(lateStep.status, 400);
});

test('every seeded scenario can be started and completed through the API', async () => {
  for (const [index, scenario] of SEED.entries()) {
    const { agent, csrf } = await registerStudent(`allscen${index}`);

    const detail = await agent.get(`/api/scenarios/${scenario._id}`);
    assert.equal(detail.status, 200, `${scenario._id} detail`);
    assert.equal(detail.body.data.scenario.evidence.length, 6, `${scenario._id} evidence`);
    const serialized = JSON.stringify(detail.body);
    for (const secret of ['correctActionIds', 'indicatorsOfCompromise', '"hints"', '"explanation"']) {
      assert.equal(serialized.includes(secret), false, `${scenario._id} must not leak ${secret}`);
    }

    const started = await postWithCsrf(agent, csrf, '/api/incidents', { scenarioId: scenario._id });
    assert.equal(started.status, 201, `${scenario._id} start: ${JSON.stringify(started.body)}`);
    const attemptId = started.body.data.attempt.id;
    assert.equal(started.body.data.attempt.maxScore, 100, `${scenario._id} maxScore`);

    let lastStep;
    for (const [apiStep, seedField] of Object.entries(STEP_FIELDS)) {
      lastStep = await postWithCsrf(agent, csrf, `/api/incidents/${attemptId}/step`, {
        step: apiStep,
        selectedActionIds: scenario.responseSteps[seedField].correctActionIds,
      });
      assert.equal(lastStep.status, 200, `${scenario._id}.${apiStep}: ${JSON.stringify(lastStep.body)}`);
      assert.equal(lastStep.body.data.result.earned, 16, `${scenario._id}.${apiStep} earned full phase points`);
    }
    assert.equal(lastStep.body.data.nextStep, null, `${scenario._id} finishes`);
    const completed = lastStep.body.data.attempt;
    assert.equal(completed.status, 'completed', `${scenario._id} completed`);
    assert.equal(completed.score, 100, `${scenario._id} perfect score with speed bonus`);

    const final = await agent.get(`/api/incidents/${attemptId}`);
    assert.equal(final.status, 200, `${scenario._id} final load`);
    assert.equal(final.body.data.debrief.steps.length, 5, `${scenario._id} debrief steps`);
    assert.ok(final.body.data.debrief.indicatorsOfCompromise, `${scenario._id} debrief IOCs`);
  }
});

test('attempts are private to their owner (IDOR protection)', async () => {
  const owner = await registerStudent('owner');
  await registerStudent('intruder');
  const intruder = await registerStudent('intruder2');
  const started = await postWithCsrf(owner.agent, owner.csrf, '/api/incidents', { scenarioId: 'brute_force_ssh' });
  const attemptId = started.body.data.attempt.id;
  assert.equal((await owner.agent.get(`/api/incidents/${attemptId}`)).status, 200);
  assert.equal((await intruder.agent.get(`/api/incidents/${attemptId}`)).status, 404);
  const hijack = await postWithCsrf(intruder.agent, intruder.csrf, `/api/incidents/${attemptId}/step`, {
    step: 'identification',
    selectedActionIds: ['ssh-id-1', 'ssh-id-2', 'ssh-id-3'],
  });
  assert.equal(hijack.status, 404);
  assert.equal((await intruder.agent.get('/api/incidents')).body.data.count, 0);
});

test('authoring, user listing and all-attempts endpoints enforce roles', async () => {
  const student = await registerStudent('student1');
  seedUser({ username: 'teacher', role: 'instructor' });
  seedUser({ username: 'principal', role: 'admin' });
  const instructor = await loginAgent('teacher');
  const admin = await loginAgent('principal');

  const payload = authorPayload(SQLI);

  const studentCreate = await postWithCsrf(student.agent, student.csrf, '/api/scenarios', payload);
  assert.equal(studentCreate.status, 403);
  assert.equal((await student.agent.get('/api/users')).status, 403);
  assert.equal((await student.agent.get('/api/scores/attempts')).status, 403);

  const instructorCreate = await postWithCsrf(instructor.agent, instructor.csrf, '/api/scenarios', {
    ...payload,
    _id: 'new_scenario',
  });
  assert.equal(instructorCreate.status, 201, JSON.stringify(instructorCreate.body));
  assert.equal(instructorCreate.body.data.scenario.authoring.responseSteps.identification.correctActionIds.length, 3);

  const invalid = await postWithCsrf(instructor.agent, instructor.csrf, '/api/scenarios', {
    ...payload,
    _id: 'broken_scenario',
    responseSteps: {
      ...payload.responseSteps,
      identification: {
        ...payload.responseSteps.identification,
        correctActionIds: ['missing'],
      },
    },
  });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.body.errors.some((item) => /unknown id 'missing'/.test(item.message)));

  const updated = await instructor.agent.put('/api/scenarios/new_scenario')
    .set('X-CSRF-Token', instructor.csrf)
    .send(authorPayload(SQLI, { title: 'Updated Scenario Title' }));
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.scenario.title, 'Updated Scenario Title');

  const unpublished = await instructor.agent.patch('/api/scenarios/new_scenario/publish')
    .set('X-CSRF-Token', instructor.csrf)
    .send({ isPublished: false });
  assert.equal(unpublished.status, 200);
  assert.equal(unpublished.body.data.scenario.isPublished, false);

  const studentList = await student.agent.get('/api/scenarios');
  assert.equal(studentList.body.data.scenarios.some((item) => item._id === 'new_scenario'), false);
  assert.equal((await student.agent.get('/api/scenarios/new_scenario')).status, 404);
  const instructorList = await instructor.agent.get('/api/scenarios?includeUnpublished=true');
  assert.equal(instructorList.body.data.scenarios.some((item) => item._id === 'new_scenario'), true);

  const deleteAsInstructor = await instructor.agent.delete('/api/scenarios/new_scenario')
    .set('X-CSRF-Token', instructor.csrf);
  assert.equal(deleteAsInstructor.status, 403);
  const deleteAsAdmin = await admin.agent.delete('/api/scenarios/new_scenario')
    .set('X-CSRF-Token', admin.csrf);
  assert.equal(deleteAsAdmin.status, 200);
  assert.equal(scenarios.some((item) => item._id === 'new_scenario'), false);

  const usersList = await instructor.agent.get('/api/users');
  assert.equal(usersList.status, 200);
  assert.ok(usersList.body.data.users.length >= 3);
  assert.equal(JSON.stringify(usersList.body).includes('passwordHash'), false);
});

test('leaderboard, user stats and instructor attempts list reflect completed drills', async () => {
  const player = await registerStudent('champion');
  seedUser({ username: 'coach', role: 'instructor' });
  const instructor = await loginAgent('coach');

  const started = await postWithCsrf(player.agent, player.csrf, '/api/incidents', { scenarioId: 'brute_force_ssh' });
  const attemptId = started.body.data.attempt.id;
  for (const step of ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned']) {
    const field = STEP_FIELDS[step];
    const response = await postWithCsrf(player.agent, player.csrf, `/api/incidents/${attemptId}/step`, {
      step,
      selectedActionIds: SEED.find((doc) => doc._id === 'brute_force_ssh').responseSteps[field].correctActionIds,
    });
    assert.equal(response.status, 200);
  }

  const leaderboard = await player.agent.get('/api/scores/leaderboard?limit=5');
  assert.equal(leaderboard.status, 200);
  assert.equal(leaderboard.body.data.leaderboard.length, 1);
  assert.equal(leaderboard.body.data.leaderboard[0].user.username, 'champion');
  assert.equal(leaderboard.body.data.leaderboard[0].score, 100);
  assert.equal(leaderboard.body.data.leaderboard[0].rank, 1);

  const mine = await player.agent.get('/api/scores/user');
  assert.equal(mine.body.data.stats.totalAttempts, 1);
  assert.equal(mine.body.data.stats.bestScore, 100);
  assert.equal(mine.body.data.stats.scenariosCompleted, 1);

  const all = await instructor.agent.get('/api/scores/attempts?status=completed');
  assert.equal(all.status, 200);
  assert.equal(all.body.data.count, 1);
  assert.equal(all.body.data.attempts[0].user.username, 'champion');

  const badQuery = await player.agent.get('/api/scores/leaderboard?limit=999');
  assert.equal(badQuery.status, 400);
});

test('scenario deletion is blocked when attempts exist', async () => {
  const player = await registerStudent('saver');
  seedUser({ username: 'root', role: 'admin' });
  const admin = await loginAgent('root');
  await postWithCsrf(player.agent, player.csrf, '/api/incidents', { scenarioId: 'phishing_campaign' });
  const blocked = await admin.agent.delete('/api/scenarios/phishing_campaign')
    .set('X-CSRF-Token', admin.csrf);
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.message, /Unpublish/);
});

test('tools endpoints return sample reference data and validate queries', async () => {
  const { agent } = await registerStudent('tooluser');
  const alerts = await agent.get('/api/tools/suricata');
  assert.equal(alerts.status, 200);
  assert.equal(alerts.body.data.sample, true);
  assert.ok(alerts.body.data.alerts.length >= 3);

  const logs = await agent.get('/api/tools/syslog?level=warn');
  assert.equal(logs.status, 200);
  assert.ok(logs.body.data.logs.every((log) => log.level === 'warn'));
  assert.equal((await agent.get('/api/tools/syslog?level=debug')).status, 400);
});
