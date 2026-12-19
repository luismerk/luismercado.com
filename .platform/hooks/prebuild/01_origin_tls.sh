#!/usr/bin/env bash
set -euo pipefail

domain=origin.luismercado.com

# Use the distribution packages; credentials come from the EC2 instance role.
if ! rpm -q certbot python3-certbot-dns-route53 >/dev/null 2>&1; then
  dnf install -y certbot python3-certbot-dns-route53
fi

# Install the reload hook before initial issuance or renewal.
install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
cat > /etc/letsencrypt/renewal-hooks/deploy/reload-nginx <<'RELOAD'
#!/usr/bin/env bash
set -euo pipefail
if systemctl is-active --quiet nginx; then
  nginx -t
  systemctl reload nginx
fi
RELOAD
chmod 0755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx

# DNS-01 needs no change to the port 80 listener. Existing valid certificates
# are reused; an instance replacement provisions a new certificate.
certbot certonly --dns-route53 --non-interactive --agree-tos \
  --register-unsafely-without-email --no-eff-email \
  --cert-name "$domain" --domain "$domain" --keep-until-expiring

test -s "/etc/letsencrypt/live/$domain/fullchain.pem"
test -s "/etc/letsencrypt/live/$domain/privkey.pem"
systemctl enable --now certbot-renew.timer
