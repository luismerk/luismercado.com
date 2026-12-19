require "test_helper"

module Apa
  class UserTest < ActiveSupport::TestCase
    test "normalizes email and authenticates a password" do
      user = User.create!(email_address: "  Captain@Example.test ", password: "example-passphrase")
      assert_equal "captain@example.test", user.email_address
      assert user.authenticate("example-passphrase")
      assert_not user.authenticate("incorrect")
      assert_not_equal "example-passphrase", user.password_digest
    end

    test "rejects short passwords and duplicate normalized emails" do
      assert_not User.new(email_address: "short@example.test", password: "short").valid?
      User.create!(email_address: "captain@example.test", password: "example-passphrase")
      assert_not User.new(email_address: "CAPTAIN@example.test", password: "another-passphrase").valid?
    end

    test "password changes revoke login sessions" do
      user = User.create!(email_address: "captain@example.test", password: "example-passphrase")
      _, token = LoginSession.issue!(user)
      user.update!(password: "a-new-passphrase")
      assert_nil LoginSession.active_for(token)
    end
  end
end
