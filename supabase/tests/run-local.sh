#!/usr/bin/env bash
# Runs every migration and the pgTAP suite against a throwaway database on a plain PostgreSQL server (no Docker).
#
#   PGHOST=... PGUSER=... PGPASSWORD=... supabase/tests/run-local.sh
#
# Needs: psql, a PostgreSQL 15+ server where PGUSER is a superuser, and the pgTAP extension installed on that server.
# The database is created fresh and dropped at the end. The Supabase auth/storage/realtime pieces come from
# tests/support/supabase_shim.sql. The authoritative run is `supabase test db` against `supabase start`.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
db="klin_test_$$"
psql_base=(psql -X -q -v ON_ERROR_STOP=1)

cleanup() { "${psql_base[@]}" -d postgres -c "drop database if exists \"$db\" with (force)" >/dev/null 2>&1 || true; }
trap cleanup EXIT

"${psql_base[@]}" -d postgres -c "create database \"$db\"" >/dev/null
run() { "${psql_base[@]}" -d "$db" "$@"; }

run -f "$here/support/supabase_shim.sql"

for f in "$root"/migrations/*.sql; do
  echo "migrate  $(basename "$f")"
  run -f "$f"
done
[ -s "$root/seed.sql" ] && run -f "$root/seed.sql"

pass=0; fail=0; failed_files=()
for f in "$here"/database/*.sql; do
  out="$("${psql_base[@]}" -d "$db" -v ON_ERROR_STOP=0 -t -A -f "$f" 2>&1 || true)"
  # pgTAP prints "not ok" for failed assertions and "# Looks like you failed" / "# Looks like you planned" summaries.
  if grep -qE '^(not ok|# Looks like|psql:.*(ERROR|FATAL))' <<<"$out" || ! grep -qE '^ok ' <<<"$out"; then
    fail=$((fail+1)); failed_files+=("$(basename "$f")")
    echo "FAIL     $(basename "$f")"
    grep -vE '^ok ' <<<"$out" | head -60
  else
    n=$(grep -cE '^ok ' <<<"$out"); pass=$((pass+1))
    echo "ok       $(basename "$f")  ($n assertions)"
  fi
done

echo
echo "files passed: $pass, failed: $fail"
[ "$fail" -eq 0 ]
