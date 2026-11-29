# Staging on DigitalOcean

One Droplet runs the app and Caddy (automatic HTTPS). PostgreSQL is DigitalOcean
Managed PostgreSQL, and uploaded files live on a block-storage volume attached to
the Droplet. This is a **staging / demo** setup: verification codes are shown on
screen and payments are test-only, so it must not hold real patients' data.

| Piece | Choice | Price (DigitalOcean list price) |
| --- | --- | --- |
| Droplet | Frankfurt (FRA1), "Docker on Ubuntu" Marketplace image, Basic Regular 2 vCPU / 4 GB | $24/month |
| Volume | 50 GB, attached to the Droplet | about $5/month |
| Database | Managed PostgreSQL 16, FRA1, Basic 1 vCPU / 1 GB | $15.15/month |

## 1. Create the resources (DigitalOcean control panel)

1. **SSH key**: Settings → Security → Add SSH Key, and paste your public key
   (`%USERPROFILE%\.ssh\id_ed25519.pub`).
2. **Droplet**: Create → Droplets.
   - Region **Frankfurt**, datacenter **FRA1**.
   - Image: **Marketplace → "Docker on Ubuntu"**.
   - Size: **Basic → Regular → 2 vCPU / 4 GB**.
   - Add a **volume** of **50 GB** with **"Automatically format & mount"**.
   - Authentication: your SSH key. Hostname: `crossdx-staging`.
3. **Database**: Create → Databases → **PostgreSQL 16**, region **FRA1** (same VPC as
   the Droplet), Basic 1 GB. When it's ready:
   - Settings → **Trusted sources**: add the `crossdx-staging` Droplet.
   - Connection details → **Download CA certificate** (`ca-certificate.crt`).

## 2. Set up the server (once)

From the project folder (Git Bash or PowerShell), with `SERVER` the Droplet's IP:

```sh
ssh root@SERVER "mkdir -p /opt/crossdx/certs"
scp deploy/server-setup.sh root@SERVER:/opt/crossdx/
scp ~/Downloads/ca-certificate.crt root@SERVER:/opt/crossdx/certs/
ssh root@SERVER
bash /opt/crossdx/server-setup.sh
```

The script sets up the firewall (SSH, HTTP, HTTPS only), 2 GB of swap and the
uploads folder on the volume. It then asks for the site address (default: a free
`<ip>.sslip.io` name) and the database connection string (Connection details →
VPC network → Connection string). It writes everything to `/opt/crossdx/.env`
(readable by root only) with a newly generated `BETTER_AUTH_SECRET`.

## 3. Deploy

From Git Bash in the project folder:

```sh
deploy/deploy.sh root@SERVER
```

It sends the **committed** code, builds the image on the server, runs the
database migrations, then restarts the app. A deploy takes a few minutes and the
site is down for a few seconds while the app restarts. To go back to an earlier
version, check out that commit and deploy it.

## 4. First admin

```sh
ssh root@SERVER "cd /opt/crossdx/src/deploy && docker compose --env-file /opt/crossdx/.env run --rm --no-deps -T web node scripts/invite-admin.mjs you@example.com 'Your Name'"
```

The link it prints starts with the site address; open it and choose a password.

## Everyday commands (on the server)

```sh
cd /opt/crossdx/src/deploy
alias dc='docker compose --env-file /opt/crossdx/.env'
dc ps              # what's running
dc logs -f web     # app log (verification codes appear here too)
dc restart web
```

## Backups

- **Database**: DigitalOcean backs up Managed PostgreSQL daily, with point-in-time
  recovery (Database → Backups).
- **Uploaded files**: take volume snapshots (Volumes → Take snapshot), or turn on
  scheduled snapshots. Staging holds test data only, so this is optional for now.

## Before real patients

Not part of this setup yet: a real SMS (or Telegram) provider, a real payment
provider, email, moving files to object storage (Cloudflare R2), CI/CD from
GitHub, monitoring, and the lawyer's answer on Uzbekistan's data-localization
rule. See `reports/CrossDx cloud infrastructure decision.md`.
