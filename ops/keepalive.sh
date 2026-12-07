#!/bin/sh
# Keep-alive für das Supabase-Projekt, zusätzlich zur GitHub Action im
# Backup-Repo, z.B. als Cronjob auf einem eigenen Server:
#
#   17 7 * * *  /opt/hauswart/keepalive.sh >/dev/null 2>&1
#
# Ruft nur die Funktion public.keepalive() auf (schreibt einen Zeitstempel
# in eine eigene Tabelle, liest keine Daten). URL und publishable Key sind
# öffentlich.
set -eu

SUPABASE_URL="${SUPABASE_URL:-https://nhqwxeibjghomnxjvkch.supabase.co}"
SUPABASE_KEY="${SUPABASE_KEY:-sb_publishable_pZcKwYocZo4UqYwgwGmLhA_biJxr_tI}"

curl --fail --silent --show-error --max-time 30 --retry 3 --retry-delay 20 \
  -X POST "$SUPABASE_URL/rest/v1/rpc/keepalive" \
  -H "apikey: $SUPABASE_KEY" -H "content-type: application/json" --data '{}'
echo
