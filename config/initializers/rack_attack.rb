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
end
