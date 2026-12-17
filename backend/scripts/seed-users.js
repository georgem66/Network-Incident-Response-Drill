#!/usr/bin/env node
// Create or update the bootstrap admin (and optional instructor) account.
// Usage:
//   ADMIN_PASSWORD='...' npm run seed:users
// Without ADMIN_PASSWORD a random strong password is generated and printed once.

require('dotenv').config();
const sequelize = require('../config/database');
const User = require('../models/User');
const { validatePasswordPolicy, generateStrongPassword } = require('../services/password');

function buildSpecs() {
  const specs = [];
  const adminPassword = process.env.ADMIN_PASSWORD || generateStrongPassword();
  specs.push({
    role: 'admin',
    username: process.env.ADMIN_USERNAME || 'admin',
    email: process.env.ADMIN_EMAIL || 'admin@ir-drill.local',
    password: adminPassword,
    passwordWasGenerated: !process.env.ADMIN_PASSWORD,
    firstName: 'System',
    lastName: 'Administrator',
  });

  if (process.env.INSTRUCTOR_USERNAME || process.env.INSTRUCTOR_PASSWORD) {
    const instructorPassword = process.env.INSTRUCTOR_PASSWORD || generateStrongPassword();
    specs.push({
      role: 'instructor',
      username: process.env.INSTRUCTOR_USERNAME || 'instructor',
      email: process.env.INSTRUCTOR_EMAIL || 'instructor@ir-drill.local',
      password: instructorPassword,
      passwordWasGenerated: !process.env.INSTRUCTOR_PASSWORD,
      firstName: 'Course',
      lastName: 'Instructor',
    });
  }
  return specs;
}

async function main() {
  const specs = buildSpecs();
  for (const spec of specs) {
    const problem = validatePasswordPolicy(spec.password);
    if (problem) {
      throw new Error(`${spec.role} password rejected: ${problem}`);
    }
    if (!/^[A-Za-z0-9]{3,50}$/.test(spec.username)) {
      throw new Error(`${spec.role} username must be 3-50 alphanumeric characters`);
    }
  }

  await sequelize.authenticate();
  await sequelize.sync();

  for (const spec of specs) {
    let user = await User.findOne({ where: { username: spec.username } });
    if (user) {
      const updates = { role: spec.role, isActive: true };
      if (!spec.passwordWasGenerated) updates.passwordHash = spec.password;
      await user.update(updates);
      console.log(`${spec.role} '${spec.username}' already exists${spec.passwordWasGenerated ? '' : ' (password updated)'}.`);
    } else {
      await User.create({
        username: spec.username,
        email: spec.email,
        passwordHash: spec.password,
        firstName: spec.firstName,
        lastName: spec.lastName,
        role: spec.role,
      });
      console.log(`${spec.role} '${spec.username}' created (${spec.email}).`);
    }
    if (spec.passwordWasGenerated && !user) {
      console.log(`  Generated password (shown once): ${spec.password}`);
    } else if (user && spec.passwordWasGenerated) {
      console.log('  Existing password was kept. Set ADMIN_PASSWORD to reset it.');
    }
  }
  console.log('Bootstrap accounts are ready.');
}

main()
  .catch((error) => {
    console.error('Seeding users failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelize.close();
  });
