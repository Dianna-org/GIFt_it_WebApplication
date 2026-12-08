# CI/CD and deployment (all free)

## 1. CI – tests on every push
`.github/workflows/ci.yml` runs on every push and pull request (GitHub Actions; free for public repositories, and private
ones get free minutes every month):
1. ASP.NET unit tests (`docker build --target test backend`)
2. React unit tests (`docker build --target test frontend`)
3. Checks that `docker-compose.prod.yml` is valid
4. Starts the full stack with `./deploy.sh` and runs `scripts/smoke-test.sh`

A red ✗ on GitHub means: do not deploy that version. The workflow only tests; it never deploys anything.

## 2. CD – deploying a new version
Deployment is done by hand on the server, only after CI is green (steps in [HOSTING.md](HOSTING.md)):
```bash
cd ~/giftit && git pull
docker compose -f docker-compose.prod.yml up -d --build
```
Make a backup first (`scripts/backup.sh`).

## 3. Pre-deploy checklist ("safe to deploy")
- [ ] CI is green for the commit you deploy.
- [ ] The server's `.env` was made with `scripts/make-secrets.sh` (random `JWT_KEY`, `PASSWORD_PEPPER`, `MONGO_ROOT_PASSWORD`) and is never committed (`.env` is git-ignored).
- [ ] The site is served over HTTPS only (Caddy, `deploy/Caddyfile`).
- [ ] MongoDB is not reachable from the internet (`docker-compose.prod.yml` publishes no Mongo port and needs a password).
- [ ] `PUBLIC_URL` in `.env` is the real site address (it is also used for CORS and for shared-card links).
- [ ] You tried: sign-up with the email code, under-14 sign-up refused, save, reopen, delete, picture + GIF export, sending a card, on a phone and a laptop.
- [ ] Privacy policy and terms pages open (`/privacy.html`, `/terms.html`).
- [ ] Backups run (`scripts/backup.sh`, weekly cron job) and one restore was tested.

## 4. Where to run it for free
Free tiers change, so check each provider's current terms before relying on them.

**Option A – one free VM running Docker Compose (what this project uses).**
Oracle Cloud "Always Free" VM (or any VM), `docker-compose.prod.yml`, Caddy for HTTPS and a free DuckDNS domain.
All steps: [HOSTING.md](HOSTING.md).

**Option B – split free tiers.**
- Database: MongoDB Atlas free cluster (M0).
- API: a free container host such as Render (free web services sleep when idle, so the first request is slow). Set `Mongo__ConnectionString`, `Jwt__Key`, `Security__PasswordPepper`, `Smtp__*`, `App__PublicUrl`, `Cors__Origins`.
- Frontend: Netlify / Cloudflare Pages / Vercel free tier. Build with `VITE_API_URL=https://your-api.example.com/api npm run build`.

## 5. Age requirement
Accounts need age 14+ (decided for this project; checked in the form and on the server, `backend/CardApi/Rules.cs`,
covered by tests). Under GDPR the age of digital consent is set per country (16 by default, member states may lower it
to 13), so for a real public launch outside a class project, check it again for the countries you target.
