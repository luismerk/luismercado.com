namespace :apa do
  desc 'Issue the initial administrator invitation if needed'
  task bootstrap_admin: :environment do
    result = Apa::BootstrapAdmin.call(email: ENV.fetch('APA_BOOTSTRAP_ADMIN_EMAIL', nil))
    puts "APA bootstrap: #{result}"
  end

  desc 'Attempt initial administrator invitation without aborting a healthy deployment on email errors'
  task bootstrap_admin_on_deploy: :environment do
    result = Apa::BootstrapAdmin.call_on_deploy(email: ENV.fetch('APA_BOOTSTRAP_ADMIN_EMAIL', nil))
    puts "APA bootstrap: #{result}"
  end
end
