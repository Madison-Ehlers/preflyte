#!/usr/bin/env bash
# Run the Postgres-backed tests against their own database (preflyte_test), never the dev one:
# they truncate every table. Needs `npm run db:start` first.
set -euo pipefail

URL=postgres://preflyte:preflyte@localhost:5432/preflyte_test

if ! docker compose exec -T db psql -U preflyte -d postgres -tAc \
	"select 1 from pg_database where datname='preflyte_test'" | grep -q 1; then
	docker compose exec -T db psql -U preflyte -d postgres -c "create database preflyte_test" >/dev/null
fi

DATABASE_URL=$URL npx drizzle-kit push --force >/dev/null
TEST_DATABASE_URL=$URL npx vitest --run
