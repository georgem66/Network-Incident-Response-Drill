#!/usr/bin/env node
// Apply the idempotent PostgreSQL schema in database/init.sql.
// Usage: npm run db:migrate

const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config();

const { Client } = require('pg');

function buildConfig() {
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    return {
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : false,
    };
  }
  return {
    host: process.env.DB_HOST || urlSafeHost(),
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    database: process.env.DB_NAME || 'incident_response',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASS || 'postgres',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : false,
  };
}

function urlSafeHost() {
  return process.env.DB_HOST || 'localhost';
}

async function main() {
  const sql = fs.readFileSync(path.join(__dirname, '../database/init.sql'), 'utf8');
  const client = new Client(buildConfig());
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('Database schema is up to date.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('Migration failed:', error.message);
  process.exit(1);
});
