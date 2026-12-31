require 'json'
require 'tempfile'
require 'timeout'

module Apa
  # Runs the same dependency-free TypeScript calculation used by the planner.
  # Never expose the owner-scoped input or process stderr in application logs.
  class ProspectiveForecastRunner
    class Unavailable < StandardError; end

    def call(input)
      Tempfile.create('apa-forecast-input') do |source|
        Tempfile.create('apa-forecast-output') do |output|
          source.write(JSON.generate(input))
          source.rewind
          pid = Process.spawn(
            { 'PATH' => ENV.fetch('PATH', '') },
            ENV.fetch('APA_FORECAST_NODE', 'node'), Rails.root.join('script/apa_prospective_forecast.ts').to_s,
            in: source, out: output, err: File::NULL, unsetenv_others: true
          )
          begin
            status = Timeout.timeout(60) { Process.wait2(pid).last }
          rescue Timeout::Error
            begin
              Process.kill('KILL', pid)
            rescue StandardError
              nil
            end
            begin
              Process.wait(pid)
            rescue StandardError
              nil
            end
            raise Unavailable, 'Forecast computation timed out'
          end
          raise Unavailable, 'Forecast computation failed' unless status.success?

          output.rewind
          JSON.parse(output.read(1.megabyte))
        end
      end
    rescue Errno::ENOENT, JSON::ParserError
      raise Unavailable, 'Forecast runtime unavailable or invalid output'
    end
  end
end
