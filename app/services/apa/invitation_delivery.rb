require 'open3'
require 'json'
require 'uri'
require 'tempfile'

module Apa
  class InvitationDelivery
    class DeliveryError < StandardError; end

    def self.call(email:, token:, role: :admin, runner: Open3.method(:capture3), pool: false)
      sender = ENV['APA_INVITATION_FROM_EMAIL'].to_s
      host = pool ? ENV.fetch('POOL_HOST', 'pool.luismercado.com') : ENV['APA_HOST'].to_s
      raise DeliveryError, 'Invalid invitation role' if pool && role.to_s != 'practice_only'
      raise DeliveryError, 'Invalid invitation configuration' unless URI::MailTo::EMAIL_REGEXP.match?(sender) &&
                                                                     host.match?(/\A[a-z0-9-]+(?:\.[a-z0-9-]+)+\z/)

      link = URI::HTTPS.build(host: host, path: '/activate', fragment: "token=#{token}").to_s
      practice = role.to_s == 'practice_only'
      subject = practice ? 'Activate your APA Practice account' : 'Activate your APA Captain account'
      introduction = practice ? 'You have been invited to use the APA Practice Tracker:' : 'Your administrator invitation:'
      subject = 'Activate your Pool Tracker account' if pool
      introduction = 'You have been invited to use Pool Tracker:' if pool
      notice = 'This single-use link expires in 24 hours. If you did not expect this email, ignore it.'
      html = TransactionalEmail.render(
        brand: pool ? 'Pool Tracker' : 'APA Captain Dashboard',
        heading: "You're invited!",
        introduction: introduction.delete_suffix(':') + '.',
        description: 'Activate your account to choose your password and get started.',
        action: 'Activate my account', url: link, notice: notice
      )
      payload = {
        FromEmailAddress: sender,
        Destination: { ToAddresses: [email] },
        Content: { Simple: {
          Subject: { Data: subject, Charset: 'UTF-8' },
          Body: { Text: {
            Data: "#{introduction}\n\n#{link}\n\nThis single-use link expires in 24 hours. Open it to choose your password. If you did not expect this email, ignore it.", Charset: 'UTF-8'
          }, Html: { Data: html, Charset: 'UTF-8' } }
        } }
      }
      deliver(payload, runner: runner)
    end

    def self.deliver(payload, runner: Open3.method(:capture3))
      # Use a private temporary payload file instead of /dev/stdin, whose
      # availability can depend on the execution environment. Never place the
      # activation token in argv or logs. Tempfile removes the file on exit.
      Tempfile.create(['apa-invitation-', '.json'], binmode: true) do |file|
        file.write(JSON.generate(payload))
        file.flush
        _stdout, stderr, status = runner.call(
          { 'AWS_PAGER' => '', 'AWS_CLI_AUTO_PROMPT' => 'off', 'AWS_MAX_ATTEMPTS' => '2' },
          'aws', 'sesv2', 'send-email',
          '--region', ENV.fetch('APA_SES_REGION', 'us-east-1'), '--no-cli-pager',
          '--cli-connect-timeout', '10', '--cli-read-timeout', '20',
          '--cli-input-json', "file://#{file.path}"
        )
        unless status.success?
          raise DeliveryError, "SES invitation delivery failed (#{failure_category(stderr, status.exitstatus)})"
        end
      end
    rescue Errno::ENOENT
      raise DeliveryError, 'AWS CLI unavailable for invitation delivery'
    rescue IOError, SystemCallError
      raise DeliveryError, 'Unable to execute AWS CLI or prepare invitation payload'
    end

    # Log only pre-defined diagnostic categories. AWS CLI errors may include
    # the full JSON payload, addresses, or other sensitive data.
    def self.failure_category(stderr, exit_status)
      code = stderr[/An error occurred \(([A-Za-z0-9]+)\) when calling the SendEmail operation/, 1]
      allowed = %w[AccessDenied AccessDeniedException MessageRejected MailFromDomainNotVerifiedException
                   AccountSuspendedException SendingPausedException BadRequestException NotFoundException
                   TooManyRequestsException LimitExceededException InvalidClientTokenId ExpiredTokenException
                   UnrecognizedClientException SignatureDoesNotMatch]
      return code if allowed.include?(code)
      if stderr.match?(/Unable to locate credentials|NoCredentialProviders|Error loading credentials/i)
        return 'credentials unavailable'
      end
      if stderr.match?(/Error parsing parameter|Unable to load paramfile|Invalid JSON|Parameter validation failed/i)
        return 'CLI payload rejected'
      end
      return 'CLI incompatible' if stderr.match?(/Unknown options|Invalid choice/i)
      if stderr.match?(/Could not connect|Connect timeout|Read timeout|SSL validation failed/i)
        return 'SES endpoint connection failed'
      end

      "unclassified CLI failure, exit #{exit_status || 'signal'}"
    end
    private_class_method :failure_category
  end
end
