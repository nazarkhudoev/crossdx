#!/usr/bin/env bash
# Deploys the committed HEAD to the staging server: build the image there, run
# the database migrations, then restart the app. Uncommitted changes are not sent.
#   deploy/deploy.sh root@SERVER_IP
set -euo pipefail

HOST="${1:?Usage: deploy/deploy.sh root@SERVER_IP}"
cd "$(git rev-parse --show-toplevel)"

REV=$(git rev-parse --short HEAD)
if ! git diff --quiet HEAD -- . ':!research_notes' ':!reports'; then
  echo "Note: you have uncommitted changes; they are not deployed."
fi
echo "Deploying $REV to $HOST"

# Send the committed source as a tar archive, with Unix line endings even when
# git converts them for a Windows working copy.
git -c core.autocrlf=false archive --format=tar HEAD | ssh "$HOST" "rm -rf /opt/crossdx/src.new && mkdir -p /opt/crossdx/src.new && tar -x -C /opt/crossdx/src.new && echo $REV > /opt/crossdx/src.new/REVISION"

ssh "$HOST" bash -s <<'EOF'
set -euo pipefail
cd /opt/crossdx
cp src.new/deploy/server-setup.sh /opt/crossdx/server-setup.sh
[ -f .env ] || { echo "No /opt/crossdx/.env yet: run 'bash /opt/crossdx/server-setup.sh' on the server first."; exit 1; }

compose() { docker compose --env-file /opt/crossdx/.env -f "$1/deploy/docker-compose.yml" "${@:2}"; }

echo "== Building"
compose src.new build web

echo "== Migrating the database"
# -T and </dev/null: this script arrives on stdin, and `run` would otherwise read the rest of it.
compose src.new run --rm --no-deps -T web node_modules/.bin/drizzle-kit migrate </dev/null

echo "== Starting"
rm -rf src.prev
[ -d src ] && mv src src.prev
mv src.new src
compose src up -d --remove-orphans
# A running Caddy keeps the configuration file it started with.
if ! cmp -s src/deploy/Caddyfile src.prev/deploy/Caddyfile; then
  compose src up -d --force-recreate --no-deps caddy
fi
docker image prune -f >/dev/null

echo "== Running revision $(cat src/REVISION)"
compose src ps
EOF
