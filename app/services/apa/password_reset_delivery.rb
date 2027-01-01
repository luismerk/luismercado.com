require 'uri'
require 'open3'

module Apa
  class PasswordResetDelivery
    def self.call(user:, pool: false, token: nil, runner: Open3.method(:capture3))
      sender = ENV['APA_INVITATION_FROM_EMAIL'].to_s
      host = pool ? ENV.fetch('POOL_HOST', 'pool.luismercado.com') : ENV['APA_HOST'].to_s
      unless URI::MailTo::EMAIL_REGEXP.match?(sender) && host.match?(/\A[a-z0-9-]+(?:\.[a-z0-9-]+)+\z/)
        raise InvitationDelivery::DeliveryError, 'Invalid password email configuration'
      end

      brand = pool ? 'Pool Tracker' : 'APA Captain Dashboard'
      heading = token ? 'Reset your password' : 'Password updated'
      introduction = token ? "We received a request to reset your #{brand} password." : 'Your password has been changed.'
      description = token ? 'Choose a new password using the link below.' : 'Sign in using your new password.'
      action = token ? 'Reset my password' : 'Sign in to my account'
      notice = if token
                 'This single-use link expires in 30 minutes. If you did not request a reset, ignore this email.'
               else
                 'If you did not change your password, contact the administrator immediately.'
               end
      url = URI::HTTPS.build(host: host, path: token ? '/reset-password' : '/login',
                             fragment: token ? "token=#{token}" : nil).to_s
      html = TransactionalEmail.render(brand: brand, heading: heading, introduction: introduction,
                                       description: description, action: action, url: url, notice: notice)
      payload = {
        FromEmailAddress: sender,
        Destination: { ToAddresses: [user.email_address] },
        Content: { Simple: {
          Subject: { Data: heading, Charset: 'UTF-8' },
          Body: {
            Text: { Data: [introduction, description, url, notice].join("\n\n"), Charset: 'UTF-8' },
            Html: { Data: html, Charset: 'UTF-8' }
          }
        } }
      }
      InvitationDelivery.deliver(payload, runner: runner)
    end
  end
end
