#!/usr/bin/env bash
# Restores a backup made by scripts/backup.sh. REPLACES the current database. Test this on a spare server first.
set -euo pipefail
cd "$(dirname "$0")/.."
FILE="${1:?Usage: scripts/restore.sh backups/giftit-YYYYMMDD-HHMMSS.archive.gz}"
[ -f "$FILE" ] || { echo "No such file: $FILE"; exit 1; }
read -r -p "This replaces the current database with $FILE. Type RESTORE to continue: " ans
[ "$ans" = "RESTORE" ] || { echo "Cancelled."; exit 1; }
docker compose -f docker-compose.prod.yml exec -T mongo sh -c 'mongorestore --quiet --archive --gzip --drop --uri "mongodb://$MONGO_INITDB_ROOT_USERNAME:$MONGO_INITDB_ROOT_PASSWORD@localhost:27017/?authSource=admin"' < "$FILE"
echo "Restore finished. Check the app, then log in with a test account."
