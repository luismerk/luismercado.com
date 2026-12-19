require "io/console"

namespace :apa do
  desc "Create an APA user interactively (no password in shell history)"
  task create_user: :environment do
    abort "Run this task in an interactive terminal." unless $stdin.tty?
    print "Email: "
    email = $stdin.gets&.strip
    password = $stdin.getpass("Password (at least 12 characters): ")
    confirmation = $stdin.getpass("Confirm password: ")
    user = Apa::User.new(email_address: email, password: password, password_confirmation: confirmation)
    if user.save
      puts "APA user created."
    else
      abort user.errors.full_messages.join(", ")
    end
  end

  desc "Remove expired APA login sessions"
  task prune_sessions: :environment do
    puts "Removed #{Apa::LoginSession.where("expires_at <= ?", Time.current).delete_all} expired sessions."
  end
end
