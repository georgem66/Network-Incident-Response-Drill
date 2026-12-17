# Testing Strategy

## Commands

```bash
# Backend: 6 suites, 44 tests — no database or network needed
cd backend && npm test

# Frontend: lint (zero warnings) and production build (Vite)
cd frontend && npm run lint && npm run build

# Deployment smoke test against a running API
node scripts/verify-deployment.mjs http://localhost:3001
```

## Pyramid

| Level | Scope | Tooling | Where |
| --- | --- | --- | --- |
| Unit | Grading arithmetic, speed bonus, score clamping, scenario sanitization, content validation, password policy, token/cookie/CSRF helpers | `node:test`, `assert/strict` | `backend/test/grading.test.cjs`, `scenarios.test.cjs`, `security.test.cjs` |
| Contract / API | Full Express app through HTTP: auth cookies, CSRF, lockout, refresh rotation, grading flows, IDOR, RBAC, authoring, leaderboard | `node:test` + `supertest` with monkeypatched Sequelize/Mongoose models (in-memory stores) | `backend/test/api.test.cjs` |
| Schema contract | Seed scenarios validate against the Mongoose `Scenario` schema and content validator; PostgreSQL columns/associations exist on models | `node:test` | `backend/test/seed-contract.test.cjs` |
| Startup wiring | Fail-fast `JWT_SECRET` checks, DB/Mongo connection ordering, listen only after dependencies, auth middleware mounted before protected routers | `node:vm` + `createApp()` | `backend/test/server-wiring.test.cjs` |
| E2E / smoke | Health, security headers, CSRF, CORS preflight, login rejection | `fetch` script | `scripts/verify-deployment.mjs` |
| Manual / UI | Docker Compose stack, registration → drill → grading → leaderboard flow | Browser | documented below |

## Backend suite map

### `grading.test.cjs` (8 tests)
- Phase order and `getNextStep`.
- Default scoring totals 100 (`5 × 16 + 20`).
- Full-correct phase = 16 points.
- Partial credit and wrong-answer penalty: 2/3 correct → 11; 3 correct + 1 wrong → 13; 1 correct + 2 wrong → 0; wrong only → 0.
- Unknown action IDs rejected with status 400.
- Speed bonus boundaries: par (full), par + 1s (half), 1.5× par (half), 1.5× par + 1s (zero).
- Worked example: 72 earned − 2 hint + 20 speed = 90/100.
- Score clamps to `[0, maxScore]`.

### `scenarios.test.cjs` (7 tests)
- Five seed scenarios (including the two AI incidents), 6 evidence artifacts each, ≥5 options and ≥2 correct actions per phase, perfect run = 80 + 20 = 100.
- Public scenario strips `correctActionIds`, `hints`, `explanation`, `indicatorsOfCompromise`; keeps public action options and evidence.
- Summary view omits evidence and phases.
- Author view includes hidden answer data.
- `getRevealedHints` caps at available hints and never reveals unpaid hints.
- `validateScenarioContent` reports missing phases, unknown correct IDs and all-correct options.

### `security.test.cjs` (7 tests)
- Password policy acceptance/rejection; generated bootstrap passwords pass.
- Access token issuer/audience/type checks; forged token type and expired token rejected.
- Refresh token length/hash determinism; CSRF token format; timing-safe compare.
- Cookie header parsing for the Socket.IO handshake.
- Cookie attributes: `HttpOnly` on access/refresh, not on CSRF; paths `/` and `/api/auth`; `Secure` when `COOKIE_SECURE=true`; clearing uses `Max-Age=0`.
- CSRF middleware: safe methods pass; missing/mismatched token → 403; evil Origin → 403; matching token + allowed Origin → 200.

### `api.test.cjs` (15 tests)
1. Unauthenticated API → 401; CSRF-less mutation → 403; wrong token → 403; bad Origin → 403.
2. Register weak password → 400; strong password → 201; `role`/`isActive` injected in body ignored; cookies set; `/auth/me` works; duplicate → 409.
3. Five failed logins set `lockedUntil`; correct password then returns 423.
4. Login updates `lastLogin`; profile update; logout revokes refresh tokens and `/auth/me` returns 401.
5. Refresh rotation issues a new refresh token; reusing the old token returns 401 and revokes every session.
6. Change password: weak → 400, wrong current → 401, same password → 400, success revokes old sessions and only the new password logs in.
7. Scenario list/detail contain no answer keys, hints, explanations or IOCs; `/hints` endpoint → 404.
8. Full drill: start, resume, hints (penalty 2, max 2, third → 400), submit client `score: 100` ignored, partial step = 11, missed answers revealed, out-of-order → 409, resubmit → 409, invalid action → 400; remaining phases 16 each; final score `75 − 4 + 20 = 91`; socket event emitted; debrief has 5 steps and IOCs; late hint/step → 400.
9. IDOR: other user gets 404 for read and step submit.
10. RBAC: student blocked from authoring, user list, all-attempts; instructor create/update/publish; student cannot see unpublished; instructor cannot delete; admin can; content errors returned as 400; user list hides password hashes.
11. Leaderboard ranks by score, user stats, instructor all-attempts, invalid limit → 400.
12. Deleting a scenario with attempts → 409.
13. Tools endpoints return `sample: true`; invalid syslog level → 400.
14. Every seeded scenario can be started and completed through the API with a perfect score and a five-step debrief.

### `seed-contract.test.cjs` (3 tests)
- Seed scenarios pass Mongoose validation, have objectives/hints/options/correct answers/explanations.
- Model rejects content whose correct IDs are not options.
- Associations and new columns exist (`stepResults`, `hintUsage`, `speedBonus`, `failedLoginAttempts`, `lockedUntil`).

### `server-wiring.test.cjs` (4 tests)
- Missing `JWT_SECRET` → exit 1 before any DB connection.
- Short `JWT_SECRET` in production → exit 1.
- PostgreSQL then MongoDB then listen ordering (pending promises stop startup).
- Five protected routers each mounted directly after `authMiddleware`.

## Manual end-to-end check (Docker Compose)

```bash
cp .env.example .env   # set POSTGRES_PASSWORD and JWT_SECRET
docker compose up -d --build postgres mongodb backend frontend
docker compose exec backend sh -lc "ADMIN_PASSWORD='ChooseAStrong9Pass!' npm run seed:users"
node scripts/verify-deployment.mjs http://localhost:3001
```

Then in a browser at <http://localhost:3000> (or <http://127.0.0.1:3000>, the URL Vite prints when you run `npm run dev`):

1. Click **Start the free guest demo** on the login page → dashboard loads as a guest with no personal data entered. Register a student in a second browser → dashboard loads, no shared demo credentials exist.
2. Open **SQL Injection Attack** → start drill → Evidence Locker shows 6 artifacts you can filter and expand.
3. Select 2 of the 3 correct actions → submit → 11/16 with the missed action and debrief shown.
4. Use a hint → score drops by 2 and only one hint text appears.
5. Complete all phases → final alert shows score, time and speed bonus; debrief lists IOCs.
6. Open **Leaderboard** → your completed attempt appears; complete another drill in a second browser and watch the row update without a manual refresh.
7. Log in as the seeded admin → **Instructor** page lists attempts and publish switches.

## Gaps

- No browser automation (Playwright/Cypress) is checked in; UI is verified manually and the frontend lint + production build are part of CI.
- API tests use in-memory fakes for Sequelize/Mongoose rather than a live database. The Docker Compose path exercises the real databases; a CI service-container integration job is a sensible next step.
- GitHub Actions workflows are defined but were blocked on the owner's account by a billing lock; all checks were run locally.
