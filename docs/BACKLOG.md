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

`prisma/migrations` holds three migrations from May 2026; every later change
went in through `db push`. `prisma migrate deploy` (used on
`feature/production-hardening`) would try to replay those against the live
database. Fix: baseline the live schema (`prisma migrate diff` from the live
database to an empty one, saved as the first migration, then
`prisma migrate resolve --applied`), and only then switch the build.

## EP-3 Packages with advisories that need a major upgrade

After `npm audit fix` (30/12/2026), production dependencies still report:

- `xlsx` 0.18.5 (high: prototype pollution, ReDoS). No fixed version on npm;
  SheetJS publishes 0.20.3 from its own CDN. Or move the Excel import to
  `exceljs`. High: due by 06/01/2027.
- `nodemailer` 7.0.13 (SMTP and header injection fixed in 8.0.9+; latest 11.4.1).
  A major: read the changelog and test sending.
- `exceljs` 4.4.0 pulls `unzipper` (high: Zip Slip) and `uuid`.

## EP-4 `npm run lint` is broken

The script runs `next lint`, which Next.js 16 removed. Replace it with
`eslint .` and fix what it reports.

## EP-5 A database file is committed

`prisma/dev.db` is in the repository. Find out what it holds (without copying
it anywhere), remove it from the repository and from history if it holds real
records, and add `*.db` to `.gitignore`.

## EP-6 `feature/production-hardening` has not shipped

26 commits since June 2026 (STK push, per-school passkeys, opaque student
URLs, accessibility, the callback secret in EP-1). It also carries the old
payment matching that credits a blank admission number. Rebase it on `main`
after this hotfix so it takes `lib/darajaMatch.ts`, then release it with EP-1
and EP-2.
