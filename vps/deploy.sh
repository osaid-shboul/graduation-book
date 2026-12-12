#!/usr/bin/env bash
# Updates the site from GitHub: pulls the newest commit, then rebuilds and restarts the container.
# The data (/var/lib/graduation-book) and vps/.env are not in git, so this never touches them.
# Usage on the server:  /opt/graduation-book/vps/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# --ff-only: if files were edited on the server itself, stop here instead of mixing them with GitHub's version.
git pull --ff-only
echo "Now at: $(git log -1 --format='%h %s')"

cd vps
docker compose up -d --build
# Every build leaves the previous image behind with no name; remove those so the disk does not fill up.
docker image prune -f > /dev/null
docker compose ps
