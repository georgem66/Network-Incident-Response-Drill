const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef';

// Execute server startup wiring in an isolated context with fake infrastructure.
function loadServer({ env, authenticate, connectMongoDB }) {
  const filename = path.resolve(__dirname, '../server.js');
  const realRequire = createRequire(filename);
  const state = { listeners: 0, connectionAttempts: 0, mongoAttempts: 0, exits: [], errors: [] };
  const fakeServer = {
    listen() { state.listeners++; },
    close() {},
  };
  const fakeApp = () => {};
  fakeApp.set = () => {};
  const overrides = {
    './app': () => fakeApp,
    http: { createServer: () => fakeServer },
    'socket.io': () => ({ close() {} }),
    './sockets/socketHandler': () => {},
    './config/database': {
      authenticate() {
        state.connectionAttempts++;
        return authenticate();
      },
      async sync() {},
      close() {},
    },
    './config/mongodb': {
      mongoose: { connection: { close() {} } },
      connectMongoDB: async () => {
        state.mongoAttempts++;
        return connectMongoDB ? connectMongoDB() : undefined;
      },
    },
    dotenv: { config() {} },
  };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
    require: (name) => (Object.hasOwn(overrides, name) ? overrides[name] : realRequire(name)),
    module,
    exports: module.exports,
    process: {
      env,
      on() {},
      exit(code) {
        state.exits.push(code);
      },
    },
    console: {
      log() {},
      error: (...args) => state.errors.push(args.join(' ')),
    },
  }, { filename });
  return { app: module.exports, state };
}

test('server fails fast when JWT_SECRET is missing', async () => {
  const { state } = loadServer({
    env: { NODE_ENV: 'production' },
    authenticate: async () => {},
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.connectionAttempts, 0);
  assert.equal(state.mongoAttempts, 0);
  assert.equal(state.listeners, 0);
  assert.deepEqual(state.exits, [1]);
  assert.match(state.errors.join('\n'), /JWT_SECRET/);
});

test('server rejects a short JWT_SECRET in production', async () => {
  const { state } = loadServer({
    env: { NODE_ENV: 'production', JWT_SECRET: 'too-short-secret' },
    authenticate: async () => {},
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.listeners, 0);
  assert.deepEqual(state.exits, [1]);
  assert.match(state.errors.join('\n'), /at least 32 characters/);
});

test('server connects PostgreSQL then MongoDB and only then listens', async () => {
  const { state } = loadServer({
    env: { NODE_ENV: 'production', JWT_SECRET: '0123456789abcdef0123456789abcdef' },
    authenticate: () => new Promise(() => {}),
  });
  assert.equal(state.connectionAttempts, 1);
  assert.equal(state.mongoAttempts, 0);
  assert.equal(state.listeners, 0);

  const second = loadServer({
    env: { NODE_ENV: 'production', JWT_SECRET: '0123456789abcdef0123456789abcdef' },
    authenticate: async () => {},
    connectMongoDB: () => new Promise(() => {}),
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(second.state.connectionAttempts, 1);
  assert.equal(second.state.mongoAttempts, 1);
  assert.equal(second.state.listeners, 0);

  const third = loadServer({
    env: { NODE_ENV: 'production', JWT_SECRET: '0123456789abcdef0123456789abcdef' },
    authenticate: async () => {},
    connectMongoDB: async () => {},
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(third.state.listeners, 1);
  assert.deepEqual(third.state.exits, []);
});

test('app mounts authMiddleware before each of the five protected routers', () => {
  const createApp = require('../app');
  const { authMiddleware } = require('../middleware/auth');
  const app = createApp();
  const layers = app._router.stack;
  const protectedLayers = layers.filter((layer) => layer.handle === authMiddleware);
  assert.equal(protectedLayers.length, 5);
  for (const layer of protectedLayers) {
    const next = layers[layers.indexOf(layer) + 1];
    assert.equal(next.name, 'router');
  }
  const mountedPrefixes = layers
    .filter((layer) => layer.name === 'router')
    .map((layer) => (layer.regexp && layer.regexp.source) || '');
  assert.ok(mountedPrefixes.some((source) => source.includes('scenarios')));
  assert.ok(mountedPrefixes.some((source) => source.includes('incidents')));
  assert.ok(mountedPrefixes.some((source) => source.includes('scores')));
});
