const express = require('express');
const Joi = require('joi');
const { validateRequest } = require('../middleware/validate');

const router = express.Router();

const syslogQuery = Joi.object({
  level: Joi.string().valid('error', 'warn', 'info').optional(),
});

// Sample reference data for practising with common SOC tools.
// Scenario-specific evidence lives on each scenario (see GET /api/incidents/:id).
const PACKETS = [
  {
    id: 1,
    timestamp: '2024-01-15T10:30:15.123Z',
    source: '192.168.1.100',
    destination: '192.168.1.10',
    protocol: 'HTTP',
    length: 542,
    info: 'POST /login.php HTTP/1.1',
    data: "POST /login.php HTTP/1.1\nHost: webapp.local\nContent-Type: application/x-www-form-urlencoded\nContent-Length: 45\n\nusername=admin'--&password=test",
  },
  {
    id: 2,
    timestamp: '2024-01-15T10:30:16.456Z',
    source: '192.168.1.10',
    destination: '192.168.1.100',
    protocol: 'HTTP',
    length: 1240,
    info: 'HTTP/1.1 200 OK',
    data: 'HTTP/1.1 200 OK\nContent-Type: text/html\nContent-Length: 1024\n\n<html><body>Welcome admin</body></html>',
  },
  {
    id: 3,
    timestamp: '2024-01-15T10:30:17.789Z',
    source: '192.168.1.100',
    destination: '192.168.1.10',
    protocol: 'HTTP',
    length: 312,
    info: 'POST /search.php HTTP/1.1',
    data: "POST /search.php HTTP/1.1\nHost: webapp.local\nContent-Type: application/x-www-form-urlencoded\n\nsearch=' UNION SELECT username,password FROM users--",
  },
];

const ALERTS = [
  {
    id: 1,
    timestamp: '2024-01-15T10:30:15Z',
    severity: 'high',
    signature: 'ET WEB_APPLICATION SQL Injection Attack',
    source_ip: '192.168.1.100',
    dest_ip: '192.168.1.10',
    protocol: 'TCP',
    port: 80,
    message: 'Possible SQL injection attack detected in HTTP POST data',
  },
  {
    id: 2,
    timestamp: '2024-01-15T10:30:17Z',
    severity: 'high',
    signature: 'ET WEB_APPLICATION SQL Injection UNION Attack',
    source_ip: '192.168.1.100',
    dest_ip: '192.168.1.10',
    protocol: 'TCP',
    port: 80,
    message: 'SQL UNION injection attempt detected',
  },
  {
    id: 3,
    timestamp: '2024-01-20T09:45:12Z',
    severity: 'medium',
    signature: 'ET POLICY HTTP Suspicious User-Agent',
    source_ip: '203.0.113.45',
    dest_ip: '192.168.1.15',
    protocol: 'TCP',
    port: 80,
    message: 'Suspicious user agent string detected',
  },
];

const LOGS = [
  {
    id: 1,
    timestamp: '2024-01-15T10:30:14Z',
    level: 'error',
    host: 'webapp-server-01',
    service: 'nginx',
    message: 'Multiple failed authentication attempts from 192.168.1.100',
  },
  {
    id: 2,
    timestamp: '2024-01-15T10:30:15Z',
    level: 'warn',
    host: 'database-server-01',
    service: 'postgres',
    message: "Unusual query pattern detected: SELECT * FROM users WHERE username='admin'--'",
  },
  {
    id: 3,
    timestamp: '2024-01-15T10:30:16Z',
    level: 'error',
    host: 'webapp-server-01',
    service: 'php-fpm',
    message: "SQL error: relation 'users' returned unexpected rows",
  },
  {
    id: 4,
    timestamp: '2024-01-20T09:45:10Z',
    level: 'info',
    host: 'mail-server-01',
    service: 'postfix',
    message: 'New message from external sender: noreply@secure-corporate-update.net',
  },
  {
    id: 5,
    timestamp: '2024-01-25T14:20:05Z',
    level: 'warn',
    host: 'ssh-gateway-01',
    service: 'sshd',
    message: 'Failed password for root from 185.220.100.241 port 55892 ssh2',
  },
];

router.get('/wireshark', (req, res) => {
  res.json({
    success: true,
    data: { packets: PACKETS, total: PACKETS.length, sample: true },
  });
});

router.get('/suricata', (req, res) => {
  res.json({
    success: true,
    data: { alerts: ALERTS, total: ALERTS.length, sample: true },
  });
});

router.get(
  '/syslog',
  validateRequest({ query: syslogQuery }),
  (req, res) => {
    const { level } = req.validatedQuery || {};
    const logs = level ? LOGS.filter((log) => log.level === level) : LOGS;
    res.json({
      success: true,
      data: { logs, total: logs.length, filter: { level: level || null }, sample: true },
    });
  }
);

module.exports = router;
