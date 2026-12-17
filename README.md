# IR Drill Range — Network Incident Response Drill Platform

[![CI](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/ci.yml/badge.svg)](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/ci.yml)
[![Security](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/security.yml/badge.svg)](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/security.yml)
[![CodeQL](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/codeql.yml/badge.svg)](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js 20+](https://img.shields.io/badge/node-20%2B-339933.svg)](https://nodejs.org/)

An evidence-driven, server-graded incident response training platform. Students investigate realistic security incidents (SQL injection, phishing with ransomware, SSH brute force, prompt injection in an AI assistant, and an AI operations agent accident), inspect collected evidence, choose response actions phase by phase, and get server-graded feedback with a debrief and explanations.

**Try it free with no personal data:** click **Start the free guest demo** on the login page to start a temporary guest student session. No account, email or password is needed. Run the app locally with Docker Compose (see [Quick start](#quick-start-docker-compose)) or follow the [demo walkthrough](docs/DEMO.md). A public hosted instance is not online yet.

**Why it is different from a quiz app:** the browser never sees the answer key. The client submits only the action IDs it selected; the server grades each phase against hidden answer keys and recomputes the score from stored data.

## Screenshots

| Login with free guest demo | Evidence-driven drill workspace |
| --- | --- |
| ![Login page with the Start the free guest demo button](docs/screenshots/01-login.png) | ![Drill workspace with response phases and Evidence Locker](docs/screenshots/02-drill.png) |
| **Completed drill debrief** | **Live leaderboard** |
| ![Debrief with score, IOC list and progress summary](docs/screenshots/03-debrief.png) | ![Leaderboard with live updates](docs/screenshots/04-leaderboard.png) |

All screenshots come from a real local run of the production web build against the API, PostgreSQL and MongoDB.

## How a drill works

1. **Pick a scenario** — briefing, learning objectives, timeline, affected hosts and the five response phases. Click **Start** on the Dashboard or Scenarios page to begin (or resume) the drill immediately.
2. **Start the clock** — the server creates an attempt (max score from the scenario's scoring config, default **100**).
3. **Investigate** — the Evidence Locker shows the scenario's IDS alerts, syslog, packet captures, email headers and EDR detections.
4. **Decide** — for each phase (`identification → containment → eradication → recovery → lessons_learned`), select every action that applies from 5–6 options.
5. **Get graded on the server**
   - `ratio = clamp((correctSelected − 0.5 × wrongSelected) / totalCorrect, 0, 1)`
   - `earned = round(stepPoints × ratio)` (default `stepPoints = 16`)
   - Example: 2 of 3 correct, no wrong picks → `round(16 × 2/3) = 11`
   - Reference answer + explanation are revealed for that phase only, then the next phase unlocks.
6. **Hints cost points** — each hint is revealed one at a time through the attempt endpoint (default penalty **2**). Full hints are never sent to the browser.
7. **Finish** — completing `lessons_learned` records elapsed time and adds a speed bonus (default **20**): full bonus at or under the estimated time, half up to 1.5× the estimate, otherwise 0.
8. **Final score** is recomputed from stored step results, hint count and speed bonus:
   `score = clamp(sum(stepEarned) − hintsUsed × penaltyPerHint + speedBonus, 0, maxScore)`
   Worked example: 45-minute scenario finished in 30 min, phases `14+16+12+16+14 = 72`, 1 hint (`−2`), full speed bonus (`+20`) → **90/100**.
9. **Review** — completed attempts show every selection, missed actions, correct answers, explanations and the scenario's indicators of compromise.
10. **Leaderboard** — ranked by score then time, with live updates over authenticated Socket.IO.
11. **Instructor console** — instructors/admins see all attempts and can publish or unpublish scenarios; full scenario authoring is available through the API.

## Architecture

```text
┌────────────────────────┐        cookies + CSRF + Socket.IO        ┌──────────────────────────┐
│ React 18 + MUI (Vite)  │ ───────────────────────────────────────▶ │ Express API (Node 20)    │
│ Evidence Locker · Drill│ ◀─────────────────────────────────────── │ Cookie auth · Grading     │
│ Leaderboard (live)     │          JSON, sanitized data            │ RBAC · Joi validation    │
└────────────────────────┘                                          └────────────┬─────────────┘
                                                                               │
                                    ┌──────────────────────────────────────────┴──────────────┐
                                    ▼                                                         ▼
                         PostgreSQL (Sequelize)                                MongoDB (Mongoose)
                 users · refresh tokens · attempts                         scenarios + answer keys
                 (scores, step_results, hint_usage)                        (evidence, actions, hints)
```

| Layer | Technology |
| --- | --- |
| Frontend | React 18.3, Material UI 5.18, React Router 7, react-hook-form, socket.io-client 4.8, Vite 8, ESLint 10 |
| Backend | Node.js 20, Express 4, Sequelize 6.37 (PostgreSQL 15+), Mongoose 9.13 (MongoDB 6+), Socket.IO 4, Joi, helmet, express-rate-limit, bcrypt 6 |
| Security | httpOnly access + refresh cookies, CSRF double-submit, refresh-token rotation with reuse detection, account lockout, server-side grading, answer sanitization |
| Infra | Docker Compose (PostgreSQL, MongoDB, API, nginx-served frontend), GitHub Actions CI + security workflow + CodeQL, Dependabot |

More detail: [docs/DEMO.md](docs/DEMO.md) · [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/SECURITY.md](docs/SECURITY.md) · [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/TESTING.md](docs/TESTING.md)

## Quick start (Docker Compose)

Requires Docker Engine 20+ and Compose v2.

```bash
cp .env.example .env
# Edit .env: set POSTGRES_PASSWORD and a JWT_SECRET of at least 32 characters (openssl rand -hex 32)

docker compose up -d --build
```

- Web app: <http://localhost:3000>
- API: <http://localhost:3001> (health: `/health`, Swagger UI: `/api-docs`)

Create the first admin account (a random strong password is printed once if you do not set one):

```bash
docker compose exec backend sh -lc "ADMIN_PASSWORD='ChooseAStrong9Pass!' npm run seed:users"
```

Scenarios are seeded on first boot. To reload them later:

```bash
docker compose exec backend npm run seed:scenarios
```

The frontend container serves the app and proxies `/api` and `/socket.io` to the API container, so cookies, login and live updates work from both `http://localhost:3000` and `http://127.0.0.1:3000`. If you open the app at another address, add it to `CORS_ORIGIN` in `.env`.

Optional v1 lab services (`network-sim`, `suricata`) are opt-in and are not started by the command above. Start them with `docker compose --profile lab up -d`.

To try the app with no personal information, click **Start the free guest demo** on the login page. The server creates a fresh temporary guest student session (no name, email or password from you), limited to 10 sessions per 15 minutes per IP, and guests cannot author scenarios. Guest usernames look like `guest1a2b3c4d5e6f7a8b` and appear on the leaderboard as guest accounts.

You can also register a normal student account at <http://localhost:3000/register>. There are **no default or shared accounts**.

## Manual setup

Prerequisites: Node.js 20+, PostgreSQL 14+, MongoDB 6+.

```bash
# 1. PostgreSQL schema (idempotent; creates/updates tables and refresh_tokens)
cd backend
cp .env.example .env     # set DB_*, MONGO_URI, JWT_SECRET (openssl rand -hex 32), CORS_ORIGIN
npm ci
npm run db:migrate

# 2. MongoDB scenarios (or run database/mongo-init.js with mongosh against a fresh DB)
npm run seed:scenarios

# 3. Optional admin/instructor accounts
ADMIN_PASSWORD='ChooseAStrong9Pass!' npm run seed:users

# 4. API
npm run dev              # http://localhost:3001

# 5. Frontend (new terminal)
cd ../frontend
cp .env.example .env     # optional: VITE_API_URL stays empty for the same-origin /api proxy
npm ci
npm run lint && npm run build
npm run dev              # http://127.0.0.1:3000 (or npm start; also http://localhost:3000)
```

## API overview

All responses use `{ success, message?, data?, errors? }`. Auth uses httpOnly cookies set at login; every non-GET request needs `X-CSRF-Token` equal to the `ir_csrf` cookie. Full request/response schemas are in Swagger at `/api-docs` (non-production only).

| Area | Endpoints |
| --- | --- |
| Auth | `GET /api/auth/csrf`, `POST /api/auth/register`, `POST /api/auth/demo`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password` |
| Users | `GET /api/users/profile`, `PUT /api/users/profile`, `GET /api/users` (instructor/admin) |
| Scenarios | `GET /api/scenarios`, `GET /api/scenarios/:id`, `POST /api/scenarios` (instructor/admin), `PUT /api/scenarios/:id` (instructor/admin), `PATCH /api/scenarios/:id/publish` (instructor/admin), `DELETE /api/scenarios/:id` (admin) |
| Incidents | `POST /api/incidents`, `GET /api/incidents`, `GET /api/incidents/:id`, `POST /api/incidents/:id/step` (server-graded), `POST /api/incidents/:id/hint` |
| Scores | `GET /api/scores/leaderboard`, `GET /api/scores/user`, `GET /api/scores/attempts` (instructor/admin) |
| Tools | `GET /api/tools/suricata`, `/wireshark`, `/syslog` (sample reference data) |

### Authoring a scenario through the API

1. `GET /api/auth/csrf` → save the `ir_csrf` cookie and token.
2. Log in as an instructor/admin with `POST /api/auth/login` and header `X-CSRF-Token`.
3. `POST /api/scenarios` with the scenario content (`title`, `description`, `severity`, `category`, `attackVector`, `evidence`, `responseSteps` keyed by `identification/containment/eradication/recovery/lessons_learned`, each with `objective`, `hints`, `actions`, `correctActionIds`, `explanation`).
4. Publish or unpublish with `PATCH /api/scenarios/:id/publish`.
5. The schema is documented in Swagger (`ScenarioContent`). The server rejects content where a correct action ID is not one of the options.

## Security

- **Server-side grading** — `POST /api/incidents/:id/step` accepts only `step` and `selectedActionIds`. Any client-supplied `score` is discarded.
- **No answer leakage** — public scenario responses strip hints, `correctActionIds`, explanations and indicators of compromise. Hints are revealed one at a time through the attempt endpoint. The old `GET /api/scenarios/:id/hints` endpoint is removed.
- **Session handling** — 15-minute access JWT in an httpOnly cookie; opaque 7-day refresh token stored as a SHA-256 hash in PostgreSQL, rotated on every refresh. Reuse of a rotated token revokes every session for that user. Passwords are hashed with bcrypt (cost 12).
- **CSRF** — double-submit token (`ir_csrf` cookie + `X-CSRF-Token` header) and Origin allowlist on every mutation, including login and registration.
- **Account protection** — minimum 10 characters with upper/lower case and a number, common-password deny list, lockout for 15 minutes after 5 failed logins, generic login errors.
- **Input & data access** — Joi validation on params, query and body with unknown fields stripped; ownership checks on every attempt read/write; role checks on authoring and instructor endpoints.
- **Headers, limits and sockets** — helmet (CSP in production), strict CORS allowlist with credentials, 100 KB body limit, global and auth rate limits, Socket.IO handshake authenticated with the access cookie and limited to the leaderboard room.
- **Secret hygiene** — no seeded accounts and no shared demo passwords; the free guest demo creates a throw-away student session without personal data, startup refuses a missing/short `JWT_SECRET`, `.env` files are git-ignored.

Details and threat model: [docs/SECURITY.md](docs/SECURITY.md).

## Tests and verification

```bash
# Backend: 44 tests across 6 suites (unit + API contract tests with supertest; no database needed)
cd backend
npm test

# Frontend: lint (zero warnings) + production build
cd frontend
npm run lint && npm run build

# Post-deployment smoke test against a running API
node scripts/verify-deployment.mjs http://localhost:3001
```

Backend coverage includes grading rules (partial credit, wrong-answer penalty, speed bonus, score clamping), scenario sanitization, seed contract validation, password policy, JWT/cookie/CSRF handling, login lockout, refresh rotation and reuse detection, password change, IDOR protection, RBAC, authoring validation, leaderboard and tools. See [docs/TESTING.md](docs/TESTING.md).

GitHub Actions runs CI (backend tests + frontend lint and build), a security workflow (npm audit + gitleaks), CodeQL analysis and weekly Dependabot updates. If Actions cannot start because of an account billing lock, run the commands above locally.

## Project structure

```text
backend/
  app.js                     Express app factory (helmet, CORS, CSRF, rate limits, routes, docs)
  server.js                  Startup: config checks, PostgreSQL sync, MongoDB, Socket.IO, listen
  config/                    database (Sequelize), mongodb (Mongoose), security, openapi spec
  middleware/                auth (cookie JWT), csrf, validate (Joi), errorHandler
  models/                    User, RefreshToken, ScenarioAttempt (PostgreSQL), Scenario (MongoDB)
  services/                  grading, scenarios (sanitizer/validator), password, tokens
  routes/                    auth, users, scenarios, incidents, scores, tools
  sockets/socketHandler.js   Authenticated Socket.IO, leaderboard room
  database/init.sql          Idempotent PostgreSQL schema (v2)
  database/mongo-init.js     Five v2 scenarios (including two AI incidents) with evidence, actions and answer keys
  scripts/                   migrate.js, seed-users.js, seed-scenarios.js
  test/                      6 node:test suites (44 tests)
frontend/src/
  services/api.js            Axios with cookies, CSRF header, single-flight token refresh
  services/socket.js         Authenticated Socket.IO client
  contexts/AuthContext.jsx   Session bootstrap via /auth/me (no tokens in localStorage)
  components/EvidenceLocker/ Evidence artifact viewer (filters, expandable artifacts)
  components/LoadingScreen/  App loading state
  vite.config.js             Vite 8 config, /api dev proxy, chunk splitting
  eslint.config.js           ESLint 10 flat config
  pages/                     Login, Register, Dashboard, Scenarios, ScenarioDetail,
                             IncidentResponse (graded drill), Tools, Leaderboard, Profile, Instructor
scripts/verify-deployment.mjs Post-deployment smoke test
docs/                        DEMO, ARCHITECTURE, SECURITY, TESTING, DEPLOYMENT, screenshots/
.github/                     CI, Security and CodeQL workflows, Dependabot, issue and PR templates
```

## Limitations

- Scenario authoring is API-only; the UI exposes publish/unpublish and the all-attempts view for instructors.
- The Tools page uses sample reference data; scenario-specific evidence lives in each drill.
- Rate limiting is in-memory per backend process (not shared across replicas).
- Two data stores are used on purpose (PostgreSQL for identity/attempts, MongoDB for scenario content); schema changes are applied with `npm run db:migrate`.
- Not production-hardened for untrusted internet exposure without HTTPS, a real reverse proxy, external rate-limit storage and monitoring. See [docs/SECURITY.md](docs/SECURITY.md).

## Community

- [Contributing guide](CONTRIBUTING.md) — local setup, coding style and pull request steps.
- [Code of Conduct](CODE_OF_CONDUCT.md) — Contributor Covenant 2.1.
- [Security policy](SECURITY.md) — report vulnerabilities privately through GitHub Security Advisories.
- [Changelog](CHANGELOG.md) — release history and planned work.
- [Demo walkthrough](docs/DEMO.md) — try the free guest demo step by step.

## License

MIT — see [LICENSE](LICENSE).
