#!/usr/bin/env bash
# Firewall and automatic security updates for a fresh Ubuntu server. Run once, as root:
#   sudo bash deploy/server-setup.sh
# It opens only SSH (22), HTTP (80) and HTTPS (443). MongoDB and the app ports stay closed.
set -euo pipefail
if [ "$(id -u)" -ne 0 ]; then echo "Run this with sudo."; exit 1; fi

apt-get update
apt-get install -y ufw unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades

ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH        # keep this, or you lock yourself out
ufw allow 80/tcp         # HTTP (Caddy redirects to HTTPS and gets certificates)
ufw allow 443/tcp        # HTTPS
ufw --force enable
ufw status verbose
echo "Firewall on. Automatic security updates on. Next: make sure key-based SSH login works before disabling passwords."
