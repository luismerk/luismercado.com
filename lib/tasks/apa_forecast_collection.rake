namespace :apa do
  desc 'Collect eligible prospective forecasts (requires APA_FORECAST_COLLECTION_ENABLED=true)'
  task collect_forecasts: :environment do
    abort 'Forecast collection disabled' unless ENV['APA_FORECAST_COLLECTION_ENABLED'] == 'true'

    counts = Hash.new(0)
    Apa::User.where(role: %w[captain admin]).find_each do |owner|
      Apa::ProspectiveForecastCollection.new(owner: owner).call.each do |result|
        counts[result.fetch(:status)] += 1
      end
    end
    puts counts.to_json
    abort 'Forecast runtime unavailable' if counts['runtime_unavailable'].positive?
  end
end
