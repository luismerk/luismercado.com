require 'uri'

module ApaDirectDatabaseUrl
  class InvalidConfiguration < StandardError; end

  def self.call(value)
    # Validate the URL with URI, but never reserialize its userinfo. Preserve
    # every byte of the original credentials, port, database, and query.
    url = URI.parse(value)
    authority = value.match(%r{\Apostgres(?:ql)?://([^:/?\#@]+):([^/?\#@]+)@([^:/?\#@]+)(?=[:/])})
    unless authority && url.host == authority[3] && url.host.end_with?('.neon.tech') &&
           url.path == '/apa_production' && !url.fragment &&
           URI.decode_www_form(url.query.to_s).any? do |key, value|
             key == 'sslmode' && %w[require verify-ca verify-full].include?(value)
           end
      raise InvalidConfiguration,
            'Invalid APA production migration database configuration (check credentials, host, database and TLS)'
    end

    direct_host = url.host.sub(/-pooler(?=\.)/, '')
    direct = value.dup
    direct[authority.begin(3)...authority.end(3)] = direct_host
    direct
  rescue URI::Error, ArgumentError, TypeError
    raise InvalidConfiguration, 'Invalid APA production migration database configuration'
  end
end

if $PROGRAM_NAME == __FILE__
  begin
    print ApaDirectDatabaseUrl.call(ENV.fetch('DATABASE_URL'))
  rescue ApaDirectDatabaseUrl::InvalidConfiguration, KeyError => e
    abort(e.is_a?(KeyError) ? 'DATABASE_URL is missing' : e.message)
  end
end
