#!/usr/bin/env bash
set +x
set -euo pipefail

# Neon pooled endpoints cannot safely hold session-level migration locks.
DATABASE_URL="$(ruby script/apa_direct_database_url.rb)"
export DATABASE_URL
export RAILS_ENV=production
runuser -u webapp -- bundle exec rails db:migrate
runuser -u webapp -- bundle exec rails apa:bootstrap_admin
