# Hosting GIFt it! (class project)

This guide covers putting the app on a public server with HTTPS, and what you have to do yourself.
Nothing here runs by itself: every step is done by hand on the server, after CI is green.

## What was added for hosting
- `docker-compose.prod.yml`: the production stack (project name `giftit-prod`). MongoDB needs a password and is not reachable from outside. Web listens only on 127.0.0.1. No test inbox. Secrets are required, and logs are size-limited (10 MB × 3 files per container).
- `.env.production.example`: the settings you fill in on the server.
- `deploy/Caddyfile`: automatic HTTPS in front of the app.
- `deploy/server-setup.sh`: firewall (SSH, 80, 443 only) and automatic security updates.
- `scripts/make-secrets.sh`: creates `.env` with random secrets.
- `scripts/backup.sh` and `scripts/restore.sh`: MongoDB backup and restore.
- `backend/CardApi/Program.cs`: the rate limiter now sees the real visitor address behind the proxy (see "Why this matters" below).
- `frontend/public/privacy.html` and `terms.html`: the privacy policy and terms of use (linked from the app's footer and the sign-up form).
- `.github/workflows/ci.yml`: runs all tests on every push (it never deploys).
- `.gitattributes`: keeps Linux line endings in the scripts, even when they are edited on Windows.

## Why this matters: the rate limiter
Login attempts are limited to 20 per minute per IP. Behind a proxy, the API only sees the proxy's address, so every visitor would share one limit. The change reads `X-Forwarded-For` but only from private (Docker or host) addresses, so visitors cannot fake their address.

## The only placeholder left: the domain
The domain is not created yet. When it is, put it in two places:
1. `deploy/Caddyfile`, line 4: replace `YOUR-DOMAIN.duckdns.org`.
2. The server's `.env`: `PUBLIC_URL=https://<your domain>` (also used for CORS and for shared-card links).

Everything below writes it as `YOUR-DOMAIN.duckdns.org`.

## Steps you must do yourself

### 1. Accounts and domain
1. Create a server: Ubuntu 22.04 or 24.04, 2 GB RAM or more (Oracle Cloud Always Free, or a cheap VPS). On Oracle Cloud, open ports 80 and 443 in the subnet's Security List (Ingress rules, source `0.0.0.0/0`, TCP).
2. Get a domain: a free DuckDNS name (`YOUR-DOMAIN.duckdns.org`). Point it at the server's public IP.
3. Create a Gmail App Password for the app's address (gift.it.creatively@gmail.com): Google account → Security → 2-Step Verification → App passwords.

### 2. Put the project on the server
Connect with SSH (`ssh ubuntu@<server-ip>`), then:
```bash
sudo apt-get update && sudo apt-get install -y git
git clone <your-repo-url> giftit && cd giftit
```
(A private repository needs a GitHub deploy key or a personal access token on the server.)
The scripts are stored as executable in Git. If one says "Permission denied" (for example after copying the folder from Windows), run:
```bash
chmod +x scripts/*.sh deploy/server-setup.sh deploy.sh runlocal.sh stopwebapp.sh
```

### 3. Prepare the server
From the `giftit` folder:
```bash
sudo bash deploy/server-setup.sh          # firewall + automatic security updates
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
```
Check that key-based SSH login works in a second terminal before you disable password login.

**Oracle Cloud Ubuntu images only:** they come with their own `iptables` rules that block everything except SSH, even after the Security List and `ufw` allow 80/443. If the site cannot be reached later, run:
```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

### 4. Create the secrets and settings
```bash
scripts/make-secrets.sh                  # creates .env with random secrets (permissions 600)
nano .env                                # set PUBLIC_URL and SMTP_PASSWORD
```
`SMTP_USER` and `SMTP_FROM` are already set to gift.it.creatively@gmail.com; `SMTP_PASSWORD` is the 16-letter Gmail App Password (no spaces).
Do not change `PASSWORD_PEPPER` or `MONGO_ROOT_PASSWORD` after the first start.

### 5. Start the app
```bash
docker compose -f docker-compose.prod.yml config --quiet   # checks the file and .env (no output = fine)
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps               # all services should be running / healthy
curl -s http://127.0.0.1:3000/api/health                   # {"status":"ok"}
```
The first build takes several minutes. The file starts with `name: giftit-prod`, so every
`docker compose -f docker-compose.prod.yml ...` command (and the backup scripts) uses the same containers.

### 6. Install Caddy (HTTPS)
Install Caddy from https://caddyserver.com/docs/install (the Debian/Ubuntu apt instructions). Then:
```bash
nano deploy/Caddyfile                              # line 4: your real domain
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```
Open `https://YOUR-DOMAIN.duckdns.org`. Caddy gets the certificate by itself (ports 80 and 443 must be open).

### 7. Test it
- Open the site on a phone and a laptop.
- Sign up with a real address, enter the code from the email, check that the welcome email arrives.
- Try a birth date under 14: it must be refused.
- Save a design, reopen it, download a picture and a GIF.
- Share a link, open it on another device, and send a card by email.
- Open `/privacy.html` and `/terms.html` (also linked at the bottom of the app).
- Check the protections: 5 wrong passwords for one account lock it for 15 minutes; more than 20 login attempts in a minute from one address give "Too many attempts. Please wait a minute."

### 8. Backups
```bash
scripts/backup.sh                        # makes backups/giftit-<date>.archive.gz (keeps the newest 14)
```
Do a test restore on a second machine at least once (`scripts/restore.sh <file>`). Copy the backup files somewhere off the server (your laptop or cloud storage). Add a weekly cron job (`crontab -e`). The folder must be the one you cloned into – with the commands above it is `/home/ubuntu/giftit`:
```bash
# every Sunday at 03:00
0 3 * * 0 cd /home/ubuntu/giftit && scripts/backup.sh >> backup.log 2>&1
```

### 9. Updating to a new version
After CI is green on GitHub:
```bash
cd ~/giftit && scripts/backup.sh && git pull
docker compose -f docker-compose.prod.yml up -d --build
```

## Checked before hosting
- `docker build --target test backend` and `docker build --target test frontend` pass (also run by CI).
- `docker compose -f docker-compose.prod.yml config` is valid.
- The production stack was started on a local computer (not online): MongoDB with password, sign-up with email code, login, saving cards, shared links, the rate limiter, the privacy/terms pages, `backup.sh` and `restore.sh`.

## Still your decision or your job
- **Accounts and costs:** the server, domain, Gmail App Password and GitHub account are yours to set up.
- **Age limit:** decided: 14 (form, server, tests and both legal pages agree). Under GDPR some countries use 16, so check again before a real public launch outside the class project.
- **Legal review:** the privacy and terms pages are written for a class project. For a real launch, get a lawyer.
- **SSH hardening** beyond the firewall (disabling password login, fail2ban) is a manual step, because a mistake can lock you out.
- **Vulnerable packages:** run `dotnet list package --vulnerable` in `backend/CardApi` and `npm audit` in `frontend` from time to time. `npm audit` still reports issues in `vitest`, `vite`, `esbuild` and `tinypool`; these are development and test tools only and are not in the built site. The forced fix changes major versions, so it was not applied.

## Known weak spots (say these in your presentation)
- The login token lives in `localStorage`. An XSS bug could steal it. The strict Content-Security-Policy reduces the risk.
- Image moderation runs only in the browser and can be bypassed. Server-side checks would be the proper fix.
- Text moderation uses a word list and can be dodged with creative spelling.
- There is no in-app account deletion yet; users must email gift.it.creatively@gmail.com.
- Only one server, so no redundancy. Backups are the recovery plan.

## Changing the MongoDB password later
The MongoDB root user is created only the first time the database volume is created. If you change `MONGO_ROOT_PASSWORD` later, you must change it inside MongoDB too (or recreate the volume after a backup).
