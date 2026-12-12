#!/usr/bin/env bash
# Restore the graduation book from a backup archive:  ./restore.sh /var/backups/graduation-book/book-YYYY-MM-DD-HHMM.tar.gz
# Nothing is deleted: the current data is moved aside into _before-restore-<time>/ so you can undo.
set -euo pipefail

ARCHIVE=${1:?usage: restore.sh <backup.tar.gz>}
[ -f "$ARCHIVE" ] || { echo "no such file: $ARCHIVE"; exit 1; }
HERE=$(cd "$(dirname "$0")" && pwd)
DATA=/var/lib/graduation-book
STAMP=$(date +%F-%H%M%S)
ASIDE="$DATA/_before-restore-$STAMP"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

tar -xzf "$ARCHIVE" -C "$TMP"
[ -f "$TMP/book-snapshot.sqlite" ] || { echo "archive has no book-snapshot.sqlite, refusing"; exit 1; }

read -r -p "Replace the live book with $ARCHIVE ? Current data is kept in $ASIDE. Type yes: " ans
[ "$ans" = "yes" ] || { echo "cancelled"; exit 1; }

docker compose -f "$HERE/docker-compose.yml" stop book
mkdir -p "$ASIDE"
for f in book.sqlite book.sqlite-wal book.sqlite-shm files; do
  [ -e "$DATA/$f" ] && mv "$DATA/$f" "$ASIDE/"
done
mv "$TMP/book-snapshot.sqlite" "$DATA/book.sqlite"
if [ -d "$TMP/files" ]; then mv "$TMP/files" "$DATA/files"; else mkdir -p "$DATA/files"; fi
chown -R 1000:1000 "$DATA/book.sqlite" "$DATA/files"
docker compose -f "$HERE/docker-compose.yml" start book
echo "restored. old data kept in $ASIDE"
