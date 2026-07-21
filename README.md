# JustCarrera

Premium fitness platform for trainers and clients. Dark "GTA VI" aesthetic,
API-first headless architecture, fully Dockerized.

## Stack

| Layer | Tech |
|---|---|
| Edge | Nginx gateway (rate limiting, TLS termination point) |
| Frontend | React 18 + Vite + Tailwind (dark theme, neon pink→amber accents) |
| Backend | FastAPI (Python 3.12), JWT via HttpOnly cookies + Bearer for future mobile |
| Database | PostgreSQL 16 + PostGIS (live location, ST_DWithin nearby queries) |
| Cache/limits | Redis (token-bucket rate limiting, YouTube lookup cache) |
| AI | Claude API server-side (workout generation + vision machine scanner) |

## Quick start

```bash
cp .env.example .env      # fill in JWT_SECRET, API keys
docker compose up -d --build
# open http://localhost
```

API docs (dev): http://localhost/api/docs

## Features

- **Unified auth** — signup/login with email, username, or phone + password; Google Sign-In; role-based routing (trainer vs client).
- **9-screen client onboarding** — goals, habits, experience, gym/equipment setup, schedule, body stats, attribution.
- **AI Workout Engine** — trainer writes a prompt, Claude returns a structured program mapped to the equipment database (5/day token bucket).
- **Machine scanner** — client snaps a photo; Claude vision identifies the machine and adds it to their equipment profile.
- **Crowded Gym Fallback** — machine occupied? One tap swaps the exercise to a mapped alternative.
- **YouTube guides** — vertical short-form "How to {exercise}" previews, cached 7 days.
- **Go Live / Ghost Mode** — PostGIS-backed live map of friends training within 500m. Ghost Mode is the default; ghosting wipes the stored position.

## Progress log

Session-to-session state lives in `progress.txt` (append-only). Read it before
resuming work.
