# The backup service (docker compose --profile backup): pg_dump of DATABASE_URL every day, kept in
# the relaydesk-backups volume and copied to an S3-compatible bucket. RUNBOOK.md → Backups.
# pg_dump 18 reads Postgres 14 through 18, which covers Neon's versions.
FROM postgres:18-alpine
RUN apk add --no-cache aws-cli \
  && mkdir -p /backups && chown postgres:postgres /backups
COPY scripts/backup.sh scripts/restore.sh /usr/local/bin/
USER postgres
WORKDIR /backups
# The postgres image's entrypoint starts a server; this image only runs the client tools.
ENTRYPOINT []
CMD ["backup.sh", "loop"]
