#!/bin/sh
# Restore a backup into a database, then print what's in it. RUNBOOK.md → Restore.
#
#   restore.sh <backup> <target database url>
#
# <backup> is a .dump from backup.sh: a path (e.g. /backups/relaydesk-20261207T060000Z.dump) or an
# s3:// URI from the bucket. Restore into a scratch database first and compare the counts. Restoring
# into the database the app uses needs RESTORE_INTO_PRODUCTION=yes, because it replaces every table.
# It runs in one transaction, so a restore that fails partway changes nothing.
set -eu

[ $# -eq 2 ] || { echo "usage: restore.sh <backup file or s3:// uri> <target database url>" >&2; exit 2; }
source="$1"
target="$2"
endpoint="${RELAYDESK_BACKUP_S3_ENDPOINT:-}"

# user@HOST/DB with Neon's "-pooler" dropped, so the pooled and direct URLs of one database match.
where() { printf '%s' "$1" | sed -E 's#^[a-z]+://([^@/]*@)?([^/:?]+)(:[0-9]+)?/([^?]*).*#\2/\4#; s#-pooler\.#.#'; }

for live in "${DATABASE_URL:-}" "${RELAYDESK_BACKUP_DATABASE_URL:-}"; do
  if [ -n "$live" ] && [ "$(where "$live")" = "$(where "$target")" ] && [ "${RESTORE_INTO_PRODUCTION:-}" != "yes" ]; then
    echo "restore: $(where "$target") is the app's own database. Restore into a scratch database first;" >&2
    echo "restore: to replace production, run again with RESTORE_INTO_PRODUCTION=yes." >&2
    exit 1
  fi
done

file="$source"
case "$source" in
  s3://*)
    file="$(mktemp)"
    trap 'rm -f "$file"' EXIT
    # shellcheck disable=SC2086
    aws s3 cp --only-show-errors ${endpoint:+--endpoint-url "$endpoint"} "$source" "$file"
    ;;
esac

echo "restore: $source -> $(where "$target")"
pg_restore --no-owner --no-privileges --clean --if-exists --single-transaction --exit-on-error \
  --dbname="$target" "$file"

echo "restore: done. Compare these with production (RUNBOOK.md → Restore):"
psql "$target" -X -A -F ' ' -t -v ON_ERROR_STOP=1 <<'SQL'
SELECT 'businesses', COUNT(*) FROM businesses
UNION ALL SELECT 'staff', COUNT(*) FROM staff
UNION ALL SELECT 'articles', COUNT(*) FROM articles
UNION ALL SELECT 'conversations', COUNT(*) FROM conversations
UNION ALL SELECT 'messages', COUNT(*) FROM messages
UNION ALL SELECT 'tickets', COUNT(*) FROM tickets
UNION ALL SELECT 'agent_drafts', COUNT(*) FROM agent_drafts;
SELECT 'newest_ticket', COALESCE(MAX(created_at)::text, 'none') FROM tickets;
SELECT 'newest_message', COALESCE(MAX(created_at)::text, 'none') FROM messages;
SQL
