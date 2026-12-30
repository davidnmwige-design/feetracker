# Elimu Pay Deployment Guide

## Environments

| Environment | URL | Branch | Database |
|---|---|---|---|
| **Production** | https://feetracker-seven.vercel.app | `main` | Neon `main` branch |
| **Staging** | Vercel preview URL (auto-assigned) | `staging` | Neon `staging` branch |

## Deployment Process

1. Create a feature branch from `main`:
   ```
   git checkout -b feature/my-feature
   ```
2. Make and commit changes
3. Merge into `staging` and push — Vercel auto-deploys a preview
4. Test on the staging preview URL
5. If all tests pass, open a PR from feature branch → `main`
6. Merge to `main` — Vercel auto-deploys to production

## Environment Variables

See `.env.example` for all required variables.

For staging, copy `.env.staging` values into Vercel → Project Settings → Environment Variables
and scope them to the **Preview** environment only.

Staging overrides:
- `NEXT_PUBLIC_IS_STAGING=true` — shows the red staging banner
- `DARAJA_ENV=sandbox` — uses Safaricom sandbox API
- `DATABASE_URL` — must point to a separate Neon staging branch

## Database

**Production:** Neon `main` branch  
**Staging:** Create a Neon branch at neon.tech → your project → Branches → New Branch

The build does **not** change the database. It used to run
`prisma db push --accept-data-loss` on every deployment, which lets Prisma drop
columns or tables, and their data, whenever the schema file and the live
database disagree. Schema changes are now applied on purpose, before the
deployment that needs them:

1. Check the change against a Neon branch copied from production first.
2. Run `npx prisma db push` (never with `--accept-data-loss`) against the
   database you mean, with `DATABASE_URL` set for that database only. If Prisma
   warns that data would be lost, stop and plan the change.
3. Then deploy the code.

### Moving to versioned migrations (EP-2)

`prisma/migrations` now rebuilds the current schema on an empty database:
the three May migrations plus `20261231000000_catch_up_with_db_push`, which
holds everything that went in through `db push` since. `npm run
db:check-migrations` proves it against a local Postgres (it refuses any host
but localhost). Switching production to `prisma migrate deploy` is one
deliberate step, done once, by someone with production access:

1. Confirm the live schema matches the schema file. This only reads:
   `npx prisma migrate diff --from-url "$PRODUCTION_URL" --to-schema-datamodel prisma/schema.prisma --exit-code`
   Exit code 0 means they match. Anything else: stop; the difference has to be
   understood and written as a migration first.
2. Tell Prisma the live database already has all four migrations, without
   running them:
   `npx prisma migrate resolve --applied <name>` for each folder in
   `prisma/migrations`, oldest first, with `DATABASE_URL` set to production.
3. From then on a schema change is a new migration (`npx prisma migrate dev
   --name <change>` locally), checked on a Neon branch, and applied with
   `npx prisma migrate deploy` before the deployment that needs it. Until step
   2 is done, keep using step 2 of the list above.

## Health Monitoring

- Health check endpoint: `/api/health`
- Status page: `/status`
- Set up UptimeRobot at uptimerobot.com to monitor `/api/health` every 5 minutes
- Add `davidnmwige@gmail.com` as alert email

## Scheduled Jobs (Vercel Cron)

| Path | Schedule | Purpose |
|---|---|---|
| `/api/cron/reminders` | `0 8 * * *` | Daily fee reminders at 8am |
| `/api/cron/backup` | `0 6 * * *` | Daily data backup at 6am |

Crons only run in production (Vercel ignores them on preview deployments).
