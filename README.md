# IR Drill Range — Network Incident Response Drill Platform

[![CI](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/ci.yml/badge.svg)](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/ci.yml)
[![Security](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/security.yml/badge.svg)](https://github.com/georgem66/Network-Incident-Response-Drill/actions/workflows/security.yml)

An evidence-driven, server-graded incident response training platform. Students investigate realistic security incidents (SQL injection, phishing with ransomware, SSH brute force), inspect collected evidence, choose response actions phase by phase, and get server-graded feedback with a debrief and explanations.

**Why it is different from a quiz app:** the browser never sees the answer key. The client submits only the action IDs it selected; the server grades each phase against hidden answer keys and recomputes the score from stored data.

## How a drill works

1. **Pick a scenario** — briefing, learning objectives, timeline, affected hosts and the five response phases.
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
│ React 18 + MUI (CRA)   │ ───────────────────────────────────────▶ │ Express API (Node 20)    │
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
| Frontend | React 18, Material UI 5, React Router 6, react-hook-form, socket.io-client, CRA 5 |
| Backend | Node.js 20, Express 4, Sequelize 6 (PostgreSQL 15+), Mongoose 7 (MongoDB 6), Socket.IO 4, Joi, helmet, express-rate-limit, bcrypt |
| Security | httpOnly access + refresh cookies, CSRF double-submit, refresh-token rotation with reuse detection, account lockout, server-side grading, answer sanitization |
| Infra | Docker Compose (PostgreSQL, MongoDB, API, nginx-served frontend), GitHub Actions CI + security workflow |

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/SECURITY.md](docs/SECURITY.md) · [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/TESTING.md](docs/TESTING.md)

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

To try the app with no personal information, click **Try the free demo** on the login page. The server creates a fresh temporary guest student session (no name, email or password from you), limited to 10 sessions per 15 minutes per IP, and guests cannot author scenarios. Guest usernames look like `guest1a2b3c4d5e6f7a8b` and appear on the leaderboard as guest accounts.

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
cp .env.example .env     # REACT_APP_API_URL=http://localhost:3001
npm ci
npm start                # http://localhost:3000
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
# Backend: 43 tests across 6 suites (unit + API contract tests with supertest; no database needed)
cd backend
npm test

# Frontend production build (warnings fail when CI=true)
cd frontend
CI=true npm run build

# Post-deployment smoke test against a running API
node scripts/verify-deployment.mjs http://localhost:3001
```

Backend coverage includes grading rules (partial credit, wrong-answer penalty, speed bonus, score clamping), scenario sanitization, seed contract validation, password policy, JWT/cookie/CSRF handling, login lockout, refresh rotation and reuse detection, password change, IDOR protection, RBAC, authoring validation, leaderboard and tools. See [docs/TESTING.md](docs/TESTING.md).

GitHub Actions runs CI (backend tests + frontend build) and a security workflow (npm audit + gitleaks). If Actions cannot start because of an account billing lock, run the commands above locally.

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
  database/mongo-init.js     Three v2 scenarios with evidence, actions and answer keys
  scripts/                   migrate.js, seed-users.js, seed-scenarios.js
  test/                      6 node:test suites (43 tests)
frontend/src/
  services/api.js            Axios with cookies, CSRF header, single-flight token refresh
  services/socket.js         Authenticated Socket.IO client
  contexts/AuthContext.js    Session bootstrap via /auth/me (no tokens in localStorage)
  components/EvidenceLocker/ Evidence artifact viewer (filters, expandable artifacts)
  pages/                     Login, Register, Dashboard, Scenarios, ScenarioDetail,
                             IncidentResponse (graded drill), Tools, Leaderboard, Profile, Instructor
scripts/verify-deployment.mjs Post-deployment smoke test
docs/                        ARCHITECTURE, SECURITY, TESTING, DEPLOYMENT, plans/V2_MASTER_PLAN.md
.github/                     CI + Security workflows, issue and PR templates
```

## Limitations

- Scenario authoring is API-only; the UI exposes publish/unpublish and the all-attempts view for instructors.
- The Tools page uses sample reference data; scenario-specific evidence lives in each drill.
- Rate limiting is in-memory per backend process (not shared across replicas).
- Two data stores are used on purpose (PostgreSQL for identity/attempts, MongoDB for scenario content); schema changes are applied with `npm run db:migrate`.
- Not production-hardened for untrusted internet exposure without HTTPS, a real reverse proxy, external rate-limit storage and monitoring. See [docs/SECURITY.md](docs/SECURITY.md).

## License

MIT — see [LICENSE](LICENSE).
