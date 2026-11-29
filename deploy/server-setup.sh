#!/usr/bin/env bash
# One-time setup of a CrossDx staging Droplet. Run it ON the server, as root:
#   bash /opt/crossdx/server-setup.sh
# It asks for the database connection string, so run it in an interactive SSH session.
set -euo pipefail

say() { printf '\n== %s\n' "$*"; }

[ "$(id -u)" -eq 0 ] || { echo "Run as root."; exit 1; }
command -v docker >/dev/null || { echo "Docker is missing. Create the Droplet from the 'Docker on Ubuntu' Marketplace image."; exit 1; }
docker compose version >/dev/null || { echo "The Docker Compose plugin is missing."; exit 1; }

mkdir -p /opt/crossdx/certs

say "Firewall: allow SSH, HTTP and HTTPS only"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null
ufw status | head -n 8

say "Swap: 2 GB, so the Next.js build fits on a 4 GB server"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
swapon --show

say "Uploads: on the attached block-storage volume"
VOLUME=$(findmnt -rn -o TARGET | grep '^/mnt/' | head -n 1 || true)
if [ -z "$VOLUME" ]; then
  echo "No volume is mounted under /mnt. Attach one in the DigitalOcean panel ('Automatically format & mount'), then run this again."
  exit 1
fi
UPLOADS_PATH="$VOLUME/uploads"
mkdir -p "$UPLOADS_PATH"
chown 1000:1000 "$UPLOADS_PATH"   # the app runs as the image's 'node' user (uid 1000)
chmod 700 "$UPLOADS_PATH"
echo "Uploads go to $UPLOADS_PATH"

say "Database CA certificate"
if [ ! -s /opt/crossdx/certs/ca-certificate.crt ]; then
  echo "Missing /opt/crossdx/certs/ca-certificate.crt. Copy the CA certificate from the database's page, then run this again."
  exit 1
fi
chmod 644 /opt/crossdx/certs/ca-certificate.crt
echo "Found."

if [ -f /opt/crossdx/.env ]; then
  say "/opt/crossdx/.env already exists; leaving it unchanged."
  exit 0
fi

say "Site address"
IP=$(curl -fsS http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address)
DEFAULT_SITE="${IP//./-}.sslip.io"
# SITE can be given in the environment to skip this question.
if [ -z "${SITE:-}" ]; then
  read -r -p "Address for the site [$DEFAULT_SITE]: " SITE
  SITE=${SITE:-$DEFAULT_SITE}
fi
echo "Site: https://$SITE"

say "Database connection"
echo "Paste the connection string from the database's Connection Details (VPC network, 'Connection string')."
echo "Nothing is shown while you paste. Press Enter afterwards."
read -r -s -p "Connection string (hidden): " DBURL; echo
case "$DBURL" in
  postgres://*|postgresql://*) ;;
  *) echo "That doesn't look like a connection string (it should start with postgresql://). Run this again."; exit 1 ;;
esac
[ -n "$DBURL" ] || { echo "Nothing entered."; exit 1; }
# Verify the server certificate against DigitalOcean's CA, not just encrypt.
DBURL="${DBURL%%\?*}?sslmode=verify-full&sslrootcert=/app/certs/ca-certificate.crt"

SECRET=$(openssl rand -base64 48 | tr -d '\n')

umask 077
cat > /opt/crossdx/.env <<EOF
# CrossDx staging. Read by docker compose and the app container. Keep private.
SITE_ADDRESS=$SITE
UPLOADS_PATH=$UPLOADS_PATH

DATABASE_URL=$DBURL
BETTER_AUTH_SECRET=$SECRET
BETTER_AUTH_URL=https://$SITE

# Staging: codes are shown on screen and payments are test-only. Never use for real patients.
SMS_PROVIDER=dev
SMS_DEV_SHOW_CODE=true
PAYMENT_PROVIDER=test
SUMMARY_PROVIDER=none
ANTHROPIC_API_KEY=
EOF
chmod 600 /opt/crossdx/.env

say "Done. Settings are in /opt/crossdx/.env. Now deploy from your computer with deploy/deploy.sh."
