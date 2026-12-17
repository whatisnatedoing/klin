#!/usr/bin/env bash
# Race check for the assistant's daily allowance, which a single-transaction pgTAP file cannot do: many separate database sessions
# call ai_reserve for the same person at the same moment, and the number that succeed must equal the limit exactly.
#
#   PGHOST=... PGUSER=... supabase/tests/concurrency-assistant.sh      (same server requirements as run-local.sh)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/.." && pwd)"
db="klin_race_$$"; psql_base=(psql -X -q -v ON_ERROR_STOP=1)
trap '"${psql_base[@]}" -d postgres -c "drop database if exists \"$db\" with (force)" >/dev/null 2>&1 || true' EXIT
"${psql_base[@]}" -d postgres -c "create database \"$db\"" >/dev/null
run() { "${psql_base[@]}" -d "$db" "$@"; }
run -f "$here/support/supabase_shim.sql" >/dev/null 2>&1
for f in "$root"/migrations/*.sql; do run -f "$f" >/dev/null 2>&1; done
run -f "$here/database/00000-helpers.sql" >/dev/null 2>&1
run -c "select tests.create_world()" >/dev/null
run -c "select tests.call_as(tests.uid('b2'), \$c\$select to_jsonb(public.record_consent('ai', '2026-12'))\$c\$)" >/dev/null

limit=$(run -t -A -c "select ai_messages_per_day from public.plan_limits where plan = 'free'")
tries=$((limit * 3))
out="$(mktemp)"
for i in $(seq 1 "$tries"); do
  ( run -t -A -c "select 'ok' from public.ai_reserve(tests.uid('b2'), null, 'race $i', null)" >>"$out" 2>/dev/null || echo fail >>"$out" ) &
done
wait
granted=$(grep -c '^ok' "$out" || true)
used=$(run -t -A -c "select messages from public.ai_usage where user_id = tests.uid('b2')")
stored=$(run -t -A -c "select count(*) from public.ai_messages where user_id = tests.uid('b2')")
echo "limit $limit, attempts $tries, granted $granted, counted $used, stored $stored"
[ "$granted" -eq "$limit" ] && [ "$used" -eq "$limit" ] && [ "$stored" -eq "$limit" ] || { echo "RACE: allowance was overspent or lost"; exit 1; }

echo "race check passed"
