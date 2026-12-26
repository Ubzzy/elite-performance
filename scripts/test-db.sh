#!/usr/bin/env bash
# Database integration tests: applies the Supabase test stub and every
# migration in supabase/migrations/ to a PostgreSQL database, then runs
# tests/db/**/*.test.ts (row-level security, constraints, cascades).
#
# Two modes:
#   * DATABASE_URL unset (local): creates a throwaway cluster in ./.pgtest,
#     starts it on a free port, and removes it on exit.
#   * DATABASE_URL set (e.g. a GitHub Actions postgres service): applies the
#     stub + migrations to that database. It must be an EMPTY, THROWAWAY
#     database — never a real Supabase project.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PGTEST_DIR="$ROOT/.pgtest"
OWNS_CLUSTER=0
RUN_AS=()

log() { printf '[test-db] %s\n' "$*"; }

find_pg_bin() {
  if [[ -n "${PG_BIN:-}" ]]; then echo "$PG_BIN"; return; fi
  if command -v initdb >/dev/null 2>&1; then dirname "$(command -v initdb)"; return; fi
  local d
  for d in $(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V -r); do
    if [[ -x "$d/initdb" ]]; then echo "$d"; return; fi
  done
  echo ""
}

free_port() {
  node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'
}

cleanup() {
  local status=$?
  if [[ "$OWNS_CLUSTER" == "1" ]]; then
    log "stopping throwaway cluster"
    "${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$PGTEST_DIR/data" -m immediate stop >/dev/null 2>&1 || true
    rm -rf "$PGTEST_DIR"
  fi
  exit "$status"
}

if [[ -n "${DATABASE_URL:-}" ]]; then
  case "$DATABASE_URL" in
    *supabase.co*|*supabase.com*|*pooler.supabase*)
      echo "[test-db] refusing to run against what looks like a Supabase project: use a throwaway database" >&2
      exit 2 ;;
  esac
  log "using existing database from DATABASE_URL"
else
  PG_BIN="$(find_pg_bin)"
  if [[ -z "$PG_BIN" ]]; then
    echo "[test-db] PostgreSQL server binaries (initdb, pg_ctl) not found. Install PostgreSQL 15+ or set PG_BIN / DATABASE_URL." >&2
    exit 2
  fi

  # PostgreSQL refuses to run as root; use an unprivileged OS user.
  if [[ "$(id -u)" == "0" ]]; then
    if ! id pgtest >/dev/null 2>&1; then
      useradd --system --no-create-home --shell /usr/sbin/nologin pgtest
    fi
    RUN_AS=(runuser -u pgtest --)
  fi

  trap cleanup EXIT INT TERM
  rm -rf "$PGTEST_DIR"
  mkdir -p "$PGTEST_DIR/data" "$PGTEST_DIR/sock"
  if [[ "$(id -u)" == "0" ]]; then chown -R pgtest "$PGTEST_DIR"; fi
  OWNS_CLUSTER=1

  PORT="$(free_port)"
  log "initdb ($PG_BIN) -> .pgtest, port $PORT"
  "${RUN_AS[@]}" "$PG_BIN/initdb" -D "$PGTEST_DIR/data" -U postgres --auth=trust -E UTF8 --no-locale >"$PGTEST_DIR/initdb.log" 2>&1 \
    || { cat "$PGTEST_DIR/initdb.log" >&2; exit 1; }
  "${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$PGTEST_DIR/data" -l "$PGTEST_DIR/server.log" -w -t 30 \
    -o "-p $PORT -k $PGTEST_DIR/sock -c listen_addresses=127.0.0.1 -c fsync=off -c full_page_writes=off" start >/dev/null \
    || { cat "$PGTEST_DIR/server.log" >&2; exit 1; }

  export DATABASE_URL="postgresql://postgres@127.0.0.1:$PORT/postgres"
fi

log "applying stub + migrations"
mapfile -t MIGRATIONS < <(ls supabase/migrations/*.sql | sort)
node tests/db/apply-sql.mjs tests/db/supabase-stub.sql "${MIGRATIONS[@]}"

log "running vitest (tests/db)"
npx vitest run -c vitest.db.config.ts

log "rollback round trip: undo every migration in reverse order, then apply them again"
mapfile -t ROLLBACKS < <(ls supabase/rollbacks/*.down.sql | sort -r)
node tests/db/apply-sql.mjs "${ROLLBACKS[@]}"
node tests/db/apply-sql.mjs "${MIGRATIONS[@]}"
