#!/bin/bash
# Runs once on first Postgres boot (mounted into /docker-entrypoint-initdb.d/).
# Creates every database named in $POSTGRES_EXTRA_DATABASES (comma-separated).
set -euo pipefail

if [ -z "${POSTGRES_EXTRA_DATABASES:-}" ]; then
  echo "POSTGRES_EXTRA_DATABASES not set; skipping multi-db init."
  exit 0
fi

IFS=',' read -ra DBS <<< "$POSTGRES_EXTRA_DATABASES"
for db in "${DBS[@]}"; do
  db=$(echo "$db" | xargs)   # trim whitespace
  [ -z "$db" ] && continue
  echo "Creating database: $db"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
    CREATE DATABASE "$db";
    GRANT ALL PRIVILEGES ON DATABASE "$db" TO "$POSTGRES_USER";
EOSQL
done

# Install pgTAP in the app DB for RLS testing
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "app" <<-EOSQL
  CREATE EXTENSION IF NOT EXISTS pgtap;
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
EOSQL

echo "Multi-database init complete."
