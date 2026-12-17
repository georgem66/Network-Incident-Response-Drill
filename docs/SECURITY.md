# Security Model

## What this app protects

1. **Answer integrity** — scores must come from server grading, not from client input.
2. **Account security** — passwords, sessions and brute-force resistance.
3. **Student privacy** — attempts are visible only to their owner and to instructor/admin roles.
4. **Scenario content** — hidden answer keys, hints and IOCs must not reach students before they earn them.

## Threat model and controls

| Threat | Control | Where |
| --- | --- | --- |
| Student edits the request and posts a score | Step endpoint accepts only `step` + `selectedActionIds`; score is recomputed from stored `stepResults`, `hintsUsed`, `speedBonus` | `routes/incidents.js`, `services/grading.js` |
| Answer key leaks in API responses | `toPublicScenario()` strips hints, `correctActionIds`, explanations and IOCs; hint text is served only one at a time via the attempt endpoint; the old hints endpoint is removed | `services/scenarios.js`, `routes/scenarios.js`, `routes/incidents.js` |
| Student reads another student's attempt | Every attempt query includes `userId: req.user.id`; other users get `404` | `routes/incidents.js` |
| Student escalates role | Public register forces `role: 'student'`; Joi strips unknown fields | `routes/auth.js`, `middleware/validate.js` |
| Student calls instructor/admin endpoints | `requireRole(['instructor','admin'])` on user list, authoring, publish and all-attempts; admin-only delete | `middleware/auth.js`, routes |
| XSS steals session token | Access and refresh tokens live in `httpOnly` cookies; the page never reads them; no `localStorage` tokens | `services/tokens.js`, `frontend/src` |
| CSRF on state-changing requests | Double-submit token: `X-CSRF-Token` must equal the `ir_csrf` cookie; `Origin` header checked against `CORS_ORIGIN` allowlist | `middleware/csrf.js` |
| Refresh token theft/replay | Refresh tokens are 48 random bytes, stored only as SHA-256 hashes, rotated on use; presenting a revoked token revokes all sessions for that user | `routes/auth.js`, `models/RefreshToken.js` |
| Password guessing / credential stuffing | Minimum 10 chars with upper, lower case and a digit; common-password deny list; bcrypt cost 12; lockout after 5 failures for 15 minutes; generic errors; timing equalisation for unknown usernames; 20 requests/15 min on auth endpoints | `services/password.js`, `routes/auth.js`, `app.js` |
| Default/demo credentials | No seeded accounts in `init.sql` and no shared demo passwords; the guest demo endpoint creates a unique throw-away student session with a random password, no personal data, a 10-per-15-minute IP limit and no authoring rights; `seed:users` requires policy-compliant passwords or generates a random one printed once | `database/init.sql`, `routes/auth.js`, `app.js`, `scripts/seed-users.js` |
| Weak JWT secret | Server refuses to start without `JWT_SECRET`; production requires at least 32 characters; access tokens carry issuer, audience and `tokenType: access` | `server.js`, `services/tokens.js` |
| Injection (SQL/NoSQL) | Sequelize ORM with bound parameters; Mongoose casts `_id`, which is slug-validated by Joi; all inputs validated with Joi and unknown keys stripped | `middleware/validate.js`, routes |
| Large bodies / DoS | JSON and URL-encoded body limit 100 KB; global 300 requests/15 min per IP; auth 20/15 min | `app.js` |
| Missing security headers | Helmet (CSP enabled in production, no `X-Powered-By`); nginx adds CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy | `app.js`, `frontend/nginx.conf` |
| Unauthenticated Socket.IO abuse | Handshake verifies the access cookie; clients can only join `leaderboard`; no client-triggered broadcasts; fake alert timer removed | `sockets/socketHandler.js` |
| Cross-origin requests | Strict origin allowlist with credentials; unlisted origins get 403 | `config/security.js`, `middleware/csrf.js` |
| Error leakage | Central handler returns safe messages, hides stack traces and internal details; 5xx logs contain no request bodies or secrets | `middleware/errorHandler.js` |
| Secret leakage in git | `.env*` ignored; only `.env.example` template files are tracked; gitleaks workflow | `.gitignore`, `.github/workflows/security.yml` |
| Vulnerable dependencies | `npm audit --audit-level=high` in the security workflow (weekly and on push/PR) | `.github/workflows/security.yml` |

## Session details

- `ir_access`: JWT (`HS256`), 15 minutes (`JWT_ACCESS_EXPIRES_IN`), `httpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production or when `COOKIE_SECURE=true`.
- `ir_refresh`: random opaque token, 7 days (`REFRESH_TOKEN_DAYS`), `httpOnly`, `SameSite=Lax`, `Path=/api/auth`, stored hashed in `refresh_tokens`.
- `ir_csrf`: random 64-hex token, not `httpOnly` (the SPA reads it), `SameSite=Lax`, `Path=/`.
- Cookies can be scoped with `COOKIE_DOMAIN` and `COOKIE_SAME_SITE` when deploying behind a shared domain.
- Logout revokes the refresh token and clears all three cookies. Password change revokes all of the user's refresh tokens and starts a new session.

## Deployment hardening checklist

- [ ] Serve behind HTTPS; set `NODE_ENV=production` and `COOKIE_SECURE=true`.
- [ ] Set a unique `JWT_SECRET` (≥ 32 chars) and strong database passwords in a secret manager.
- [ ] Set `CORS_ORIGIN` to the exact web origin(s) you open in a browser. By default the frontend calls the API on its own origin and nginx proxies `/api` and `/socket.io`, so the CSP keeps `connect-src 'self' ws: wss:`. For a split API origin, add that origin to `connect-src` and `CORS_ORIGIN`.
- [ ] Restrict PostgreSQL and MongoDB to the private network (do not publish their ports publicly).
- [ ] Replace in-memory rate limiting with a shared store (Redis) if you run more than one API replica.
- [ ] Add monitoring/alerting for 5xx responses, repeated 401/423 responses and dependency audits.
- [ ] Back up PostgreSQL and MongoDB; test restores (see [DEPLOYMENT.md](DEPLOYMENT.md)).

## Guest demo accounts

- `POST /api/auth/demo` creates `guest<16 hex>` users with `@demo.local` email, a random 52-character password and role `student`. No data comes from the visitor.
- Limits: 10 demo sessions per 15 minutes per IP; the global 300 requests/15 minutes limit still applies.
- Guests can do every drill action and appear on the leaderboard. They cannot author, publish, delete or list other users.
- Guest accounts are real database rows. For a long-running public demo, delete old guest rows with `UPDATE users SET is_active = false WHERE username LIKE 'guest%' AND created_at < NOW() - INTERVAL '7 days';` or schedule a cleanup.

## Known limitations (accepted for a portfolio build)

- Access tokens are stateless JWTs and remain valid until expiry (15 minutes) after logout; refresh tokens are revoked immediately.
- Rate limiting is per backend process and in-memory.
- CSRF uses SameSite=Lax cookies plus double-submit; it is not a signed token scheme.
- No email verification, password reset, OAuth or MFA flows.
- Scenario authoring has no audit log of who changed what.
- The Tools endpoints return static sample data.
- Email/notification features are not implemented.

## Reporting

Please open a private security advisory on the repository or contact the owner directly. Do not open public issues for vulnerabilities.
