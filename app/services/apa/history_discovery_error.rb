module Apa
  module HistoryDiscoveryError
    class BudgetExpired < TemporaryConnection::Error; end

    def self.describe(error)
      reason, retryable = case error
                          when BudgetExpired then ['batch_time_budget', true]
                          when TemporaryConnection::Throttled then ['rate_limited', true]
                          when TemporaryConnection::ExpiredToken then ['authorization_expired', false]
                          when TemporaryConnection::InvalidToken, TemporaryConnection::RejectedToken then [
                            'authorization_rejected', false
                          ]
                          when TemporaryConnection::Unavailable then ['connection_unavailable', true]
                          when TemporaryConnection::UnexpectedResponse then ['unexpected_response', false]
                          when TemporaryConnection::ForbiddenTeam then ['access_denied', false]
                          when TemporaryConnection::Disabled then ['sync_disabled', false]
                          else ['unknown_connection_error', false]
                          end
      { reason: reason, retryable: retryable }
    end
  end
end
