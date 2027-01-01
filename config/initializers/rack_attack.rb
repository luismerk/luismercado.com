require 'digest'

Rails.application.config.after_initialize do
  Rack::Attack.cache.store = ActiveSupport::Cache.lookup_store(:solid_cache_store)

  {
    '/login' => [10, 3.minutes],
    '/activate' => [10, 3.minutes],
    '/forgot-password' => [5, 15.minutes],
    '/reset-password' => [10, 3.minutes]
  }.each do |path, (limit, period)|
    Rack::Attack.throttle("auth#{path}/ip", limit: limit, period: period) do |request|
      next unless request.post? && request.path == path

      ActionDispatch::Request.new(request.env).remote_ip
    end
  end
  { '/login' => [20, 15.minutes], '/forgot-password' => [5, 15.minutes] }.each do |path, (limit, period)|
    Rack::Attack.throttle("auth#{path}/account", limit: limit, period: period) do |request|
      next unless request.post? && request.path == path

      email = request.POST['email_address'].to_s.strip.downcase
      Digest::SHA256.hexdigest(email) if email.present? && email.bytesize <= 254
    rescue Rack::QueryParser::ParameterTypeError, Rack::QueryParser::InvalidParameterError
      nil
    end
  end
end
