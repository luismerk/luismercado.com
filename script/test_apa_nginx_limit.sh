#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'if [[ -f "$tmp/nginx.pid" ]]; then nginx -p "$tmp/" -c "$tmp/nginx.conf" -s quit; fi; rm -rf "$tmp"' EXIT
cat > "$tmp/nginx.conf" <<EOF
worker_processes 2;
pid $tmp/nginx.pid;
error_log $tmp/error.log;
events { worker_connections 128; }
http {
    access_log off;
    client_body_temp_path $tmp/client_body;
    proxy_temp_path $tmp/proxy;
    fastcgi_temp_path $tmp/fastcgi;
    uwsgi_temp_path $tmp/uwsgi;
    scgi_temp_path $tmp/scgi;
    include $root/.platform/nginx/conf.d/02_apa_post_limit.conf;
    server {
        listen 127.0.0.1:18081;
        include $root/.platform/nginx/conf.d/elasticbeanstalk/02_apa_post_limit.conf;
        location / { proxy_pass http://127.0.0.1:18082; }
    }
    server {
        listen 127.0.0.1:18082;
        location / { return 204; }
    }
}
EOF
nginx -p "$tmp/" -c "$tmp/nginx.conf" -t
nginx -p "$tmp/" -c "$tmp/nginx.conf"
allowed=0
blocked=0
for i in $(seq 1 25); do
  status="$(curl --silent --show-error --max-time 3 -o /dev/null -w '%{http_code}' -X POST -H 'Host: apa.luismercado.com' http://127.0.0.1:18081/login)"
  case "$status" in
    204) allowed=$((allowed + 1));;
    429) blocked=$((blocked + 1));;
    *) echo "Unexpected POST status: $status" >&2; exit 1;;
  esac
done
test "$allowed" -gt 0
test "$blocked" -gt 0
# GET routes on both hosts remain accessible even after exhausting POST budget.
for host in luismercado.com apa.luismercado.com; do
  for i in $(seq 1 15); do
    test "$(curl --silent --show-error --max-time 3 -o /dev/null -w '%{http_code}' -H "Host: $host" http://127.0.0.1:18081/)" = 204
  done
done
echo "NGINX POST limiter: $allowed accepted, $blocked throttled; GET requests unaffected."
