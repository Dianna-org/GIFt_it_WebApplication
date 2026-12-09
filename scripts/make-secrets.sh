#!/usr/bin/env bash
# Creates .env with fresh random secrets for the production server. Refuses to overwrite an existing file.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -e .env ]; then
  echo ".env already exists. Move it away first, or edit it by hand."
  echo "(Changing PASSWORD_PEPPER or MONGO_ROOT_PASSWORD later breaks logins and the database.)"
  exit 1
fi
# hex output: only 0-9 and a-f, so it is safe in a URL and in .env
rand() { openssl rand -hex "$(( $1 / 2 ))"; }
JWT="$(rand 64)"; PEP="$(rand 64)"; MONGO_PW="$(rand 40)"
cp .env.production.example .env
sed -i "s|^JWT_KEY=.*|JWT_KEY=$JWT|; s|^PASSWORD_PEPPER=.*|PASSWORD_PEPPER=$PEP|; s|^MONGO_ROOT_PASSWORD=.*|MONGO_ROOT_PASSWORD=$MONGO_PW|" .env
chmod 600 .env
echo "Created .env with new secrets (permissions 600)."
echo "Now edit .env: set PUBLIC_URL and SMTP_PASSWORD (the Gmail App Password)."
