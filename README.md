# Network Incident Response Drill Platform

A full-stack training app for practising network incident response. Students work through seeded scenarios (SQL injection, spear phishing, brute force) one response step at a time, use hints at a score penalty, inspect sample IDS/packet/log data, and track their results on a leaderboard.

- **Frontend:** React 18 (Create React App 5), Material UI 5, React Router 6, axios, react-hook-form, date-fns
- **Backend:** Node.js, Express 4, JWT auth (`jsonwebtoken` + `bcrypt`), Sequelize 6 on PostgreSQL (users, attempts), Mongoose 7 on MongoDB (scenarios), Joi validation, helmet, express-rate-limit, socket.io server

## What works

- Register / login / session restore (`/api/auth/*`) with JWT bearer tokens.
- Scenario catalogue with severity, difficulty and category filters; scenario detail with learning objectives, attack vector, IOCs and response steps.
- Start or resume an incident attempt, complete the five steps in order (`identification` → `containment` → `eradication` → `recovery` → `lessons_learned`), reveal hints (score penalty), and finish with a recorded score and elapsed time.
- Tools page backed by sample Suricata alerts, Wireshark packet captures and syslog entries, with filters, JSON export and 15s auto-refresh on syslog.
- Leaderboard of completed attempts with scenario filter; profile page showing account details and completed drills with an overall stats card.
- Backend tests (`node --test`) and a GitHub Actions CI workflow (backend tests + frontend production build).

## Repository layout

```
backend/                 Express API
  config/                Sequelize (PostgreSQL) and Mongoose (MongoDB) connections
  database/init.sql      PostgreSQL schema + demo users (admin / instructor)
  database/mongo-init.js MongoDB scenario seed (matches models/Scenario.js)
  middleware/            JWT auth, role guard, error handler
  models/                User, Scenario, ScenarioAttempt
  routes/                auth, users, scenarios, incidents, tools, scores
  sockets/socketHandler.js  Socket.io server handler (no frontend client uses it yet)
  test/                  Node test runner suites (wiring + seed contract)
frontend/                React SPA (CRA)
docker-compose.yml       Postgres, MongoDB, backend, nginx-served frontend, optional lab fixtures
docker/                  Optional network-sim / Suricata lab containers (not wired to the API)
```

## Quick start with Docker Compose

Requires Docker Engine 20+ and Compose v2.

```bash
cp .env.example .env
# edit .env: set POSTGRES_PASSWORD and JWT_SECRET (e.g. openssl rand -hex 32)
docker compose up --build
```

- Web app: http://localhost:3000 (nginx serves the production build with SPA fallback; `REACT_APP_API_URL` is baked in at build time via the `frontend` build arg).
- API: http://localhost:3001 — health check at `/health`, Swagger UI at `/api-docs` when `NODE_ENV` is not `production`.
- Postgres runs `backend/database/init.sql` on first boot and MongoDB runs `backend/database/mongo-init.js` on first boot. Compose waits for both healthchecks before starting the backend.
- The `network-sim` and `suricata` services are optional Linux-only lab fixtures (Suricata uses `network_mode: host`). They are not integrated with the API. To start only the web stack:

```bash
docker compose up --build postgres mongodb backend frontend
```

### Demo accounts

`backend/database/init.sql` seeds two accounts, both with password `admin123`:

| Username     | Role       |
|--------------|------------|
| `admin`      | `admin`    |
| `instructor` | `instructor` |

The login page displays these demo credentials. Change or remove the seeded accounts and the credential hint before exposing the app anywhere.

## Manual setup (without Docker)

Prerequisites: Node.js 18+ (CI uses Node 20), PostgreSQL 12+, MongoDB 4.4+.

1. **PostgreSQL:**

   ```bash
   createdb incident_response
   psql -d incident_response -f backend/database/init.sql
   ```

2. **MongoDB:**

   ```bash
   mongosh backend/database/mongo-init.js
   ```

3. **Backend:**

   ```bash
   cd backend
   cp .env.example .env   # set DB_* / MONGO_URI, and a real JWT_SECRET (required)
   npm ci
   npm start              # http://localhost:3001
   ```

   On startup the server authenticates to PostgreSQL, calls `sequelize.sync()` (creates tables only if missing — it does not alter existing tables), connects to MongoDB, and refuses to start if `JWT_SECRET` is unset.

4. **Frontend:**

   ```bash
   cd frontend
   cp .env.example .env   # REACT_APP_API_URL=http://localhost:3001
   npm ci
   npm start              # http://localhost:3000
   ```

## Environment variables

### Backend (`backend/.env.example`)

| Variable | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `production` disables Swagger UI |
| `PORT` | `3001` | API port |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | PostgreSQL |
| `DB_NAME` | `incident_response` | PostgreSQL database |
| `DB_USER` / `DB_PASS` | `postgres` / `postgres` | PostgreSQL credentials |
| `MONGO_URI` | `mongodb://localhost:27017/incidents` | MongoDB connection string |
| `JWT_SECRET` | — | **Required**; server exits if unset |
| `JWT_EXPIRES_IN` | `24h` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated allowlist of browser origins |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate-limit window (15 min) |
| `RATE_LIMIT_MAX_REQUESTS` | `100` | Max requests per IP per window |

### Frontend (`frontend/.env.example`)

| Variable | Default | Notes |
|---|---|---|
| `REACT_APP_API_URL` | `http://localhost:3001` | Backend origin (no `/api` suffix); inlined at build time |

### Docker Compose (root `.env.example`)

`POSTGRES_PASSWORD` and `JWT_SECRET` are required. `CORS_ORIGIN`, `REACT_APP_API_URL`, `JWT_EXPIRES_IN` and `NODE_ENV` are optional overrides.

## API

All endpoints return `{ success, message?, data? }`. Except for `/health`, `/api/auth/register` and `/api/auth/login`, `/api/*` requires `Authorization: Bearer <token>`.

| Method & path | Auth | Description |
|---|---|---|
| `GET /health` | public | Liveness, uptime, environment |
| `POST /api/auth/register` | public | Create a `student` account, returns `{ user, token }` |
| `POST /api/auth/login` | public | Returns `{ user, token }` |
| `GET /api/auth/me` | bearer | Current user from token |
| `GET /api/users/profile` | bearer | Same user record |
| `GET /api/users` | `admin` / `instructor` | List users |
| `GET /api/scenarios?severity=&difficulty=&category=` | bearer | List scenarios from MongoDB |
| `GET /api/scenarios/:id` | bearer | Scenario detail |
| `GET /api/scenarios/:id/hints?step=` | bearer | Hints for one response step |
| `POST /api/incidents` | bearer | Start or resume (`status: active`) an attempt for `{ scenarioId }` |
| `GET /api/incidents?status=` | bearer | Current user's attempts |
| `GET /api/incidents/:id` | bearer | Attempt plus its scenario |
| `PUT /api/incidents/:id/step` | bearer | Complete the current step `{ step, score }`; completing `lessons_learned` closes the attempt and records `timeTaken` |
| `POST /api/incidents/:id/hint` | bearer | Increment `hintsUsed`, deduct scenario hint penalty from score, return `{ attempt, penalty }` |
| `GET /api/tools/suricata` | bearer | Sample IDS alerts |
| `GET /api/tools/wireshark` | bearer | Sample packet capture records |
| `GET /api/tools/syslog?level=` | bearer | Sample syslog entries (optional level filter) |
| `GET /api/scores/leaderboard?scenario=&limit=` | bearer | Completed attempts ranked by score, then fastest time |
| `GET /api/scores/user` | bearer | Current user's completed attempts and aggregate stats |

## Tests and CI

```bash
# Backend (Node 18+ built-in test runner, no database needed)
cd backend && npm test

# Frontend production build (warnings fail the build when CI=true)
cd frontend && CI=true npm run build
```

`backend/test/` covers server wiring (auth middleware mounted before the five protected routers, MongoDB connect ordering, startup refusal without `JWT_SECRET`), the MongoDB seed matching the Mongoose schema, and the `ScenarioAttempt` → `User` association used by the leaderboard. `.github/workflows/ci.yml` runs these on Node 20 plus the frontend build.

## Notes and limitations

- Tool data (`/api/tools/*`) and the lab containers under `docker/` are sample/fixture data for training UI; the API does not tail live IDS, packet or syslog feeds.
- `socket.io` is initialised on the server with connection/room handlers, but no current frontend page connects to it.
- Step scores are submitted by the client (`0–100` validated server-side per step; the UI sends 20 per step); the backend does not grade answer correctness.
- `sequelize.sync()` runs without `alter`; schema changes on an existing database need a manual migration. Existing tables created from `init.sql` must match the models.
- There are no API endpoints for editing a profile/password, authoring scenarios, or admin reporting; the profile page is read-only and scenario data comes from the seed.
- Rate limiting is in-memory per backend process; tokens are stored in `localStorage`; there is no refresh-token rotation.
- Seeded demo users use the known password `admin123`; replace them before any shared deployment.
- Docker images are provided, but container builds and the Compose stack are not exercised by CI; CI covers the backend tests and the frontend production build only.

## License

MIT — see [LICENSE](LICENSE).
