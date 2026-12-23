#!/usr/bin/env bash
# Runs every migration, then filing_service.sql, on a throwaway local database. Needs Postgres 15 or newer.
set -euo pipefail
cd "$(dirname "$0")"
db="permitdo_test_$$"
createdb "$db"; trap 'dropdb --if-exists "$db"' EXIT
q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
q -f stubs.sql
for m in ../migrations/*.sql; do q -f "$m" || { echo "failed: $m"; exit 1; }; done
q -f filing_service.sql 2>&1 | grep -v '^$' | grep -E 'ok:|ERROR|FAILED|ALL PASSED|error'
