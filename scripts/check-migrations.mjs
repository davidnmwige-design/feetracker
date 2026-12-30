#!/usr/bin/env node
// Proves the migration set rebuilds prisma/schema.prisma on an EMPTY database,
// applied in filename order (EP-2). It creates and drops two databases, so it
// only ever runs against a local server: the host must be localhost or
// 127.0.0.1, or it refuses.
//
//   CHECK_MIGRATIONS_URL=postgresql://postgres:pw@127.0.0.1:5432/postgres node scripts/check-migrations.mjs
import { execFileSync } from 'node:child_process'

const raw = process.env.CHECK_MIGRATIONS_URL
if (!raw) {
  console.error('Set CHECK_MIGRATIONS_URL to a LOCAL Postgres server (any database on it).')
  process.exit(2)
}
const base = new URL(raw)
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) {
  console.error(`Refusing: ${base.hostname} is not a local host. This script drops databases.`)
  process.exit(2)
}

const stamp = Date.now()
const url = (db) => Object.assign(new URL(base), { pathname: `/${db}` }).toString()
const target = `check_migrations_${stamp}`
const shadow = `check_migrations_shadow_${stamp}`
const prisma = (args, env = {}) =>
  execFileSync('npx', ['prisma', ...args], { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } })
const sql = (statement) =>
  execFileSync('npx', ['prisma', 'db', 'execute', '--url', raw, '--stdin'], {
    input: statement, stdio: ['pipe', 'inherit', 'inherit'], shell: process.platform === 'win32',
  })

// One statement per call: CREATE and DROP DATABASE cannot share a transaction.
sql(`CREATE DATABASE ${target}`)
sql(`CREATE DATABASE ${shadow}`)
let ok = false
try {
  prisma(['migrate', 'deploy'], { DATABASE_URL: url(target) })
  prisma(['migrate', 'diff', '--from-url', url(target), '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code'], { DATABASE_URL: url(target) })
  ok = true
} catch {
  console.error('\nThe migrations do not rebuild prisma/schema.prisma (see the diff above).')
} finally {
  sql(`DROP DATABASE IF EXISTS ${target}`)
  sql(`DROP DATABASE IF EXISTS ${shadow}`)
}
console.log(ok ? '\nMigrations rebuild the schema on an empty database.' : '')
process.exit(ok ? 0 : 1)
