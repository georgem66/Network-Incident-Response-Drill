# Contributing

Thanks for your interest in IR Drill Range. Contributions are welcome: bug fixes, new scenarios, docs, tests and security hardening.

## Quick workflow

1. Open an issue for bugs or bigger changes, so the approach can be agreed first.
2. Fork the repository and create a branch: `git checkout -b fix/short-description`.
3. Follow the coding style of the file you edit. Keep changes focused.
4. Add or update tests for logic you change.
5. Run the local checks (below). All must pass.
6. Open a pull request and fill in the template.

## Local checks

```bash
cd backend && npm test                          # 43 node:test tests, no database needed
cd frontend && npm run lint && npm run build    # ESLint zero warnings + Vite production build
node scripts/verify-deployment.mjs http://localhost:3001   # optional, against a running API
```

Quick start and manual setup are in [README.md](README.md). Manual end-to-end steps are in [docs/TESTING.md](docs/TESTING.md).

## Adding a scenario (no backend code needed)

Scenario content is data, not code:

- Seed content lives in `backend/database/mongo-init.js`. It must pass `npm run seed:scenarios` and the schema tests.
- Instructors and admins can also create scenarios through `POST /api/scenarios` (full content schema is in Swagger at `/api-docs`, non-production only).
- Every phase needs an objective, at least one hint, at least three action options, at least one correct option that exists in the options, at least one wrong option and an explanation.
- Keep five phases: `identification`, `containment`, `eradication`, `recovery`, `lessons_learned`.
- Never put answer keys or indicators of compromise in labels, evidence or titles: students see those before they answer.

## Rules for code changes

- **Grading stays on the server.** Never accept a score, earned points or correctness flag from the client.
- **Sanitize responses.** Student-facing payloads go through `toPublicScenario()` / the attempt serializer. Add tests when you add fields.
- **Validate every input** with Joi in `middleware/validate.js`. Strip unknown fields.
- **No secrets in git.** Use `.env.example` for names and defaults only.
- **Keep dependencies small.** Prefer existing packages in the project. New dependencies must be justified in the pull request.
- **Security changes** need a test in `backend/test/security.test.cjs` or `api.test.cjs`. Do not weaken checks to make a test pass.
- **Docs** should match behaviour. Update README, Swagger (`backend/config/openapi.js`) and `docs/` when API rules or environment variables change.

## Commit and pull request style

- Write short, active commit subjects that say why.
- One topic per pull request where possible.
- Link related issues (`Fixes #123`).
- Note any checks you could not run and why.

## Security reports

Do not use public issues for vulnerabilities. Follow [SECURITY.md](SECURITY.md).

## Code of conduct

Participation is covered by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
