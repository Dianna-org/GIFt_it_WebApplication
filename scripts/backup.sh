#!/usr/bin/env bash
# Backs up the production MongoDB into ./backups as a compressed archive. Keeps the newest 14.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups && chmod 700 backups
OUT="backups/giftit-$(date +%Y%m%d-%H%M%S).archive.gz"
# The password is read inside the container from its own environment, so it never appears on this command line.
if ! docker compose -f docker-compose.prod.yml exec -T mongo sh -c 'mongodump --quiet --archive --gzip --uri "mongodb://$MONGO_INITDB_ROOT_USERNAME:$MONGO_INITDB_ROOT_PASSWORD@localhost:27017/?authSource=admin"' > "$OUT"; then
  rm -f "$OUT"; echo "Backup FAILED. Is the stack running (docker compose -f docker-compose.prod.yml ps)?"; exit 1
fi
chmod 600 "$OUT"
ls -1t backups/giftit-*.archive.gz | tail -n +15 | xargs -r rm -f
echo "Backup written: $OUT ($(du -h "$OUT" | cut -f1))"
