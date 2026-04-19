# Custom Postgres image: stock postgres:16 + pgTAP (for RLS tests) + pgcrypto/uuid-ossp (default contrib).
# Why not alpine? pgTAP isn't packaged for Alpine's apk; Debian has it as `postgresql-16-pgtap` via PGDG.
# Why not supabase/postgres? It's ~2 GB and ships with a specific init sequence we don't need in dev.

FROM postgres:16
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-16-pgtap \
    && rm -rf /var/lib/apt/lists/*
