#!/usr/bin/env bash
# Daily backup: consistent SQLite snapshot + media/videos + config, pushed off-server.
# Cron (as user evonne):  15 3 * * *  /opt/evonne/app/deploy/backup.sh
# Requires: sqlite3, rclone configured with a remote (e.g. OCI Object Storage) named $RCLONE_REMOTE.
set -euo pipefail

DATA_DIR=/var/lib/evonne
STAGE=/var/backups/evonne
REMOTE="${RCLONE_REMOTE:-oci-backup}:evonne"
STAMP=$(date +%F)

mkdir -p "$STAGE/$STAMP"
mkdir -p "$DATA_DIR/videos"

# Online-safe database copy (do not just cp the .db file while the app is running)
sqlite3 "$DATA_DIR/data/site.db" ".backup '$STAGE/$STAMP/site.db'"

# Config (secrets included: the destination bucket must be private)
cp /opt/evonne/.env "$STAGE/$STAMP/env.backup"

# Sync media (originals + generated sizes); never deletes remote copies
rclone copy "$DATA_DIR/media" "$REMOTE/media" --immutable --transfers 4
rclone copy "$DATA_DIR/videos" "$REMOTE/videos" --immutable --transfers 4
rclone copy "$STAGE/$STAMP" "$REMOTE/db/$STAMP"

# Keep 14 days locally
find "$STAGE" -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
echo "Backup $STAMP complete"
