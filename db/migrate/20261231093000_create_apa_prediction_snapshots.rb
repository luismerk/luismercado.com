class CreateApaPredictionSnapshots < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_prediction_snapshots do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }, index: false
      t.string :team_external_id, null: false
      t.string :opponent_team_external_id, null: false
      t.string :match_external_id, null: false
      t.string :model_version, null: false, limit: 80
      t.string :strategy, null: false
      t.string :lineup_approach, null: false
      t.boolean :allow_conditional, null: false, default: false
      t.datetime :captured_at, null: false
      t.datetime :scheduled_start_at, null: false
      t.jsonb :matchups, null: false
      t.jsonb :score_distribution, null: false
      t.float :win_probability, null: false
      t.float :tie_probability, null: false
      t.float :loss_probability, null: false
      t.timestamps
      t.index %i[owner_id team_external_id match_external_id model_version strategy lineup_approach allow_conditional],
              unique: true, name: "apa_prediction_snapshot_identity"
      t.check_constraint "captured_at < scheduled_start_at", name: "apa_prediction_snapshot_prospective"
      t.check_constraint "team_external_id <> opponent_team_external_id", name: "apa_prediction_snapshot_distinct_teams"
      t.check_constraint "jsonb_typeof(matchups) = 'array' AND jsonb_array_length(matchups) = 5",
                         name: "apa_prediction_snapshot_five_matchups"
      t.check_constraint "jsonb_typeof(score_distribution) = 'array' AND jsonb_array_length(score_distribution) > 0",
                         name: "apa_prediction_snapshot_distribution"
      t.check_constraint "win_probability BETWEEN 0 AND 1 AND tie_probability BETWEEN 0 AND 1 AND loss_probability BETWEEN 0 AND 1 AND abs(win_probability + tie_probability + loss_probability - 1) < 0.000001",
                         name: "apa_prediction_snapshot_probabilities"
    end
  end
end
