require "test_helper"

module Apa
  class LoginSessionTest < ActiveSupport::TestCase
    test "stores a digest, expires and can be revoked" do
      user = User.create!(email_address: "captain@example.test", password: "example-passphrase")
      record, token = LoginSession.issue!(user)
      assert_not_equal token, record.token_digest
      assert_equal record, LoginSession.active_for(token)
      assert_nil LoginSession.active_for("invalid")
      record.update!(expires_at: 1.second.ago)
      assert_nil LoginSession.active_for(token)
      record, token = LoginSession.issue!(user)
      record.destroy!
      assert_nil LoginSession.active_for(token)
    end
  end
end
