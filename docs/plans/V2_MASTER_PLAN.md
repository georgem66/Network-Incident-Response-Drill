# Network Incident Response Drill — v2 Master Plan

**Status:** approved for execution (single workstream, sequenced phases)
**Goal:** Turn the platform into an evidence-driven, server-graded incident response trainer with a hardened security model, real tests, and complete operational docs.
**Baseline commit:** `e92cbda` (main)
**Planning inputs:** Hermes skills `master-plan-authoring`, `writing-plans`, `build-from-blueprint`, `ecc/backend-patterns`, `ecc/security-review`. OpenCode planning run was attempted (`docs/plans/opencode-brief.md`); its API key is expired, so the design below was authored in-session. All numbers are computed, not estimated.

---

## 1. Product idea (v2)

**Old:** the client ticks checkboxes and posts `score: 20` to the server. Checkboxes do nothing, the server trusts the client, hints are fully readable, and answers are visible on the scenario page.

**New — "Evidence-driven graded drill":**

1. Student opens a scenario and reads the briefing, learning objectives, timeline and response phases.
2. Student starts an attempt. The server creates it with the scoring config from the scenario.
3. Inside the drill the student gets an **Evidence Locker** (IDS alerts, syslog, packet captures, email headers, EDR detections) attached to that scenario.
4. For each of 5 ordered phases (`identification`, `containment`, `eradication`, `recovery`, `lessons_learned`) the student selects **which response actions apply** from a list of options. The hidden answer key never leaves the server.
5. The server grades the step:
   - `stepMax = scoringCriteria.stepPoints` (default **16**), `N = number of correct actions`.
   - `ratio = clamp((correctSelected - 0.5 * wrongSelected) / N, 0, 1)`.
   - `earned = Math.round(stepMax * ratio)`.
   - Example: 4 correct actions, student picks 3 correct and 0 wrong → `0.75 * 16 = 12`. Picks 4 correct + 1 wrong → `(4 - 0.5)/4 * 16 = 14`. Picks 0 correct + 2 wrong → `0`.
6. After submit, the server returns the step result: earned points, missed correct actions, the debrief explanation, and the correct answers **for that step only**. It advances `currentStep` (or completes the attempt).
7. Hints are served one at a time only through the attempt endpoint. Each hint costs `penaltyPerHint` (default **2**) and is recorded per step.
8. On completion the server records `timeTaken` and a speed bonus from `scoringCriteria.speedBonus` (default **20**):
   - full bonus if `timeTaken <= estimatedCompletionTime * 60`;
   - half bonus (`round(speedBonus / 2)`) if `timeTaken <= estimatedCompletionTime * 90`;
   - otherwise 0.
9. Final score is recomputed from stored data on every event:
   `score = clamp(sum(stepEarned) - totalHintPenalties + speedBonus, 0, maxScore)`
   where `maxScore = 5 * stepPoints + speedBonus` (default **100**).
   Worked example: 45-minute scenario, finished in 30 min, steps `14+16+12+16+14 = 72`, 1 hint (`-2`), full speed bonus (`+20`) → **90/100**.
10. Completed attempts can be reviewed: each step shows selected actions, missed actions, correct answer and explanation, plus hidden IOCs revealed in the debrief.
11. Leaderboard refreshes live over Socket.IO (authenticated) when a drill completes.
12. Instructors/admins can list all attempts and unpublish/publish scenarios through the UI; full scenario authoring is available through the API with RBAC.

---

## 2. Traceability (request → plan)

| Request | Disposition | Plan section |
| --- | --- | --- |
| Improve the idea / how it works | Evidence-driven server-graded drill, debrief, live leaderboard | §1, P1, P3, P4 |
| Plan from start to finish | Phased plan P0–P8, each task has Verify | this doc |
| Everything including security | Cookies + CSRF + refresh rotation, lockout, validation, headers, rate limits, no answer leaks, Socket auth, secret hygiene | P2, P5 |
| Improve project overall | Tests, CI/security workflow, Docker, docs, templates, verify script | P6–P8 |

---

## 3. Data model

### 3.1 MongoDB `scenarios` (Mongoose)

```
_id: slug string (^[a-z0-9_]{3,64}$)
schemaVersion: 2
title, description, severity, category, difficultyLevel, estimatedCompletionTime (min)
learningObjectives: [String]
attackVector: { type, target, method, initialAccess }
indicatorsOfCompromise: { ipAddresses[], suspiciousQueries[], fileHashes[], domains[], userAgents[] }  // hidden until debrief
timeline: [{ timestamp, event, source }]
networkTopology: { segments[], affectedHosts[] }
evidence: [{ id, type: ids_alert|syslog|pcap|email|edr, timestamp, source, severity?, title, content }]
responseSteps: {
  identification|containment|eradication|recovery|lessonsLearned: {
    objective: String,
    hints: [String],
    actions: [{ id, label }],        // 4–8 options
    correctActionIds: [String],      // subset of action ids, >= 1
    explanation: String
  }
}
scoringCriteria: { stepPoints: 16, penaltyPerHint: 2, speedBonus: 20 }
isPublished: Boolean (default true)
timestamps
```

Seed content: 3 scenarios (`sql_injection_attack`, `phishing_campaign`, `brute_force_ssh`), each with 6–8 evidence artifacts, 5 steps of 5–7 actions (2–4 correct), hints, and explanations.

### 3.2 PostgreSQL

- `users` + `failed_login_attempts INTEGER NOT NULL DEFAULT 0`, `locked_until TIMESTAMPTZ`.
- `scenario_attempts` + `step_results JSONB NOT NULL DEFAULT '[]'`, `hint_usage JSONB NOT NULL DEFAULT '{}'`, `speed_bonus INTEGER NOT NULL DEFAULT 0`.
- new `refresh_tokens`: `id UUID PK`, `user_id UUID REFERENCES users(id) ON DELETE CASCADE`, `token_hash VARCHAR(64) UNIQUE NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `created_at`, `updated_at`. Index on `user_id`.
- `init.sql` becomes idempotent (guarded enums/triggers/indexes) and contains **no seeded accounts**.
- `backend/scripts/migrate.js` runs `init.sql` against `DATABASE_URL`/DB_* env so existing databases gain new columns/tables.

---

## 4. API contract (v2)

Envelope: `{ success, message?, data?, errors? }`. Auth via **httpOnly cookies**:
`ir_access` (JWT 15m, path `/`), `ir_refresh` (opaque 7d, path `/api/auth`), `ir_csrf` (readable, 7d, path `/`).
Every non-GET route requires `X-CSRF-Token` equal to the `ir_csrf` cookie. `GET /api/auth/csrf` issues the cookie.

| Method & path | Auth | Behaviour |
| --- | --- | --- |
| `GET /health` | public | `{ status, uptime, environment }` |
| `GET /api/auth/csrf` | public | Sets `ir_csrf`, returns `{ csrfToken }` |
| `POST /api/auth/register` | CSRF | Creates student only; password policy; sets cookies; returns `{ user, csrfToken }` |
| `POST /api/auth/login` | CSRF | Lockout-aware; sets cookies; returns `{ user, csrfToken }` |
| `POST /api/auth/refresh` | refresh cookie + CSRF | Rotates refresh token (reuse → revoke all), sets cookies |
| `POST /api/auth/logout` | CSRF | Revokes refresh token, clears cookies |
| `GET /api/auth/me` | access cookie | Current user |
| `POST /api/auth/change-password` | access + CSRF | Verifies current password, applies policy, revokes all sessions |
| `GET /api/users/profile` | access | Current user |
| `PUT /api/users/profile` | access + CSRF | Update firstName/lastName |
| `GET /api/users` | instructor/admin | List users (no password hashes) |
| `GET /api/scenarios` | access | Published public scenarios (sanitized summaries) |
| `GET /api/scenarios/:id` | access | Sanitized scenario (no hints, no correct ids, no explanations, no IOCs) |
| `POST /api/scenarios` | instructor/admin + CSRF | Create scenario (full validation) |
| `PUT /api/scenarios/:id` | instructor/admin + CSRF | Update scenario |
| `PATCH /api/scenarios/:id/publish` | instructor/admin + CSRF | `{ isPublished }` |
| `DELETE /api/scenarios/:id` | admin + CSRF | Delete scenario |
| `POST /api/incidents` | access + CSRF | Start or resume active attempt: `{ scenarioId }` |
| `GET /api/incidents` | access | Own attempts (filter `status`) |
| `GET /api/incidents/:id` | access (owner) | Attempt + sanitized scenario + `hintsRevealed` + `debrief` when completed |
| `POST /api/incidents/:id/step` | access + CSRF | `{ step, selectedActionIds: [] }` → server grades, returns `{ attempt, result, nextStep }` |
| `POST /api/incidents/:id/hint` | access + CSRF | `{ step }` → reveals next hint only, applies penalty |
| `GET /api/scores/leaderboard` | access | Completed attempts ranked score DESC, time ASC |
| `GET /api/scores/user` | access | Own completed attempts + stats |
| `GET /api/scores/attempts` | instructor/admin | All attempts with user + scenario |
| `GET /api/tools/suricata|wireshark|syslog` | access | Sample reference data (labelled sample) |

Removed: `GET /api/scenarios/:id/hints` (answer leak), client-supplied `score` field on step submit.

Socket.IO: handshake requires valid `ir_access` cookie. Events: client `leaderboard:join` → joins `leaderboard` room; server emits `leaderboard:updated` `{ scenarioId, at }` after a completion. No fake alert timers, no unauthenticated broadcasts.

---

## 5. Security controls

| Control | Implementation |
| --- | --- |
| Server-side grading | `services/grading.js`; step submit accepts only `step` + `selectedActionIds` |
| No answer leakage | `services/scenarios.js` sanitizer used on all student responses; hints served only via attempt endpoint |
| Token storage | httpOnly cookies; no `localStorage` tokens |
| CSRF | double-submit cookie + `X-CSRF-Token`; Origin allowlist check on mutations |
| Session lifecycle | 15m access JWT, hashed refresh tokens in DB, rotation, reuse detection, logout revocation, password change revokes all |
| Password safety | min 10 chars, upper/lower/digit, common-password deny list, bcrypt cost 12, lockout after 5 failures for 15 min |
| No default creds | seed users removed from `init.sql` and login page; `seed:users` script generates random password if unset |
| Input validation | Joi on body/query/params for every route; `stripUnknown`; scenario ids slug-validated |
| Injection / IDOR | parameterised ORM access, ObjectId slug validation, ownership checks on every attempt read/write |
| Headers / CORS | Helmet (CSP in prod, no x-powered-by), strict CORS allowlist with credentials |
| Limits | 100kb JSON body, global 300 req/15m, auth 20 req/15m |
| Errors / logs | error handler hides stack and internals; no secrets logged |
| RBAC | `requireRole` on authoring, user list, all-attempts; public register forces `student` |
| Socket auth | cookie JWT verified at handshake; only leaderboard update events |
| Supply chain / CI | `security.yml` (gitleaks + npm audit high), pinned actions |

---

## 6. Phases and tasks

### P0 — Baseline & plan
- P0.T1 Record baseline: backend `npm test` 5/5, frontend build passes, CI run failed only due to GitHub billing lock (account-level).
- P0.T2 Save plan + opencode brief. Verify: files exist under `docs/plans/`.

### P1 — Core domain, grading, scenario content
- P1.T1 `backend/services/grading.js` pure grading, speed bonus, score recompute, step order.
- P1.T2 `backend/services/scenarios.js` public sanitizer + revealed hints + debrief builder.
- P1.T3 `backend/models/Scenario.js` v2 schema; `backend/models/ScenarioAttempt.js` new columns; `backend/models/RefreshToken.js`; `User.js` lockout fields.
- P1.T4 `backend/database/mongo-init.js` v2 seed (3 scenarios, evidence, actions, answers, explanations).
- P1.T5 `backend/database/init.sql` idempotent v2 schema, no seeded users; `scripts/migrate.js`.
- Verify: `cd backend && node --test test/grading.test.cjs` → pass (written in P6? tests authored alongside: P1.T6 unit tests for grading/scenarios/seed contract).

### P2 — Auth & security layer
- P2.T1 `services/password.js`, `services/tokens.js` (JWT, refresh, cookies, CSRF).
- P2.T2 `middleware/auth.js` cookie-based; `middleware/csrf.js`; `middleware/validate.js`; `middleware/errorHandler.js`.
- P2.T3 `routes/auth.js` (csrf, register, login lockout, refresh rotation, logout, me, change-password), `routes/users.js`.
- P2.T4 `app.js` factory (helmet, cors allowlist, limits, routes, docs) and `server.js` slim startup; `sockets/socketHandler.js` authenticated.
- Verify: `cd backend && npm test` includes auth tests; no `admin123`, no `localStorage` token references.

### P3 — Graded API & authoring
- P3.T1 `routes/scenarios.js` sanitized list/get + authoring CRUD/publish with Joi.
- P3.T2 `routes/incidents.js` server grading, hints, ownership, debrief.
- P3.T3 `routes/scores.js` leaderboard/user/instructor attempts; `routes/tools.js` validation & sample flag.
- P3.T4 Socket emit on completion; update `server-wiring` and `seed-contract` tests.
- Verify: `cd backend && npm test` all pass; `cd frontend && CI=true npm run build` passes after P4.

### P4 — Frontend v2
- P4.T1 `services/api.js` cookies/CSRF/refresh; `contexts/AuthContext.js`; `Login`, `Register`, `Profile` (change password).
- P4.T2 `IncidentResponse.js` evidence locker + action selection + graded feedback + hints + debrief.
- P4.T3 `ScenarioDetail.js`, `Scenarios.js`, `Dashboard.js` adapt to sanitized scenario; `Tools.js` sample badge.
- P4.T4 `Leaderboard.js` live updates; `Instructor.js` page + route + nav; remove fake notification badge.
- Verify: `cd frontend && CI=true npm run build` passes; `npm test -- --watchAll=false` passes if tests added.

### P5 — Ops, docker, CI
- P5.T1 Backend/frontend Dockerfiles (node:20, non-root), nginx headers, compose env updates.
- P5.T2 `.env.example` files updated; `.nvmrc`, `.node-version`; `.github/workflows/security.yml`; `.github` issue/PR templates.
- P5.T3 `scripts/verify-deployment.mjs` smoke script; `scripts/seed-users.js`, `scripts/seed-scenarios.js`.
- Verify: `node --check` each script; docker config validation where available (`docker compose config` needs daemon? config works without).

### P6 — Tests
- P6.T1 Backend unit tests: grading, scenario sanitizer, password policy, tokens/csrf, seed contract.
- P6.T2 Backend API tests with `supertest` and monkeypatched models (register/login/lockout/cookies/csrf/refresh rotation/grading/hints/IDOR/RBAC/authoring).
- Verify: `cd backend && npm test` → all pass (record counts).

### P7 — Docs
- P7.T1 README rewrite (idea, architecture, quick start, API summary, security, tests, limits).
- P7.T2 `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `docs/DEPLOYMENT.md` (runbook + rollback + DR).
- P7.T3 Swagger JSDoc annotations for main routes; verify `/api-docs` not reachable in production.
- Verify: docs links resolve; README commands correspond to actual scripts.

### P8 — Audit, E2E verification, commit & push
- P8.T1 Run each phase's Verify command sequentially on final tree.
- P8.T2 Optional full-stack E2E: local PostgreSQL (already running) + Docker Compose if Colima starts, or API-level integration; capture screenshots if UI runs.
- P8.T3 Audit checklist vs plan; fix findings; commit per phase; push `main`.
- Verify: `git status` clean, `git log` shows phased commits, remote updated.

---

## 7. Risks and mitigations

- **Two databases:** kept (Postgres = identity/attempts, Mongo = scenario content). Migration script + seeds make upgrades repeatable.
- **CI account lock:** GitHub Actions cannot start (billing lock on the account). All checks are run locally and reported; workflows are updated for when billing is fixed.
- **Docker not running:** Colima is stopped. E2E tries `colima start`; if unavailable, verification uses local PostgreSQL + API tests and states this limit.
- **Scope:** authoring UI is limited to publish toggle + attempts table; full authoring via API/Swagger only.
- **Cookie auth in dev:** cookies use `SameSite=Lax`, `Secure` only when `NODE_ENV=production` unless `COOKIE_SECURE=true`; documented in DEPLOYMENT.

## 8. Definition of done

- All P1–P8 tasks verified; backend tests pass; frontend production build passes.
- No client-trusted scoring, no answer leaks, no demo credentials, no localStorage tokens.
- README + docs match implemented behaviour and commands.
- Commits pushed to `georgem66/Network-Incident-Response-Drill` `main`.
