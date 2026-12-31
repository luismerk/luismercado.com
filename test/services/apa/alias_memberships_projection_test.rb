require 'test_helper'

class ApaAliasMembershipsProjectionTest < ActiveSupport::TestCase
  test 'projects unique memberships with verified alias' do
    player = { 'id' => 123, 'team' => { 'id' => 456, 'name' => 'Watkins' } }
    data = { 'alias' => { 'id' => 42, 'players' => [player, player, nil] } }
    assert_equal [{ player_external_id: '123', team_external_id: '456', team_name: 'Watkins' }],
                 Apa::TemporaryConnection.project_alias_memberships(data, alias_id: '42')
  end

  test 'rejects mismatched alias' do
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      Apa::TemporaryConnection.project_alias_memberships({ 'alias' => { 'id' => 43, 'players' => [] } }, alias_id: '42')
    end
  end
end
