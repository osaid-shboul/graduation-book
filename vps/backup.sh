#!/usr/bin/env bash
# Nightly backup of the graduation book: a consistent copy of the database + the image folder, in one .tar.gz.
# Run by cron (see DEPLOY.md). Optionally copies the archive off the server with rclone.
set -euo pipefail

DATA=/var/lib/graduation-book
OUT=/var/backups/graduation-book
KEEP_DAYS=14
STAMP=$(date +%F-%H%M)
SNAP=book-snapshot.sqlite

[ -f /etc/default/graduation-book-backup ] && . /etc/default/graduation-book-backup   # may set OFFSITE_REMOTE=...

mkdir -p "$OUT"
rm -f "$DATA/$SNAP"

# Copying book.sqlite with cp while the app writes could give a broken file. VACUUM INTO asks SQLite itself
# for a clean, complete copy, even while the site is running.
docker exec -i graduation-book node --disable-warning=ExperimentalWarning - <<'JS'
const {DatabaseSync} = require("node:sqlite");
const db = new DatabaseSync("/data/book.sqlite");
db.exec("PRAGMA busy_timeout=5000");
db.exec("VACUUM INTO '/data/book-snapshot.sqlite'");
db.close();
JS

tar -czf "$OUT/book-$STAMP.tar.gz" -C "$DATA" "$SNAP" files
rm -f "$DATA/$SNAP"
echo "$(date -Is) backup written: $OUT/book-$STAMP.tar.gz ($(du -h "$OUT/book-$STAMP.tar.gz" | cut -f1))"

find "$OUT" -name 'book-*.tar.gz' -mtime +"$KEEP_DAYS" -delete

# A copy on the same server dies with the server. Send one somewhere else too.
if [ -n "${OFFSITE_REMOTE:-}" ]; then
  rclone copy "$OUT/book-$STAMP.tar.gz" "$OFFSITE_REMOTE" && echo "$(date -Is) copied off-server to $OFFSITE_REMOTE"
else
  echo "WARNING: OFFSITE_REMOTE not set, this backup exists only on this server"
fi
