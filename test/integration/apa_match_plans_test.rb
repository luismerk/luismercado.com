require 'test_helper'

class ApaMatchPlansTest < ActionDispatch::IntegrationTest
  setup do
    @owner = Apa::User.create!(email_address: 'plan-owner@example.test', password: 'example-passphrase', role: :captain)
    @other = Apa::User.create!(email_address: 'plan-other@example.test', password: 'example-passphrase', role: :captain)
    @players = (1..6).map { |id| { external_id: id.to_s, name: "Player #{id}", skill_level: id == 1 ? nil : 4 } }
    @owner.create_league_snapshot!(synced_at: Time.current,
                                   teams: [{ external_id: '12', name: 'Team',
                                             players: @players, schedule: { matches: [{ external_id: '1200' }] } }])
    @path = '/api/teams/12/matches/1200/plan'
    @plan = { availability: { '6' => 'unavailable' }, required_player_ids: ['1'], lineup_player_ids: %w[1 2 3 4 5] }
    host! ENV.fetch('APA_HOST')
  end

  def sign_in(user)
    post '/login', params: { email_address: user.email_address, password: 'example-passphrase' },
                   headers: { 'REMOTE_ADDR' => "192.0.2.#{(user.id % 250) + 1}" }
    assert_response :see_other
  end

  test 'save and restore a plan while rejecting invalid selections' do
    sign_in(@owner)
    get @path
    assert_response :success
    assert_empty response.parsed_body.fetch('lineup_player_ids')
    put @path, params: @plan, as: :json
    assert_response :success
    get @path
    assert_equal %w[1 2 3 4 5], response.parsed_body.fetch('lineup_player_ids')
    put @path, params: @plan.merge(lineup_player_ids: %w[1 2 3 4 6]), as: :json
    assert_response :unprocessable_entity
    assert_equal %w[1 2 3 4 5], @owner.match_plans.sole.lineup_player_ids
  end

  test 'member cannot access captain plans' do
    @owner.update!(role: :member)
    sign_in(@owner)
    get @path
    assert_response :forbidden
    put @path, params: @plan, as: :json
    assert_response :forbidden
    assert_empty @owner.match_plans
  end

  test 'another owner cannot read or write the plan' do
    sign_in(@owner)
    put @path, params: @plan, as: :json
    assert_response :success
    delete '/logout'
    sign_in(@other)
    get @path
    assert_response :not_found
    put @path, params: @plan, as: :json
    assert_response :not_found
    assert_empty @other.match_plans
  end
end
