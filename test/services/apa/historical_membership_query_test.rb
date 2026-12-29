require "test_helper"

module Apa
  class HistoricalMembershipQueryTest < ActiveSupport::TestCase
    test "historical membership query explicitly disables current and active filters" do
      assert_match(/players\(session: \$session, format: EIGHT, current: null, active: null\)/, TemporaryConnection::ALIAS_MEMBERSHIPS_QUERY)
    end

    test "historical eight ball membership is retained by projection" do
      data = {
        "alias" => {
          "id" => 123,
          "players" => [
            { "id" => 456, "team" => { "id" => 789, "name" => "Historical Team", "active" => false } }
          ]
        }
      }

      assert_equal [
        { player_external_id: "456", team_external_id: "789", team_name: "Historical Team" }
      ], TemporaryConnection.project_alias_memberships(data, alias_id: 123)
    end
  end
end
