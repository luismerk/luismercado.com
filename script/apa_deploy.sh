#!/usr/bin/env bash
set +x
set -euo pipefail

# Transform only the hostname and use the same Ruby/URI versions as Rails.
DATABASE_URL="$(bundle exec ruby script/apa_direct_database_url.rb)"
export DATABASE_URL
export RAILS_ENV=production
# Fail before migrations if the connection does not resolve to a password.
runuser -u webapp -- bundle exec rails runner 'config = ActiveRecord::Base.configurations.configs_for(env_name: "production", name: "primary").configuration_hash; abort "APA migration database password missing in Rails configuration" if config[:password].blank?; puts "APA migration database credentials present"'
runuser -u webapp -- bundle exec rails db:migrate
runuser -u webapp -- bundle exec rails apa:bootstrap_admin_on_deploy
