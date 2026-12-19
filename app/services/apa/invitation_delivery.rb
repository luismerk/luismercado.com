require "open3"
require "json"
require "uri"

module Apa
  class InvitationDelivery
    class DeliveryError < StandardError; end

    def self.call(email:, token:)
      sender = ENV.fetch("APA_INVITATION_FROM_EMAIL")
      host = ENV.fetch("APA_HOST")
      raise DeliveryError, "Invalid invitation configuration" unless URI::MailTo::EMAIL_REGEXP.match?(sender) &&
        host.match?(/\A[a-z0-9-]+(?:\.[a-z0-9-]+)+\z/)

      link = URI::HTTPS.build(host: host, path: "/activate", fragment: "token=#{token}").to_s
      payload = {
        FromEmailAddress: sender,
        Destination: { ToAddresses: [email] },
        Content: { Simple: {
          Subject: { Data: "Activate your APA Captain account", Charset: "UTF-8" },
          Body: { Text: { Data: "Your administrator invitation:\n\n#{link}\n\nThis single-use link expires in 24 hours. Open it to choose your password. If you did not expect this email, ignore it.", Charset: "UTF-8" } }
        } }
      }
      # Use the instance IAM role; pass the sensitive payload via stdin, not argv or logs.
      _stdout, _stderr, status = Open3.capture3("aws", "sesv2", "send-email",
        "--region", ENV.fetch("APA_SES_REGION", "us-east-1"), "--no-cli-pager",
        "--cli-input-json", "file:///dev/stdin", stdin_data: JSON.generate(payload))
      raise DeliveryError, "SES invitation delivery failed; check identity verification and instance permissions" unless status.success?
    rescue Errno::ENOENT
      raise DeliveryError, "AWS CLI unavailable for invitation delivery"
    end
  end
end
