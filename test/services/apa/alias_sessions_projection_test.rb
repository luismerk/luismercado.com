require 'test_helper'

class ApaAliasSessionsProjectionTest < ActiveSupport::TestCase
  test 'projects unique sessions for verified alias' do
    session = { 'id' => 140, 'name' => 'Fall', 'year' => 2026 }
    data = { 'alias' => { 'id' => 42, 'sessions' => [session, session, nil] } }
    assert_equal [{ external_id: '140', name: 'Fall', year: 2026 }],
                 Apa::TemporaryConnection.project_alias_sessions(data, alias_id: '42')
  end

  test 'rejects mismatched identity' do
    assert_raises(Apa::TemporaryConnection::UnexpectedResponse) do
      Apa::TemporaryConnection.project_alias_sessions({ 'alias' => { 'id' => 43, 'sessions' => [] } }, alias_id: '42')
    end
  end
end
