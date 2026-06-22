# Production deployment guide

## Pre-flight checklist

- [ ] `NODE_ENV=production`
- [ ] `SEED_DEMO=false`
- [ ] `ALLOW_SIMULATION_COUNTS=false`
- [ ] `ENABLE_DEMO_FEATURES=false`
- [ ] `NEXT_PUBLIC_ENABLE_DEMO_FEATURES=false`
- [ ] Strong `NEXTAUTH_SECRET` (64+ random characters)
- [ ] Non-default `STORAGE_ACCESS_KEY` / `STORAGE_SECRET_KEY`
- [ ] `AI_SERVICE_API_KEY` set (same value on web, worker, and ai-service)
- [ ] `NEXTAUTH_URL` and `NEXT_PUBLIC_APP_URL` set to your HTTPS domain
- [ ] TLS terminated in front of the web app (reverse proxy / load balancer)
- [ ] Postgres and Redis **not** exposed to the public internet

## Deploy with Docker

```bash
cp .env.example .env
# Edit .env with production values

docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The production overlay:

- Applies `prisma migrate deploy` before starting web
- Sets `restart: unless-stopped`
- Hides internal service ports (only web :3000 published)
- Forces simulation and demo flags off

## Database migrations

Development:

```bash
cd web
npm run db:migrate:dev
```

Production:

```bash
cd web
npm run db:migrate
```

## Backups

```powershell
.\scripts\backup.ps1
```

Schedule this on your host or use managed Postgres/Spaces snapshots.

## Hybrid laptop mode (consultants)

1. Run `setup.bat` once
2. Open web app → **Start counting engine**
3. AI runs locally; cloud hosts web + database only

Set `NEXT_PUBLIC_LOCAL_ENGINE_URL=http://127.0.0.1:3939` in `web/.env`.

## Email (invites & password reset)

Configure SMTP in `.env`:

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM=noreply@yourfirm.ca
```

Without SMTP, emails are logged to the server console (dev only).

## Health checks

- Web: `GET /api/health` (DB + Redis + AI)
- AI: `GET http://ai-service:8000/health`

## Support runbook

| Issue | Action |
|-------|--------|
| Stuck processing | Check worker logs; stale jobs auto-recover after 2h |
| Simulated counts | Verify `ALLOW_SIMULATION_COUNTS=false` and AI service reachable |
| Session invalid after suspend | Expected — user must sign in again |
| Prisma field errors | Stop app → `npx prisma generate` → restart |
