#!/bin/sh
# Daily database backups. RUNBOOK.md → Backups.
#
#   backup.sh loop    one backup now, then one every RELAYDESK_BACKUP_INTERVAL_HOURS (the service's command)
#   backup.sh once    one backup, exit 0 or 1
#
# Each run: pg_dump (custom format) into RELAYDESK_BACKUP_DIR, checks the file reads back, copies it to
# s3://RELAYDESK_BACKUP_S3_BUCKET/RELAYDESK_BACKUP_S3_PREFIX/ when a bucket is set, keeps the newest
# RELAYDESK_BACKUP_KEEP files locally, and writes last.json. The bucket's own lifecycle rule expires
# old copies there, so the backup key never needs permission to delete.
set -eu

url="${RELAYDESK_BACKUP_DATABASE_URL:-${DATABASE_URL:-}}"
dir="${RELAYDESK_BACKUP_DIR:-/backups}"
keep="${RELAYDESK_BACKUP_KEEP:-14}"
hours="${RELAYDESK_BACKUP_INTERVAL_HOURS:-24}"
bucket="${RELAYDESK_BACKUP_S3_BUCKET:-}"
prefix="${RELAYDESK_BACKUP_S3_PREFIX:-relaydesk}"
endpoint="${RELAYDESK_BACKUP_S3_ENDPOINT:-}"
ping="${RELAYDESK_BACKUP_PING_URL:-}"

log() { echo "backup: $*"; }

# JSON string: escapes backslashes and quotes, and folds newlines and tabs into spaces.
json() { printf '"%s"' "$(printf '%s' "$1" | tr '\n\r\t' '   ' | sed 's/\\/\\\\/g; s/"/\\"/g')"; }

status() { # ok file bytes uploaded error
  tmp="$dir/.last.json.tmp"
  {
    printf '{"ok":%s,"at":"%s"' "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    [ -n "$2" ] && printf ',"file":%s,"bytes":%s' "$(json "$2")" "$3"
    [ -n "$4" ] && printf ',"uploaded":%s' "$(json "$4")"
    [ -n "$5" ] && printf ',"error":%s' "$(json "$5")"
    printf '}\n'
  } > "$tmp"
  mv "$tmp" "$dir/last.json"
}

# Optional dead man's switch (e.g. healthchecks.io): it alerts when the success ping stops arriving.
notify() { [ -n "$ping" ] && wget -q -T 10 -O /dev/null "$ping$1" || true; }

fail() {
  log "FAILED: $1"
  status false "" 0 "" "$1"
  notify /fail
  return 1
}

run_once() {
  [ -n "$url" ] || { fail "DATABASE_URL (or RELAYDESK_BACKUP_DATABASE_URL) is not set"; return 1; }
  mkdir -p "$dir"
  name="relaydesk-$(date -u +%Y%m%dT%H%M%SZ).dump"
  file="$dir/$name"
  err="$dir/.backup.err"

  if ! pg_dump --format=custom --no-owner --no-privileges --dbname="$url" --file="$file.partial" 2> "$err"; then
    rm -f "$file.partial"
    fail "pg_dump: $(tail -n 3 "$err")"
    return 1
  fi
  # A dump that pg_restore can't list is no backup.
  if ! pg_restore --list "$file.partial" > /dev/null 2> "$err"; then
    rm -f "$file.partial"
    fail "the dump doesn't read back: $(tail -n 3 "$err")"
    return 1
  fi
  mv "$file.partial" "$file"
  bytes=$(wc -c < "$file" | tr -d ' ')
  log "wrote $file ($bytes bytes)"
  # Keep the newest $keep dumps here, before the upload, so a bucket that's down can't fill the disk.
  ls -1t "$dir"/relaydesk-*.dump 2> /dev/null | tail -n +"$((keep + 1))" | while read -r old; do rm -f "$old"; done

  uploaded=""
  if [ -n "$bucket" ]; then
    target="s3://$bucket/$prefix/$name"
    # shellcheck disable=SC2086 # the endpoint flag is two words or none
    if ! aws s3 cp --only-show-errors ${endpoint:+--endpoint-url "$endpoint"} "$file" "$target" 2> "$err"; then
      status false "$name" "$bytes" "" "upload to $target: $(tail -n 3 "$err")"
      log "FAILED: upload to $target"
      notify /fail
      return 1
    fi
    uploaded="$target"
    log "copied to $target"
  fi

  rm -f "$err"
  status true "$name" "$bytes" "$uploaded" ""
  notify ""
}

case "${1:-once}" in
  once) run_once ;;
  loop)
    trap 'exit 0' TERM INT
    while :; do
      run_once || true
      sleep "$((hours * 3600))" &
      wait $!
    done
    ;;
  *) echo "usage: backup.sh once|loop" >&2; exit 2 ;;
esac
