# Architecture

## System context

IR Drill Range is a web application with two processes and two data stores:

- **Frontend** — React 18 single-page app built with Vite 8 and served by nginx in Docker, or by the Vite dev server locally.
- **Backend** — Express 4 REST API plus Socket.IO, Node.js 20.
- **PostgreSQL** — users, refresh tokens and drill attempts (Sequelize).
- **MongoDB** — scenario content: evidence, response phases, action options, hidden answer keys and explanations (Mongoose).

```mermaid
flowchart LR
  Browser[Browser: React + MUI] -->|HTTPS cookies + CSRF| API[Express API]
  Browser <-->|Socket.IO: leaderboard room| API
  API --> PG[(PostgreSQL)]
  API --> Mongo[(MongoDB)]
```

Why two databases: scenario content is document-shaped (nested evidence, phase action lists, hints, answer keys) and is authored as a whole document, while identity and drill attempts are relational with constraints, transactions and ranked queries. The split is deliberate and documented; migrations for PostgreSQL are idempotent SQL, and scenario content is validated before seeding or authoring.

## Backend layout

| Path | Responsibility |
| --- | --- |
| `server.js` | Loads env, validates config (`JWT_SECRET`), connects PostgreSQL, runs `sequelize.sync()`, connects MongoDB, starts HTTP + Socket.IO. Exits on failure. |
| `app.js` | Builds the Express app: cookie parser, JSON limits, helmet, CORS allowlist, rate limits, `/health`, CSRF guard, routes, Swagger (non-production), 404, error handler. Exported as a factory for tests. |
| `config/` | `database.js` (Sequelize), `mongodb.js` (Mongoose), `security.js` (origins), `openapi.js` (OpenAPI 3 spec). |
| `middleware/` | `auth.js` (cookie JWT → `req.user`, `requireRole`), `csrf.js` (double-submit + Origin), `validate.js` (Joi body/query/params, strips unknown fields), `errorHandler.js` (safe error envelope). |
| `services/` | `grading.js` (pure grading/scoring rules), `scenarios.js` (public/author serialization, hint reveal, debrief, content validation), `password.js` (policy + generator), `tokens.js` (JWT, refresh, cookies, CSRF, cookie header parser). |
| `routes/` | `auth.js`, `users.js`, `scenarios.js`, `incidents.js`, `scores.js`, `tools.js`. |
| `sockets/socketHandler.js` | Authenticates the handshake from the access cookie; joins `user:<id>` and `leaderboard` rooms; emits `leaderboard:updated` after completion. |
| `scripts/` | `migrate.js`, `seed-users.js`, `seed-scenarios.js`. |
| `database/` | `init.sql` (idempotent schema + upgrade columns), `mongo-init.js` (3 v2 scenarios). |

## Drill lifecycle

```mermaid
sequenceDiagram
  participant S as Student browser
  participant A as API
  participant PG as PostgreSQL
  participant M as MongoDB
  S->>A: POST /api/incidents { scenarioId } (+ CSRF)
  A->>M: load scenario (v2 check)
  A->>PG: find active attempt or create (maxScore = 5*stepPoints + speedBonus)
  A-->>S: attempt
  loop 5 phases in order
    S->>A: POST /api/incidents/:id/hint { step }
    A->>M: read next hint text
    A->>PG: increment hintUsage[step], hintsUsed; recompute score
    A-->>S: { hint, hintsRemaining, penalty, attempt }
    S->>A: POST /api/incidents/:id/step { step, selectedActionIds }
    A->>M: load hidden correctActionIds + explanation
    A->>A: gradeStep() → earned points, missed, wrong
    A->>PG: append stepResult, advance currentStep (or complete + timeTaken + speedBonus)
    A-->>S: { attempt, result, nextStep }
  end
  A-->>S: Socket.IO leaderboard:updated (after completion)
```

### Scoring rules (implemented in `services/grading.js`)

- Defaults: `stepPoints = 16`, `penaltyPerHint = 2`, `speedBonus = 20`; `maxScore = 5 × stepPoints + speedBonus = 100`.
- Per phase: `ratio = clamp((correctSelected − 0.5 × wrongSelected) / totalCorrect, 0, 1)`; `earned = round(stepPoints × ratio)`.
- Hint penalty is applied as part of the recomputed score, not stored as an arbitrary client value:
  `score = clamp(Σ step.earned − hintsUsed × penaltyPerHint + speedBonus, 0, maxScore)`.
- Speed bonus: full if `timeTaken ≤ estimatedCompletionTime × 60`; `round(speedBonus / 2)` if `≤ × 90`; otherwise 0.
- Recompute is idempotent: every hint or step submit recalculates from `stepResults`, `hintsUsed` and `speedBonus` persisted in PostgreSQL.
- Wrong selections give zero credit for that part and can cancel correct selections; the score never goes below 0 or above `maxScore`.

### Ordering and ownership

- Phases are strictly ordered: submitting or hinting a phase other than `attempt.currentStep` returns `409`.
- A phase can be graded once; resubmission returns `409`.
- Every attempt query filters by `userId = req.user.id`; another user's attempt returns `404` (no existence leak).
- Completed attempts reject further hints/steps with `400`.

## Data model

### MongoDB `scenarios`

```text
_id: slug (^[a-z0-9_]{3,64}$)
schemaVersion: 2
title, description, severity, category, difficultyLevel, estimatedCompletionTime (minutes)
learningObjectives: [String]
attackVector: { type, target, method, initialAccess }
indicatorsOfCompromise: { ipAddresses, suspiciousQueries, fileHashes, domains, userAgents }   # debrief only
timeline: [{ timestamp, event, source }]
networkTopology: { segments, affectedHosts }
evidence: [{ id, type: ids_alert|syslog|pcap|email|edr, timestamp, source, severity?, title, content }]
responseSteps: {
  identification|containment|eradication|recovery|lessonsLearned: {
    objective, hints: [String], actions: [{ id, label }], correctActionIds: [String], explanation
  }
}
scoringCriteria: { stepPoints, penaltyPerHint, speedBonus }
isPublished: Boolean
timestamps
```

A Mongoose `pre('validate')` hook runs `validateScenarioContent()`: every phase needs an objective, ≥1 hint, ≥3 action options, ≥1 correct action that exists in the options, at least one incorrect option, and an explanation.

### PostgreSQL (`database/init.sql`)

| Table | Columns (business fields) |
| --- | --- |
| `users` | id UUID, username (unique), email (unique), password_hash, first_name, last_name, role (`student|instructor|admin`), is_active, last_login, failed_login_attempts, locked_until |
| `scenario_attempts` | id UUID, user_id → users, scenario_id, status (`active|completed|paused`), current_step, start_time, end_time, score, max_score, hints_used, time_taken, speed_bonus, step_results JSONB, hint_usage JSONB |
| `refresh_tokens` | id UUID, user_id → users, token_hash (SHA-256, unique), expires_at, revoked_at, created_at |

`init.sql` is idempotent: guarded enum creation, `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS` upgrades for v1 databases, `DROP TRIGGER IF EXISTS` before recreating the `updated_at` triggers. It seeds **no accounts**.

## API serialization

- `toPublicScenario()` (student list/detail and attempt view): `_id`, title, description, severity, category, difficulty, estimated time, objectives, scoring criteria, attack overview, timeline, topology, evidence, and per phase `{ objective, actions: [{id,label}], hintCount }`. It never includes `hints` text, `correctActionIds`, `explanation` or `indicatorsOfCompromise`.
- `getRevealedHints(scenario, attempt.hintUsage)`: returns only hints already paid for, per phase.
- `buildDebrief(scenario, attempt)`: for completed attempts, returns the IOCs and the graded step results (selections, correct answers, missed actions, explanation).
- `toAuthorScenario()`: full content for instructor/admin authoring responses.
- `stepResults` entries include the graded feedback for completed phases only.

## Frontend

- `services/api.js`: axios instance with `withCredentials`. The base URL is same-origin `/api` by default; an optional `VITE_API_URL` points to a split API origin. It attaches `X-CSRF-Token` from the `ir_csrf` cookie on mutations, retries once after `401` via a single-flight `POST /api/auth/refresh` and redirects to `/login` when refresh fails.
- `contexts/AuthContext.jsx`: bootstraps the session with `GET /api/auth/me`; no tokens are stored in `localStorage` or memory.
- `pages/IncidentResponse/IncidentResponse.jsx`: phase stepper, action checkboxes, submit → graded feedback panel, hints, completed-attempt debrief, live timer, score chip.
- `components/EvidenceLocker/EvidenceLocker.jsx`: filterable accordion of evidence artifacts with monospace content.
- `pages/Leaderboard/Leaderboard.jsx`: joins the authenticated `leaderboard` Socket.IO room and reloads on `leaderboard:updated`.
- `pages/Instructor/Instructor.jsx`: all-attempts table and scenario publish switches (instructor/admin only).
- `services/socket.js`: one shared Socket.IO client with cookies, connected to the same origin by default.

## Operational notes

- `GET /health` is used by Docker healthchecks and the deployment smoke test.
- Frontend source uses `.jsx` for components and `.js` for services. `vite.config.js` splits the bundle into `react`, `mui` and `vendor` chunks, binds the dev server to `127.0.0.1:3000`, and proxies `/api` and `/socket.io` (WebSocket) to `127.0.0.1:3001`. The nginx image runs the same proxy to the `backend` container in Docker Compose.
- `POST /api/auth/demo` creates a throw-away student account with random credentials and starts a session; it needs only the CSRF token. Guests have the student role and account for their drill attempts on the leaderboard.
- Swagger UI (`/api-docs`) is mounted only when `NODE_ENV !== 'production'`.
- Logs: morgan access logs (skipped in tests); server errors log name, message, method and path without secrets or request bodies.
- Graceful shutdown on `SIGTERM` closes Socket.IO, the HTTP server and database connections.
