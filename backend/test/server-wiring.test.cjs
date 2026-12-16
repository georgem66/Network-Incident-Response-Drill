const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

// Execute real server wiring, Express routers and authentication middleware.
// Only infrastructure/startup side effects are replaced; no database or listener.
function loadServer({ env, authenticate, connectMongoDB }) {
  const filename = path.resolve(__dirname, '../server.js');
  const realRequire = createRequire(filename);
  const state = { listeners: 0, connectionAttempts: 0, mongoAttempts: 0, exits: [], errors: [] };
  const fakeServer = {
    listen() { state.listeners++; },
    close() {},
  };
  const overrides = {
    http: { createServer: () => fakeServer },
    'socket.io': () => ({}),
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
      mongoose: { connection: {} },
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

test('server mounts the exported auth function before protected routers', async () => {
  const { app, state } = loadServer({
    env: { NODE_ENV: 'production', JWT_SECRET: 'test-secret' },
    authenticate: () => new Promise(() => {}),
  });
  assert.equal(typeof app, 'function');
  const { authMiddleware } = createRequire(path.resolve(__dirname, '../server.js'))('./middleware/auth');
  const layers = app._router.stack;
  const protectedLayers = layers.filter((layer) => layer.handle === authMiddleware);
  assert.equal(protectedLayers.length, 5);
  for (const layer of protectedLayers) {
    const next = layers[layers.indexOf(layer) + 1];
    assert.equal(next.name, 'router');
  }
  assert.equal(state.connectionAttempts, 1);
  assert.equal(state.mongoAttempts, 0);
  assert.equal(state.listeners, 0);
});

test('server connects MongoDB before listening once PostgreSQL is ready', async () => {
  const { state } = loadServer({
    env: { NODE_ENV: 'production', JWT_SECRET: 'test-secret' },
    authenticate: async () => {},
    connectMongoDB: () => new Promise(() => {}),
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.connectionAttempts, 1);
  assert.equal(state.mongoAttempts, 1);
  assert.equal(state.listeners, 0);
  assert.deepEqual(state.exits, []);
});

test('server refuses to listen when JWT_SECRET is missing', async () => {
  const { state } = loadServer({
    env: { NODE_ENV: 'production' },
    authenticate: async () => {},
  });
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.mongoAttempts, 1);
  assert.equal(state.listeners, 0);
  assert.deepEqual(state.exits, [1]);
  assert.match(state.errors.join('\n'), /JWT_SECRET/);
});
