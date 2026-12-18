#!/bin/bash
# Runs the database behaviour tests against a throw-away LOCAL PostgreSQL 15+ database.
# Never point this at your real Supabase project: it creates test users and data.
# Usage: DB=deepsiddhi_test ./supabase/tests/run_local.sh   (needs psql/createdb on PATH)
set -e
DB=${DB:-deepsiddhi_test}
HERE="$(cd "$(dirname "$0")" && pwd)"
dropdb --if-exists "$DB"; createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$HERE/00_supabase_stub.sql" >/dev/null
for f in "$HERE"/../migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null; done
psql -q -d "$DB" -f "$HERE/10_rls_tests.sql" 2>&1 | grep -E "PASS|FAIL|ERROR" | sed 's/.*WARNING: *//'
