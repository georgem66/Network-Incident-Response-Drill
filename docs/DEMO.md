# Demo walkthrough

This guide shows how to try the platform locally with no account and no personal information. No public hosted instance is online right now; run the stack on your machine with the steps below.

## 1. Start the app

### Docker Compose

```bash
cp .env.example .env
# Set POSTGRES_PASSWORD and JWT_SECRET (openssl rand -hex 32) in .env
docker compose up -d --build
```

Open <http://localhost:3000>. The first boot seeds the five v2 scenarios. To create an instructor or admin account:

```bash
docker compose exec backend sh -lc "ADMIN_PASSWORD='ChooseAStrong9Pass!' npm run seed:users"
```

### Manual setup

```bash
# Terminal 1 — API
cd backend
cp .env.example .env     # set DB_*, MONGO_URI, JWT_SECRET, CORS_ORIGIN
npm ci
npm run db:migrate
npm run seed:scenarios
npm run dev              # http://localhost:3001

# Terminal 2 — web app
cd frontend
cp .env.example .env     # optional: VITE_API_URL is empty for the same-origin /api proxy
npm ci
npm run dev              # http://127.0.0.1:3000 (also works as http://localhost:3000)
```

## 2. Try the free guest demo

1. Open <http://localhost:3000/login>.
2. Click **Start the free guest demo**. You get a temporary student session (`guest...@demo.local`) with no name, email or password from you. The server creates a new guest for each click and rate-limits requests to 10 sessions per 15 minutes per IP.
3. The Dashboard lists five scenarios: SQL injection, phishing with ransomware, SSH brute force, prompt injection in a support AI assistant, and an AI operations agent accident. Click **Start** on **SQL Injection Attack on Web Application** to enter the drill directly.

![Login page with the free demo button](screenshots/01-login.png)

## 3. Run a drill

1. If you open a scenario detail page, review the briefing, objectives and the five response phases, then click **Start Incident Response**. (The Start buttons on Dashboard and Scenarios start the drill directly.)
2. The drill workspace shows the five-phase workflow on the left and the **Evidence Locker** on the right. Open evidence items and use the filters (`ALL`, `IDS ALERTS`, `SYSLOG`, `PACKET CAPTURE`) to find the facts you need.
3. In each phase (`Identification → Containment → Eradication → Recovery → Lessons Learned`), select every action that applies and submit. The server grades the phase:
   - Correct picks earn points. Wrong picks reduce the score.
   - The reference answer, missed actions and explanation are shown after you submit that phase.
   - The next phase unlocks only after the current one is submitted.
4. Stuck? Click **Use Hint**. Each scenario has two hints per phase; each hint costs 2 points.
5. Finish the final phase. A speed bonus (up to 20 points) is added when you finish within the estimated time. The completed drill then shows the **Debrief: Indicators of Compromise**, the score, hints used, speed bonus and progress summary.

![Drill workspace with phases and Evidence Locker](screenshots/02-drill.png)

![Completed drill debrief with score, IOC list and progress summary](screenshots/03-debrief.png)

## 4. Open the leaderboard

Go to **Leaderboard**. Completed attempts are ranked by score, then by fastest completion. New completions appear automatically over an authenticated Socket.IO connection (`Live updates on`).

![Leaderboard with live updates](screenshots/04-leaderboard.png)

## What the demo does not show

- Guest accounts cannot author scenarios. Scenario authoring is available through the API for instructor/admin accounts.
- No data is public. Everything runs on your machine; the guest row on your local leaderboard uses a generated `guest...@demo.local` account.
