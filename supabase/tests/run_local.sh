#!/bin/bash
# Runs the database behaviour tests against a throw-away LOCAL PostgreSQL 15+ database.
# Never point this at your real Supabase project: it creates test users and data.
# Usage: DB=triples_test ./supabase/tests/run_local.sh   (needs psql/createdb on PATH)
set -e
DB=${DB:-triples_test}
HERE="$(cd "$(dirname "$0")" && pwd)"
dropdb --if-exists "$DB"; createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$HERE/00_supabase_stub.sql" >/dev/null
for f in "$HERE"/../migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null; done
# Re-apply this release's migrations: they must be safe to run twice.
for f in "$HERE"/../migrations/2026122[89]*.sql "$HERE"/../migrations/2026123*.sql "$HERE"/../migrations/2027*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null 2>&1; done
# Supabase grants these to service_role by default.
psql -q -d "$DB" -c "GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role; GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role"
for t in "$HERE"/[1-9]*_*tests.sql; do
  psql -q -d "$DB" -f "$t" 2>&1 | grep -E "PASS|FAIL|ERROR" | sed 's/.*WARNING: *//'
done
