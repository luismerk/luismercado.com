ENV["RAILS_ENV"] ||= "test"
ENV["APA_HOST"] ||= "apa.localhost"
require_relative "../config/environment"
require "rails/test_help"

class ActiveSupport::TestCase
  # Keep authentication and route tests small and deterministic.
end
