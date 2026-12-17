// Password policy shared by registration, password change and seeding.

const COMMON_PASSWORDS = new Set([
  'password123',
  'password1234',
  'admin123',
  'admin1234',
  'admin12345',
  'qwerty123',
  'qwertyuiop',
  'letmein123',
  'welcome123',
  'welcome1234',
  '1234567890',
  'abc123456',
  'iloveyou1',
  'changeme123',
  'p@ssw0rd123',
]);

function validatePasswordPolicy(password) {
  if (typeof password !== 'string') return 'Password is required';
  if (password.length < 10) return 'Password must be at least 10 characters long';
  if (password.length > 128) return 'Password must be at most 128 characters long';
  if (!/[a-z]/.test(password)) return 'Password must contain a lowercase letter';
  if (!/[A-Z]/.test(password)) return 'Password must contain an uppercase letter';
  if (!/[0-9]/.test(password)) return 'Password must contain a number';
  if (COMMON_PASSWORDS.has(password.toLowerCase())) return 'Password is too common';
  return null;
}

// Generate a strong random password for bootstrap accounts when none is set.
function generateStrongPassword() {
  const crypto = require('crypto');
  const lowers = 'abcdefghijkmnopqrstuvwxyz';
  const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = lowers + uppers + digits;
  const pick = (chars) => chars[crypto.randomInt(chars.length)];
  const chars = [pick(lowers), pick(uppers), pick(digits)];
  while (chars.length < 20) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

module.exports = {
  COMMON_PASSWORDS,
  validatePasswordPolicy,
  generateStrongPassword,
};
