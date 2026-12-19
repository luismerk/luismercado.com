namespace :apa do
  desc "Issue the initial administrator invitation if needed"
  task bootstrap_admin: :environment do
    result = Apa::BootstrapAdmin.call(email: ENV["APA_BOOTSTRAP_ADMIN_EMAIL"])
    puts "APA bootstrap: #{result}"
  end
end
