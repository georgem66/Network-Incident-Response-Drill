# Deployment Runbook

## Prerequisites

- Docker Engine 20+ with Compose v2 (recommended), or Node.js 20+, PostgreSQL 14+ and MongoDB 6+ for manual deployment.
- Secrets: `POSTGRES_PASSWORD`, `JWT_SECRET` (≥ 32 random characters; `openssl rand -hex 32`).
- For HTTPS deployments: set `NODE_ENV=production` and `COOKIE_SECURE=true`.

## Environment variables

### API

| Variable | Default | Notes |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` hides API docs, enables Secure cookies by default and trust proxy |
| `PORT` | `3001` | API port |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` | `localhost`, `5432`, `incident_response`, `postgres`, `postgres` | PostgreSQL |
| `DB_SSL`, `DB_SSL_REJECT_UNAUTHORIZED` | off, `true` | TLS for managed PostgreSQL |
| `MONGO_URI` | `mongodb://localhost:27017/incidents` | MongoDB connection string |
| `JWT_SECRET` | — | **Required**; ≥ 32 characters in production, ≥ 16 otherwise |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access cookie/JWT lifetime |
| `REFRESH_TOKEN_DAYS` | `7` | Refresh token lifetime |
| `COOKIE_SECURE` | `true` in production, else `false` | Add the `Secure` flag to cookies |
| `COOKIE_DOMAIN`, `COOKIE_SAME_SITE` | —, `lax` | Optional cookie scoping |
| `CORS_ORIGIN` | `http://localhost:3000,http://127.0.0.1:3000,http://localhost:4173,http://127.0.0.1:4173` | Comma-separated browser origins; include the exact URL you open (3000 = dev/Docker, 4173 = Vite preview) |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate-limit window (15 min) |
| — | fixed | Guest demo: 10 new sessions per IP per window; auth endpoints: 20; global API: 300 |
| `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | `admin`, `admin@ir-drill.local`, generated | Used only by `npm run seed:users` |
| `INSTRUCTOR_USERNAME`, `INSTRUCTOR_EMAIL`, `INSTRUCTOR_PASSWORD` | — | Optional second bootstrap account |

### Frontend (build time)

| Variable | Default | Notes |
| --- | --- | --- |
| `VITE_API_URL` | empty | Optional API origin without `/api`, inlined by Vite at build time. Empty uses same-origin `/api` and `/socket.io`, proxied to the backend by Vite (dev) or nginx (Docker). Set it only when the API is on a different origin. |

## Deploy with Docker Compose

```bash
cp .env.example .env      # set POSTGRES_PASSWORD and JWT_SECRET
docker compose up -d --build postgres mongodb backend frontend
docker compose ps         # wait until postgres, mongodb, backend and frontend are healthy
```

What happens on first start:

- PostgreSQL runs `backend/database/init.sql` (idempotent schema v2, no seeded accounts).
- MongoDB runs `backend/database/mongo-init.js` (five v2 scenarios, including two AI incidents, with evidence and answer keys).
- Backend waits for both healthchecks, then syncs models and listens on `:3001`.
- Frontend nginx serves the Vite production build (`frontend/dist`) on `:3000` and proxies `/api` and `/socket.io` (with WebSocket upgrade) to the `backend` container. The browser only talks to its own origin, so cookies, CSRF and the leaderboard socket work from both `http://localhost:3000` and `http://127.0.0.1:3000`.
- `network-sim` and `suricata` are optional Linux lab fixtures behind the `lab` profile. Start them with `docker compose --profile lab up -d`; they are not needed for the app.

Create admin/instructor accounts:

```bash
docker compose exec backend sh -lc "ADMIN_PASSWORD='ChooseAStrong9Pass!' npm run seed:users"
# optional instructor:
docker compose exec backend sh -lc "INSTRUCTOR_USERNAME=instructor INSTRUCTOR_PASSWORD='AnotherStrong9Pass!' npm run seed:users"
```

Reload scenarios at any time:

```bash
docker compose exec backend npm run seed:scenarios
```

## Deploy manually (or to a PaaS)

1. Provision PostgreSQL and MongoDB; restrict network access to the API host.
2. On the API host:
   ```bash
   cd backend
   cp .env.example .env   # set production values
   npm ci --omit=dev
   npm run db:migrate
   npm run seed:scenarios
   ADMIN_PASSWORD='...' npm run seed:users
   npm start
   ```
3. Build and serve the frontend:
   ```bash
   cd frontend
   npm ci
   VITE_API_URL=https://api.example.com npm run build
   # serve dist/ with nginx using frontend/nginx.conf as the guide
   ```
   Update `connect-src` in the nginx Content-Security-Policy to your API origin.
4. Put both behind HTTPS (load balancer or reverse proxy) and set `COOKIE_SECURE=true`, `NODE_ENV=production`, `CORS_ORIGIN=https://app.example.com`.

## Verify a deployment

```bash
node scripts/verify-deployment.mjs https://api.example.com
```

Checks: health 200 with `status=ok`, helmet headers present and `X-Powered-By` absent, unauthenticated `/api/scenarios` returns 401, CSRF-less login returns 403, `/api/auth/csrf` issues a readable `ir_csrf` cookie, CORS preflight allows `WEB_ORIGIN` (default `http://localhost:3000`) with credentials, invalid login returns 401, and reports whether `/api-docs` is enabled.

Then run the manual drill flow in [TESTING.md](TESTING.md#manual-end-to-end-check-docker-compose).

## Rollback procedure

Rollback is tiered by scope. Prefer the smallest tier that fixes the problem.

1. **Code-only rollback** (no schema or seed change):
   - Re-deploy the previous release tag/image or `git checkout <previous-tag>` and rebuild.
   - Verify with `scripts/verify-deployment.mjs`.
2. **Code + scenario content rollback**:
   - Check out the previous tag, then `npm run seed:scenarios` (it replaces the `scenarios` collection from that tag's `mongo-init.js`). Existing attempts store their scored `stepResults`, so they remain readable; in-flight attempts on changed scenarios should be restarted.
3. **Database schema rollback**:
   - The v2 migration is additive (new columns with defaults, new `refresh_tokens` table). The previous backend ignores them, so a code rollback does not require dropping columns.
   - Dropping is optional and manual: `ALTER TABLE users DROP COLUMN failed_login_attempts, DROP COLUMN locked_until; ALTER TABLE scenario_attempts DROP COLUMN speed_bonus, DROP COLUMN step_results, DROP COLUMN hint_usage; DROP TABLE refresh_tokens;`
   - Back up before any destructive rollback (see below).

## Backup and restore

| Component | Backup | Restore |
| --- | --- | --- |
| PostgreSQL | `docker compose exec postgres pg_dump -U postgres incident_response > backup-$(date +%F).sql` (daily, keep 14 days) | `docker compose exec -T postgres psql -U postgres incident_response < backup-YYYY-MM-DD.sql` |
| MongoDB | `docker compose exec mongodb mongodump --db incidents --archive=/data/db/backup-$(date +%F).archive` then copy out of the container | `docker compose exec -T mongodb mongorestore --db incidents --archive < backup.archive` |
| Configuration | Store `.env`/secrets in your secret manager, not in git | Recreate `.env` from the secret manager |

RPO target for a portfolio deployment: 24 hours (daily backups). RTO: under 1 hour (rebuild from compose + restore both dumps + seed users).

Test the restore path monthly on a copy of the stack: `docker compose down`, start fresh volumes, restore both dumps, run the smoke test and one drill.

## Full rebuild from scratch

```bash
git clone <repo> && cd Network-Incident-Response-Drill
cp .env.example .env    # set secrets
docker compose up -d --build postgres mongodb backend frontend
docker compose exec backend sh -lc "ADMIN_PASSWORD='...' npm run seed:users"
node scripts/verify-deployment.mjs http://localhost:3001
```

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| API exits with `JWT_SECRET must be set` / `at least 32 characters` | Missing or short secret | Set `JWT_SECRET` in `.env` / environment |
| API exits with `Unable to start server` on Postgres | Wrong DB credentials or DB not healthy | Check `docker compose ps`, `POSTGRES_PASSWORD`, `DB_*` |
| Frontend shows network errors and `/health` on port 3001 does not answer | Backend is not running, or you opened the Vite dev URL while the API is down | Start the backend (`npm run dev` in `backend/`, or `docker compose up -d`) and check `http://localhost:3001/health`. In dev/preview, the frontend proxies `/api` to port 3001. |
| Login succeeds but next request returns 403 CSRF | `ir_csrf` cookie missing or header not sent | Call `GET /api/auth/csrf` before mutations; check cookies are not blocked; frontend sends `X-CSRF-Token` automatically |
| Frontend loads but data does not load (CORS or 403 "Origin not allowed") | Browser origin is not in `CORS_ORIGIN` (for example you opened `http://127.0.0.1:3000` while `.env` only lists `http://localhost:3000`), or a custom `VITE_API_URL` points to the wrong host | Add every URL you open to `CORS_ORIGIN` (comma-separated) and restart the backend. Leave `VITE_API_URL` empty for the built-in same-origin proxy. |
| Cookies not sent between web and API origins | Cross-site cookie rules (split deployment only) | Serve web and API on the same registrable domain (e.g. `app.example.com` + `api.example.com`), use HTTPS and `COOKIE_SECURE=true`, set `CORS_ORIGIN` to the exact web origin |
| Leaderboard shows "Live updates offline" | Socket.IO handshake rejected (no/expired access cookie) or blocked by proxy | Log in again; ensure WebSocket upgrade headers pass through the proxy; check `CORS_ORIGIN` |
| `npm run seed:users` rejects password | Password policy | Use ≥ 10 chars with upper, lower case and a digit |
| `npm run db:migrate` fails on an existing database | Insufficient privileges or extension missing | Run as the database owner; ensure `pgcrypto` is available |
| Old v1 scenarios return 409 on start | Scenario lacks `schemaVersion: 2` content | Run `npm run seed:scenarios` to replace them with v2 scenarios |
| GitHub Actions jobs do not start | Account billing lock (not a code failure) | Run the local commands in `docs/TESTING.md`; Actions resume once billing is resolved |
