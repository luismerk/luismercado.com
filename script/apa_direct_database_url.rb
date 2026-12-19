require "uri"

begin
  url = URI.parse(ENV.fetch("DATABASE_URL"))
  unless %w[postgres postgresql].include?(url.scheme) && url.host&.end_with?(".neon.tech") &&
      url.path == "/apa_production" && URI.decode_www_form(url.query.to_s).any? { |key, value| key == "sslmode" && %w[require verify-ca verify-full].include?(value) }
    abort "Invalid APA production migration database configuration"
  end
  url.host = url.host.sub(/-pooler(?=\.)/, "")
  print url.to_s
rescue KeyError, URI::InvalidURIError, ArgumentError
  abort "Invalid APA production migration database configuration"
end
