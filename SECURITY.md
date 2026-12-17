# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 2.x (current `main`) | Yes |
| 1.x | No |

## Reporting a vulnerability

Do not open a public issue for a security problem.

Use GitHub's private vulnerability reporting on this repository: **Security → Advisories → Report a vulnerability**. Include:

- the affected endpoint, page or file;
- steps to reproduce;
- what an attacker could do;
- any suggested fix.

You should get an initial reply within 5 working days. Please give the maintainer time to fix the problem before public disclosure.

## What is in scope

- Answer-key, hint or indicator-of-compromise leakage before it is earned.
- Score tampering or bypass of server-side grading.
- Authentication, session, CSRF, refresh-token or account-lockout weaknesses.
- Access to another user's attempt, or role escalation to instructor/admin.
- Injection, unsafe input handling, secret leakage or dependency vulnerabilities.
- Denial of service caused by missing limits.

The full threat model and controls are in [docs/SECURITY.md](docs/SECURITY.md).

## Safe harbour

Good-faith research that follows this policy and does not access, change or share other people's data will not be treated as a policy violation. Do not test against a deployment you do not own or have permission to test.
