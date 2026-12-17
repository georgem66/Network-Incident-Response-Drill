#!/usr/bin/env node
// Re-seed MongoDB scenarios from database/mongo-init.js.
// Usage: npm run seed:scenarios   (uses MONGO_URI)

require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const mongoose = require('mongoose');
const Scenario = require('../models/Scenario');
const { validateScenarioContent } = require('../services/scenarios');

function extractScenarioDocs() {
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
  const source = fs.readFileSync(path.join(__dirname, '../database/mongo-init.js'), 'utf8');
  vm.runInNewContext(source, { db, Date, print() {} });
  return docs;
}

async function main() {
  const docs = extractScenarioDocs();
  for (const doc of docs) {
    const problems = validateScenarioContent(doc);
    if (problems.length > 0) {
      throw new Error(`${doc._id}: ${problems.join('; ')}`);
    }
    const validationError = new Scenario(doc).validateSync();
    if (validationError) {
      throw new Error(`${doc._id}: ${validationError.message}`);
    }
  }
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/incidents';
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const collection = mongoose.connection.collection('scenarios');
  await collection.deleteMany({});
  await collection.insertMany(docs);
  await collection.createIndex({ severity: 1 });
  await collection.createIndex({ category: 1 });
  await collection.createIndex({ difficultyLevel: 1 });
  await collection.createIndex({ isPublished: 1 });
  console.log(`Seeded ${docs.length} scenarios: ${docs.map((doc) => doc._id).join(', ')}`);
}

main()
  .catch((error) => {
    console.error('Seeding scenarios failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
