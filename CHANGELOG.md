# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Two AI incident scenarios with six evidence artifacts, two hints per phase, server-graded actions and debriefs:
  - `ai_assistant_prompt_injection` — indirect prompt injection in a customer support AI assistant causes a customer data leak.
  - `ai_agent_outage_accident` — an autonomous AI operations agent deletes production storage by accident (non-malicious AI accident).
- **AI Application Attack** and **AI Agent Accident** categories in the Scenarios filter and icons.
- API test that starts and completes every seeded scenario through the API (44 backend tests total).

### Changed

- The Dashboard now shows all available scenarios (the old 3-scenario cap is removed).
- **Start** on the Dashboard, **Start Training** on the Scenarios page and **Start Incident Response** on the detail page now start or resume the drill immediately; extra confirmation dialogs are removed.

Ideas for the next release:

- Hosted public demo with managed PostgreSQL and MongoDB.
- Browser integration tests with Playwright running in CI.
- Scenario authoring screen in the instructor UI (API authoring exists today).
- Signed CSRF tokens and shared rate-limit storage (Redis) for multiple API replicas.

## [2.0.0] - 2026-12-17

The v2 rebuild turns the project into an evidence-driven, server-graded incident response training range.

### Added

- **Server-graded drills:** each phase accepts selected action IDs and is graded on the server against hidden answer keys. Partial credit, wrong-answer penalty, hint penalty, speed bonus and score clamping follow one pure scoring module.
- **Evidence Locker:** six evidence artifacts per scenario (IDS alerts, syslog, packet capture, email, endpoint detection) with type filters and expandable content.
- **Per-step debrief:** reference answer, missed actions and explanation are revealed only after a phase is submitted; indicators of compromise are revealed only after completion.
- **Paid hints:** hints are revealed one at a time through the attempt endpoint, cost points each, and hidden hint text never reaches the browser first.
- **Three v2 scenarios** with full evidence, hints, actions, explanations, timeline, network topology and indicators of compromise.
- **Guest demo:** "Try the free demo" button on the login page starts a throw-away student session with no name, email or password. Limited to 10 sessions per IP per 15 minutes; guests cannot author.
- **Auth hardening:** httpOnly access JWT (15 minutes) and rotating opaque refresh token (7 days, hashed in the database, reuse detection revokes all sessions), CSRF double-submit cookie with origin allowlist, password policy, login lockout, and generic error messages.
- **Instructor console:** all-attempts view and scenario publish/unpublish toggles behind instructor/admin role checks.
- **Live leaderboard:** authenticated Socket.IO room with `leaderboard:updated` events; ranked by score, then fastest time.
- **Profile page:** edit name and change password; password change signs out other sessions.
- **API docs:** OpenAPI 3 specification served at `/api-docs` in non-production.
- **Bootstrap and verification scripts:** `npm run db:migrate`, `seed:users`, `seed:scenarios`, and `scripts/verify-deployment.mjs`.
- **Docker hardening:** non-root API user, node:20-alpine images, nginx security headers (CSP, frame deny, nosniff, permissions policy), healthchecks, restart-safe Compose.
- **GitHub automation:** CI workflow, security workflow (npm audit + gitleaks), CodeQL analysis, Dependabot, issue forms and pull request template.
- **Documentation:** README with screenshots, architecture, security, testing, deployment runbook with rollback and backup steps, demo guide, contributing guide, code of conduct and this changelog.

### Changed

- Frontend build moved from deprecated Create React App to Vite 8 with React plugin, `.jsx` source files, `VITE_API_URL` env variable, bundle code splitting (`react`, `mui`, `vendor` chunks) and ESLint 10 flat config (`npm run lint`).
- Backend dependencies upgraded to clear all runtime audit findings: Mongoose 9.13 (MongoDB driver 7.9), bcrypt 6, Sequelize 6.37 and a safe `uuid` 11 override. Both backend and frontend `npm audit --omit=dev` report zero vulnerabilities.
- Frontend dependencies refreshed within the supported UI stack (React 18.3, MUI 5.18, axios 1.22, React Router 7.18, socket.io-client 4.8).
- Optional `network-sim` and `suricata` lab services moved behind the Compose `lab` profile so the default stack starts only the app and its two databases.

- Scenario data model upgraded to schema version 2 with evidence, action options, hints and explanations. Previously seeded scenarios are replaced with `npm run seed:scenarios`.
- Login flow no longer stores tokens in `localStorage`; the browser holds cookies only and reads the CSRF cookie for mutations.
- Dashboard, leaderboard, profile and tools pages now call real API endpoints and label sample data as sample data.
- Postgres schema upgraded with additive, idempotent SQL (`refresh_tokens`, `step_results`, `hint_usage`, `speed_bonus`, lockout columns).
- Removed the old `GET /api/scenarios/:id/hints` endpoint; hints are per attempt and per step.

### Fixed

- Frontend API calls now use same-origin `/api` and `/socket.io` paths, proxied to the backend by Vite (dev/preview) and nginx (Docker). This fixes data-loading failures caused by opening the app at `http://127.0.0.1:3000` (Vite's printed URL) while the API allowlist and baked API URL only allowed `http://localhost:3000` / `http://localhost:3001`. Both local origins are allowed by default, and `VITE_API_URL` is now optional.
- A completed drill now loads the indicators-of-compromise debrief immediately after the final phase is graded; before this fix the debrief card stayed empty until the page was reloaded.
- The loading screen icon import now uses the package root entry so Vite resolves it correctly in both dev and production builds.

### Removed

- Seeded demo accounts and demo credentials on the login page.
- Client-side score claims and client-side answer checking.
- Fake alert bell and timer in the UI shell.
- Internal planning notes from public docs.
- Create React App (`react-scripts`), unused TypeScript and web-vitals packages, and CRA-specific env names.

### Security

- No answer keys, hints, explanations or indicators of compromise in student responses.
- Every attempt query is scoped to the owner; another user's attempt returns 404.
- Public registration always creates a student account; authoring, user listing and all-attempts require instructor/admin.
- Input validation with Joi on params, query and body, unknown fields stripped; 100 KB body limit; per-IP rate limits.
- Startup fails fast when `JWT_SECRET` is missing or too short.

## [1.0.0] - 2026-12-16

### Added

- Initial full-stack platform: React + MUI frontend, Express API, PostgreSQL and MongoDB models, seeded scenarios, JWT login, attempt tracking, tools endpoints, leaderboard, Docker Compose, CI workflow and first README.

[Unreleased]: https://github.com/georgem66/Network-Incident-Response-Drill/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/georgem66/Network-Incident-Response-Drill/releases/tag/v2.0.0
[1.0.0]: https://github.com/georgem66/Network-Incident-Response-Drill/commits/main
