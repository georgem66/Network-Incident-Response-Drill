# Task for OpenCode (plan only, do not edit files)

Repository: Network Incident Response Drill Platform (Node/Express + PostgreSQL/Sequelize + MongoDB/Mongoose backend, React 18 CRA + MUI frontend, Docker Compose).

Read README.md, backend/ (server.js, routes, models, middleware, database seeds, tests, Dockerfile), frontend/src, docker-compose.yml and .github/workflows/ci.yml.

The owner wants to improve this public portfolio project "from start to finish", including security. Current weaknesses noted:
- Grading is client-side: PUT /api/incidents/:id/step accepts arbitrary score 0-100; checkboxes do nothing; hints are fully readable via GET /api/scenarios/:id/hints.
- JWT in localStorage; no refresh/revocation; demo account admin/admin123 seeded and shown on login page; password min length 6; no lockout.
- Socket.IO unauthenticated, broadcasts fake random alerts, unused by frontend.
- Static fixture tool data not tied to scenarios; dual DB (PG for users/attempts, Mongo for scenarios) lacks migrations.
- Sparse tests; no authoring workflow; weak validation on params/queries.

Produce a design proposal in Markdown (<= 250 lines):
1. Improved product idea and how a drill works end to end (evidence-driven, server-graded, step decisions, explanations, hints, speed bonus).
2. Data model changes: Mongoose scenario schema fields, PostgreSQL tables/columns (users lockout, refresh tokens, attempt step results), seed content plan (3 scenarios, evidence artifacts, action options + hidden correct answers, explanations).
3. API contract: endpoints, request/response shapes, which fields are stripped from public responses, RBAC rules, Socket.IO events with cookie auth.
4. Security controls list mapped to concrete implementation points.
5. Frontend changes: cookie auth with withCredentials, CSRF header, new drill UI (evidence viewer, action selection, grading feedback), live leaderboard, admin/instructor authoring page (optional scope call).
6. Test strategy with exact frameworks and example test cases (backend unit/integration, frontend).
7. Delivery phases with dependencies and risks.
Keep it concrete and prioritized. Note anything that should be cut to keep the deliverable finishable.
