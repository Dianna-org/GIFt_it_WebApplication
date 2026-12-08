# Hosting GIFt it! (class project)

This guide covers putting the app on a public server with HTTPS, and what you have to do yourself.

## What was added for hosting
- `docker-compose.prod.yml`: the production stack. MongoDB needs a password and is not reachable from outside. Web listens only on 127.0.0.1. No test inbox. Secrets are required, and logs are size-limited.
- `.env.production.example`: the settings you fill in on the server.
- `deploy/Caddyfile`: automatic HTTPS in front of the app.
- `deploy/server-setup.sh`: firewall (SSH, 80, 443 only) and automatic security updates.
- `scripts/make-secrets.sh`: creates `.env` with random secrets.
- `scripts/backup.sh` and `scripts/restore.sh`: MongoDB backup and restore.
- `backend/CardApi/Program.cs`: the rate limiter now sees the real visitor address behind the proxy (see "Why this matters" below).
- `frontend/public/privacy.html` and `terms.html`: draft pages. Fill in the yellow placeholders.

## Why this matters: the rate limiter
Login attempts are limited to 20 per minute per IP. Behind a proxy, the API only sees the proxy's address, so every visitor would share one limit. The change reads `X-Forwarded-For` but only from private (Docker or host) addresses, so visitors cannot fake their address.

## Steps you must do yourself

### 1. Accounts and domain
1. Create a server: Ubuntu 22.04 or 24.04, 2 GB RAM or more (Oracle Cloud Always Free, or a cheap VPS).
2. Get a domain: a free DuckDNS name (`yourname.duckdns.org`). Point it at the server's public IP.
3. Create a Gmail App Password (Google account → Security → 2-Step Verification → App passwords).

### 2. Prepare the server
Connect with SSH (`ssh ubuntu@<server-ip>`), then:
```bash
sudo bash deploy/server-setup.sh          # firewall + automatic updates (run from the project folder)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
```
Check that key-based SSH login works in a second terminal before you disable password login.

### 3. Put the project on the server
```bash
git clone <your-repo-url> giftit && cd giftit   # or upload the folder
```

### 4. Create the secrets and settings
```bash
scripts/make-secrets.sh                  # creates .env with random secrets (permissions 600)
nano .env                                # set PUBLIC_URL, SMTP_USER, SMTP_PASSWORD, SMTP_FROM
```
Do not change `PASSWORD_PEPPER` or `MONGO_ROOT_PASSWORD` after the first start.

### 5. Start the app
```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps        # all services should be running / healthy
```
The first build takes several minutes.

### 6. Install Caddy (HTTPS)
Install Caddy from https://caddyserver.com/docs/install (the Debian/Ubuntu apt instructions). Then:
```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile     # first edit the domain inside it
sudo systemctl reload caddy
```
Open `https://yourname.duckdns.org`. Caddy gets the certificate by itself (ports 80 and 443 must be open).

### 7. Test it
- Open the site on a phone and a laptop.
- Sign up with a real address, enter the code from the email.
- Save a design, reopen it, download a picture and a GIF.
- Share a link, and check that the email arrives.
- Check the rate limit: 25 wrong logins in a minute should give a "too many attempts" message.

### 8. Backups
```bash
scripts/backup.sh                        # makes backups/giftit-<date>.archive.gz
```
Do a test restore on a second machine at least once (`scripts/restore.sh <file>`). Copy the backup files somewhere off the server (your laptop or cloud storage). Add a weekly cron job:
```bash
crontab -e
# every Sunday at 03:00
0 3 * * 0 cd /home/ubuntu/giftit && scripts/backup.sh >> backup.log 2>&1
```

### 9. Fill in the privacy and terms pages
Replace every yellow placeholder in `frontend/public/privacy.html` and `terms.html`, rebuild (`docker compose -f docker-compose.prod.yml up -d --build`), and check that `https://yourname.duckdns.org/privacy.html` opens.

## Things I could not do for you
- **Run anything.** My sandbox has no Docker, no .NET SDK and no internet access. The C# change and the new files are untested. Before you present or deploy, run:
  ```bash
  docker build --target test backend      # C# tests (also checks the new Program.cs compiles)
  docker build --target test frontend     # JavaScript tests
  docker compose -f docker-compose.prod.yml config   # checks the production file
  ```
- **Check for vulnerable packages.** Run `dotnet list package --vulnerable` in `backend/CardApi` and `npm audit` in `frontend`, then update what is flagged.
- **Create accounts or buy anything:** the server, domain, Gmail App Password, and GitHub account are yours to set up.
- **Decide the age limit.** The app says 14, your docs suspect 16 for Romania. Ask your instructor. If it changes, update `AgeRules.MinimumAge` in `backend/CardApi/Rules.cs`, the form text in `ui/Modals.jsx`, the tests, and the two legal pages.
- **Legal review.** The privacy and terms pages are drafts. For a class project, your teacher can judge them; for a real launch, get a lawyer.
- **SSH hardening** beyond the firewall (disabling password login, fail2ban) is a manual step, because a mistake can lock you out.

## Known weak spots (say these in your presentation)
- The login token lives in `localStorage`. An XSS bug could steal it. The strict Content-Security-Policy reduces the risk.
- Image moderation runs only in the browser and can be bypassed. Server-side checks would be the proper fix.
- Text moderation uses a word list and can be dodged with creative spelling.
- There is no in-app account deletion yet; users must email you.
- Only one server, so no redundancy. Backups are the recovery plan.

## Changing the MongoDB password later
The MongoDB root user is created only the first time the database volume is created. If you change `MONGO_ROOT_PASSWORD` later, you must change it inside MongoDB too (or recreate the volume after a backup).
