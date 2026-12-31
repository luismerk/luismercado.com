require 'test_helper'

class Apa::HistoricalTeamScheduleProjectionTest < ActiveSupport::TestCase
  test 'accepts a verified external team with an empty schedule' do
    assert_equal [],
                 Apa::TemporaryConnection.project_historical_team_schedule({ 'team' => { 'id' => 123, 'matches' => [] } },
                                                                           team_id: '123')
  end

  test 'rejects mismatched team or unavailable schedule' do
    [{ 'team' => { 'id' => 456, 'matches' => [] } }, { 'team' => { 'id' => 123, 'matches' => nil } }].each do |data|
      assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
        Apa::TemporaryConnection.project_historical_team_schedule(data, team_id: '123')
      end
    end
  end
end
