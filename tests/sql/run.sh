#!/bin/sh
# Test the accounts and favorites migrations on a local Postgres (no Supabase needed):
#   PGHOST=127.0.0.1 PGPORT=54329 PGUSER=postgres tests/sql/run.sh
set -e
cd "$(dirname "$0")/../.."
psql -q -c "drop database if exists tibyan_test" -c "create database tibyan_test"
psql -q -d tibyan_test -v ON_ERROR_STOP=1 -f tests/sql/supabase-stub.sql
psql -q -d tibyan_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261201000000_accounts.sql
# The migration is safe to run twice.
psql -q -d tibyan_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261201000000_accounts.sql
psql -q -d tibyan_test -v ON_ERROR_STOP=1 -f tests/sql/accounts.test.sql
psql -q -d tibyan_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261202000000_favorites.sql
psql -q -d tibyan_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261202000000_favorites.sql
psql -q -d tibyan_test -v ON_ERROR_STOP=1 -f tests/sql/favorites.test.sql
