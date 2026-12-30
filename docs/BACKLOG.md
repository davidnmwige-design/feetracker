# Backlog

Found while making the 30/12/2026 hotfix (Next.js 16.2.4 to 16.5.3, no data-loss
build step, single-match M-Pesa payments). Each item says why it waits.

## EP-1 Anyone can post a fake M-Pesa payment

`/api/daraja/confirmation` accepts any POST. A forged confirmation creates a
payment against a student and emails the parent a receipt. A payment callback
is never proof of payment: the fix is (a) a shared secret in the registered
callback URL, checked on every call, and (b) re-querying Safaricom (Transaction
Status) before a payment counts. Part (a) is written on
`feature/production-hardening` (`DARAJA_CALLBACK_SECRET`). It waits because it
needs the secret set in Vercel and the C2B URLs re-registered with Safaricom in
the same release; shipping the check alone would ignore every real payment.

## EP-2 The schema has no migration history to deploy from

Code side done 31/12/2026: `20261231000000_catch_up_with_db_push` brings the
May migrations up to `prisma/schema.prisma`, and `npm run db:check-migrations`
proves the set rebuilds the schema on an empty local database (and fails
without the new migration). What remains needs production access: compare the
live schema read-only, then `prisma migrate resolve --applied` for each
migration (steps in `DEPLOYMENT.md`, "Moving to versioned migrations"). The
build still does not touch the database, and should not until that is done.

## EP-3 Packages with advisories that need a major upgrade

- ~~`xlsx` 0.18.5 (high: prototype pollution, ReDoS).~~ Fixed 30/12/2026:
  SheetJS 0.20.3 from the vendor's own release site (npm stops at 0.18.5).
- ~~`nodemailer` 7.0.13 (high).~~ Fixed 31/12/2026: 11.4.1. next-auth's
  `@auth/core` still declares nodemailer up to 8 as an optional peer; this app
  uses no next-auth email sign-in, so an `overrides` entry gives it the same
  11.4.1. `tests/email.test.ts` checks sending on 11 (From header, PDF
  attachment, refusal of a non-address).
- ~~`exceljs` 4.4.0 pulls `unzipper` 0.10 (high: Zip Slip) and `uuid` 8.~~
  Fixed 31/12/2026 with `overrides`: `unzipper` 0.12.5 and `uuid` 11.1.1
  (exceljs 4.4.0 is its latest release). The app only writes workbooks with
  exceljs; reading goes through SheetJS.
- Left: `glob` and `minimatch` (moderate) inside `@sentry/nextjs` 10's build
  plugin. They run at build time only. The fix is `@sentry/nextjs` 11, a major;
  Sentry is installed but not reporting (no DSN in use), so that upgrade goes
  with switching Sentry on, not before.

## EP-4 `npm run lint` is broken

The command is fixed (31/12/2026): `eslint .` replaces `next lint`, which
Next.js 16 removed. It now runs and reports 208 errors and 48 warnings in 43
files (163 are `no-explicit-any`, 29 unescaped quote marks in JSX, 14 React
hooks rules). Not fixed yet, on purpose: `feature/production-hardening`
(EP-6) changes 18 of those 43 files and already switches to `eslint .`, so
fixing them on main first would turn its rebase into 18 conflicts. Fix them
once EP-6 has landed.

## EP-5 A database file is committed

Removed from the repository 31/12/2026, and `*.db` is ignored. It is a SQLite
file from June (one school, 5 students, 6 payments, counted without reading
the rows). It stays in git history: whether those rows are real decides whether
the history is rewritten, which means a force-push to `main` and every branch,
so that is David's call. If they are real, rewrite with `git filter-repo
--path prisma/dev.db --invert-paths` and tell everyone with a clone.

## EP-6 `feature/production-hardening` has not shipped

26 commits since June 2026 (STK push, per-school passkeys, opaque student
URLs, accessibility, the callback secret in EP-1). It also carries the old
payment matching that credits a blank admission number. Rebase it on `main`
after this hotfix so it takes `lib/darajaMatch.ts`, then release it with EP-1
and EP-2.
