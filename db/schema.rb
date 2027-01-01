# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_31_235900) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "apa_history_discovery_checkpoints", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.string "alias_external_id", null: false
    t.jsonb "sessions", default: [], null: false
    t.jsonb "completed_session_ids", default: [], null: false
    t.datetime "discovered_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_id", "alias_external_id"], name: "idx_apa_history_discovery_owner_alias", unique: true
    t.index ["owner_id"], name: "index_apa_history_discovery_checkpoints_on_owner_id"
  end

  create_table "apa_history_games", force: :cascade do |t|
    t.bigint "player_match_id", null: false
    t.integer "number", null: false
    t.string "winner_side"
    t.string "breaker_side"
    t.integer "innings"
    t.integer "home_defenses"
    t.integer "away_defenses"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["player_match_id", "number"], name: "apa_hist_games_identity", unique: true
    t.index ["player_match_id"], name: "index_apa_history_games_on_player_match_id"
  end

  create_table "apa_history_memberships", force: :cascade do |t|
    t.bigint "team_id", null: false
    t.bigint "player_id", null: false
    t.string "external_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["player_id"], name: "index_apa_history_memberships_on_player_id"
    t.index ["team_id", "external_id"], name: "apa_hist_memberships_identity", unique: true
    t.index ["team_id"], name: "index_apa_history_memberships_on_team_id"
  end

  create_table "apa_history_player_matches", force: :cascade do |t|
    t.bigint "team_match_id", null: false
    t.bigint "home_membership_id", null: false
    t.bigint "away_membership_id", null: false
    t.integer "position", null: false
    t.integer "home_skill_level", null: false
    t.integer "away_skill_level", null: false
    t.integer "home_racks", null: false
    t.integer "away_racks", null: false
    t.integer "home_points", null: false
    t.integer "away_points", null: false
    t.string "winner_side", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["away_membership_id"], name: "index_apa_history_player_matches_on_away_membership_id"
    t.index ["home_membership_id"], name: "index_apa_history_player_matches_on_home_membership_id"
    t.index ["team_match_id", "position"], name: "apa_hist_player_matches_identity", unique: true
    t.index ["team_match_id"], name: "index_apa_history_player_matches_on_team_match_id"
  end

  create_table "apa_history_players", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.string "alias_external_id", null: false
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_id", "alias_external_id"], name: "apa_hist_players_identity", unique: true
    t.index ["owner_id"], name: "index_apa_history_players_on_owner_id"
  end

  create_table "apa_history_sessions", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.string "external_id", null: false
    t.string "name", null: false
    t.integer "year", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.jsonb "division_recovery_state", default: {}, null: false
    t.datetime "division_recovery_completed_at"
    t.index ["owner_id", "external_id"], name: "apa_hist_sessions_identity", unique: true
    t.index ["owner_id"], name: "index_apa_history_sessions_on_owner_id"
  end

  create_table "apa_history_team_matches", force: :cascade do |t|
    t.bigint "session_id", null: false
    t.bigint "home_team_id", null: false
    t.bigint "away_team_id", null: false
    t.string "external_id", null: false
    t.integer "week"
    t.datetime "starts_at"
    t.integer "home_points"
    t.integer "away_points"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "scores_imported_at"
    t.datetime "scores_attempted_at"
    t.string "scores_failure"
    t.index ["away_team_id"], name: "index_apa_history_team_matches_on_away_team_id"
    t.index ["home_team_id"], name: "index_apa_history_team_matches_on_home_team_id"
    t.index ["session_id", "external_id"], name: "apa_hist_team_matches_identity", unique: true
    t.index ["session_id"], name: "index_apa_history_team_matches_on_session_id"
  end

  create_table "apa_history_teams", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.bigint "session_id", null: false
    t.string "external_id", null: false
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "schedule_imported_at"
    t.datetime "membership_discovered_at"
    t.index ["owner_id", "external_id"], name: "apa_hist_teams_identity", unique: true
    t.index ["owner_id"], name: "index_apa_history_teams_on_owner_id"
    t.index ["session_id"], name: "index_apa_history_teams_on_session_id"
  end

  create_table "apa_invitations", force: :cascade do |t|
    t.datetime "accepted_at"
    t.datetime "created_at", null: false
    t.datetime "delivered_at"
    t.string "email_address", null: false
    t.datetime "expires_at", null: false
    t.string "role", null: false
    t.string "token_digest", null: false
    t.datetime "updated_at", null: false
    t.index ["email_address"], name: "index_apa_invitations_on_email_address", unique: true
    t.index ["token_digest"], name: "index_apa_invitations_on_token_digest", unique: true
    t.check_constraint "role::text = 'member'::text OR role::text = 'admin'::text OR role::text = 'practice_only'::text OR role::text = 'captain'::text", name: "apa_invitations_valid_role"
  end

  create_table "apa_league_snapshots", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.jsonb "teams", default: [], null: false
    t.datetime "synced_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_id"], name: "index_apa_league_snapshots_on_owner_id", unique: true
    t.check_constraint "jsonb_typeof(teams) = 'array'::text", name: "apa_league_snapshots_teams_array"
  end

  create_table "apa_league_sync_observations", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.datetime "synced_at", null: false
    t.jsonb "teams", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_id", "synced_at"], name: "index_apa_league_sync_observations_on_owner_id_and_synced_at"
    t.check_constraint "jsonb_typeof(teams) = 'array'::text", name: "apa_league_sync_observations_teams_array"
  end

  create_table "apa_login_sessions", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.datetime "expires_at", null: false
    t.string "token_digest", null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id", null: false
    t.index ["expires_at"], name: "index_apa_login_sessions_on_expires_at"
    t.index ["token_digest"], name: "index_apa_login_sessions_on_token_digest", unique: true
    t.index ["user_id"], name: "index_apa_login_sessions_on_user_id"
  end

  create_table "apa_match_plans", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.string "team_external_id", null: false
    t.string "match_external_id", null: false
    t.jsonb "availability", default: {}, null: false
    t.jsonb "required_player_ids", default: [], null: false
    t.jsonb "lineup_player_ids", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_id", "team_external_id", "match_external_id"], name: "index_apa_match_plans_on_owner_team_match", unique: true
    t.index ["owner_id"], name: "index_apa_match_plans_on_owner_id"
  end

  create_table "apa_password_reset_limits", force: :cascade do |t|
    t.string "bucket", null: false
    t.datetime "expires_at", null: false
    t.integer "attempts", default: 0, null: false
    t.index ["bucket"], name: "index_apa_password_reset_limits_on_bucket", unique: true
    t.index ["expires_at"], name: "index_apa_password_reset_limits_on_expires_at"
  end

  create_table "apa_player_stat_snapshots", force: :cascade do |t|
    t.bigint "team_stat_snapshot_id", null: false
    t.bigint "team_player_id", null: false
    t.integer "skill_level"
    t.integer "matches_played"
    t.integer "matches_won"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["team_player_id"], name: "index_apa_player_stat_snapshots_on_team_player_id"
    t.index ["team_stat_snapshot_id", "team_player_id"], name: "apa_player_stats_unique_player", unique: true
    t.index ["team_stat_snapshot_id"], name: "apa_player_stats_on_snapshot"
    t.check_constraint "matches_played IS NULL AND matches_won IS NULL OR matches_played IS NOT NULL AND matches_won IS NOT NULL AND matches_played >= 0 AND matches_played <= 10000 AND matches_won >= 0 AND matches_won <= matches_played", name: "apa_player_stats_valid_matches"
    t.check_constraint "skill_level IS NULL OR skill_level >= 2 AND skill_level <= 7", name: "apa_player_stats_valid_skill"
  end

  create_table "apa_practice_games", force: :cascade do |t|
    t.jsonb "turn_durations", default: [], null: false
    t.bigint "practice_match_id", null: false
    t.integer "game_number", null: false
    t.string "winner", null: false
    t.integer "innings", null: false
    t.integer "player_defensive_shots", null: false
    t.integer "opponent_defensive_shots", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "player_name", limit: 80, null: false
    t.string "opponent_name", limit: 80, null: false
    t.string "point_order", limit: 10, default: "", null: false
    t.integer "player_scratches"
    t.integer "opponent_scratches"
    t.string "finish_reason"
    t.string "breaker"
    t.string "turn_start"
    t.boolean "half_inning", default: false, null: false
    t.index ["practice_match_id", "game_number"], name: "index_apa_practice_games_on_practice_match_id_and_game_number", unique: true
    t.index ["practice_match_id"], name: "index_apa_practice_games_on_practice_match_id"
    t.check_constraint "breaker IS NULL OR breaker::text = 'player'::text OR breaker::text = 'opponent'::text", name: "apa_practice_game_breaker"
    t.check_constraint "finish_reason IS NULL OR finish_reason::text = 'eight_made'::text OR finish_reason::text = 'eight_scratch'::text OR finish_reason::text = 'eight_wrong_pocket'::text OR finish_reason::text = 'eight_on_break'::text OR finish_reason::text = 'eight_early'::text", name: "apa_practice_finish_reason"
    t.check_constraint "finish_reason::text IS DISTINCT FROM 'eight_scratch'::text OR player_scratches IS NULL OR winner::text = 'player'::text AND opponent_scratches >= 1 OR winner::text = 'opponent'::text AND player_scratches >= 1", name: "apa_practice_terminal_scratch"
    t.check_constraint "game_number > 0 AND (winner::text = ANY (ARRAY['player'::character varying::text, 'opponent'::character varying::text]))", name: "apa_practice_game_result"
    t.check_constraint "innings >= 0 AND innings <= 10000 AND player_defensive_shots >= 0 AND player_defensive_shots <= 10000 AND opponent_defensive_shots >= 0 AND opponent_defensive_shots <= 10000", name: "apa_practice_game_counts"
    t.check_constraint "length(TRIM(BOTH FROM player_name)) > 0 AND length(TRIM(BOTH FROM opponent_name)) > 0", name: "apa_practice_game_players_present"
    t.check_constraint "player_scratches IS NULL AND opponent_scratches IS NULL OR player_scratches IS NOT NULL AND opponent_scratches IS NOT NULL AND player_scratches >= 0 AND player_scratches <= 10000 AND opponent_scratches >= 0 AND opponent_scratches <= 10000", name: "apa_practice_game_scratches"
    t.check_constraint "point_order::text = ''::text OR point_order::text ~ '^[12]{0,8}(11|22)$'::text", name: "apa_practice_rack_point_order"
  end

  create_table "apa_practice_matches", force: :cascade do |t|
    t.jsonb "turn_durations", default: [], null: false
    t.bigint "user_id", null: false
    t.string "opponent_name", limit: 80, null: false
    t.date "played_on", null: false
    t.integer "player_race_to"
    t.integer "opponent_race_to"
    t.boolean "manually_finished", default: false, null: false
    t.integer "innings", default: 0, null: false
    t.integer "player_defensive_shots", default: 0, null: false
    t.integer "opponent_defensive_shots", default: 0, null: false
    t.integer "revision", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "current_turn_started_at"
    t.datetime "updated_at", null: false
    t.string "player_name", limit: 80, default: "Me", null: false
    t.string "game_type", default: "eight_ball", null: false
    t.string "race_unit", default: "racks", null: false
    t.string "point_order", limit: 8, default: "", null: false
    t.boolean "track_scratches", default: false, null: false
    t.integer "player_scratches", default: 0, null: false
    t.integer "opponent_scratches", default: 0, null: false
    t.string "breaker_override"
    t.string "lag_winner_name", limit: 80
    t.string "turn_start"
    t.boolean "half_inning", default: false, null: false
    t.boolean "game_started", default: false, null: false
    t.string "classification", default: "practice", null: false
    t.index ["user_id", "played_on"], name: "index_apa_practice_matches_on_user_id_and_played_on"
    t.index ["user_id"], name: "index_apa_practice_matches_on_user_id"
    t.check_constraint "NOT manually_finished OR player_race_to IS NULL", name: "apa_practice_manual_finish"
    t.check_constraint "breaker_override IS NULL OR breaker_override::text = 'player'::text OR breaker_override::text = 'opponent'::text", name: "apa_practice_breaker_override"
    t.check_constraint "classification::text = ANY (ARRAY['practice'::character varying::text, 'competitive'::character varying::text])", name: "apa_practice_matches_classification_check"
    t.check_constraint "game_type::text = 'eight_ball'::text AND race_unit::text = 'racks'::text OR game_type::text = 'nine_ball'::text AND (race_unit::text = ANY (ARRAY['racks'::character varying::text, 'points'::character varying::text]))", name: "apa_practice_game_type"
    t.check_constraint "innings >= 0 AND innings <= 10000 AND player_defensive_shots >= 0 AND player_defensive_shots <= 10000 AND opponent_defensive_shots >= 0 AND opponent_defensive_shots <= 10000", name: "apa_practice_match_counts"
    t.check_constraint "length(TRIM(BOTH FROM opponent_name)) > 0", name: "apa_practice_opponent_present"
    t.check_constraint "length(TRIM(BOTH FROM player_name)) > 0", name: "apa_practice_player_present"
    t.check_constraint "player_race_to IS NULL AND opponent_race_to IS NULL OR player_race_to IS NOT NULL AND opponent_race_to IS NOT NULL AND player_race_to >= 1 AND player_race_to <= 99 AND opponent_race_to >= 1 AND opponent_race_to <= 99", name: "apa_practice_valid_race"
    t.check_constraint "player_scratches >= 0 AND player_scratches <= 10000 AND opponent_scratches >= 0 AND opponent_scratches <= 10000 AND (track_scratches OR player_scratches = 0 AND opponent_scratches = 0)", name: "apa_practice_live_scratches"
    t.check_constraint "point_order::text ~ '^[12]{0,8}$'::text", name: "apa_practice_live_point_order"
  end

  create_table "apa_prediction_snapshots", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.string "team_external_id", null: false
    t.string "opponent_team_external_id", null: false
    t.string "match_external_id", null: false
    t.string "model_version", limit: 80, null: false
    t.string "strategy", null: false
    t.string "lineup_approach", null: false
    t.boolean "allow_conditional", default: false, null: false
    t.datetime "captured_at", null: false
    t.datetime "scheduled_start_at", null: false
    t.jsonb "matchups", null: false
    t.jsonb "score_distribution", null: false
    t.float "win_probability", null: false
    t.float "tie_probability", null: false
    t.float "loss_probability", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_id", "team_external_id", "match_external_id", "model_version", "strategy", "lineup_approach", "allow_conditional"], name: "apa_prediction_snapshot_identity", unique: true
    t.check_constraint "captured_at < scheduled_start_at", name: "apa_prediction_snapshot_prospective"
    t.check_constraint "jsonb_typeof(matchups) = 'array'::text AND jsonb_array_length(matchups) = 5", name: "apa_prediction_snapshot_five_matchups"
    t.check_constraint "jsonb_typeof(score_distribution) = 'array'::text AND jsonb_array_length(score_distribution) > 0", name: "apa_prediction_snapshot_distribution"
    t.check_constraint "team_external_id::text <> opponent_team_external_id::text", name: "apa_prediction_snapshot_distinct_teams"
    t.check_constraint "win_probability >= 0::double precision AND win_probability <= 1::double precision AND tie_probability >= 0::double precision AND tie_probability <= 1::double precision AND loss_probability >= 0::double precision AND loss_probability <= 1::double precision AND abs(win_probability + tie_probability + loss_probability - 1::double precision) < 0.000001::double precision", name: "apa_prediction_snapshot_probabilities"
  end

  create_table "apa_team_players", force: :cascade do |t|
    t.bigint "team_id", null: false
    t.string "name", limit: 80, null: false
    t.integer "skill_level"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["team_id"], name: "index_apa_team_players_on_team_id"
    t.check_constraint "length(btrim(name::text)) > 0", name: "apa_team_players_nonempty_name"
    t.check_constraint "skill_level IS NULL OR skill_level >= 2 AND skill_level <= 7", name: "apa_team_players_valid_skill"
  end

  create_table "apa_team_session_results", force: :cascade do |t|
    t.bigint "team_id", null: false
    t.integer "year", null: false
    t.string "season", null: false
    t.integer "session_points"
    t.integer "matches_played"
    t.integer "matches_won"
    t.integer "matches_tied"
    t.integer "division_rank"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["team_id", "year", "season"], name: "apa_team_session_results_unique", unique: true
    t.index ["team_id"], name: "index_apa_team_session_results_on_team_id"
    t.check_constraint "division_rank IS NULL OR division_rank >= 1 AND division_rank <= 1000", name: "apa_history_valid_rank"
    t.check_constraint "matches_played IS NULL AND matches_won IS NULL AND matches_tied IS NULL OR matches_played IS NOT NULL AND matches_won IS NOT NULL AND matches_played >= 0 AND matches_played <= 10000 AND matches_won >= 0 AND matches_won <= matches_played AND (matches_tied IS NULL OR matches_tied >= 0 AND matches_tied <= (matches_played - matches_won))", name: "apa_history_valid_matches"
    t.check_constraint "session_points IS NOT NULL OR matches_played IS NOT NULL OR division_rank IS NOT NULL", name: "apa_history_has_data"
    t.check_constraint "session_points IS NULL OR session_points >= 0 AND session_points <= 100000", name: "apa_history_valid_points"
    t.check_constraint "year >= 1979 AND year <= 2100 AND (season::text = ANY (ARRAY['spring'::character varying::text, 'summer'::character varying::text, 'fall'::character varying::text]))", name: "apa_history_valid_session"
  end

  create_table "apa_team_stat_snapshots", force: :cascade do |t|
    t.bigint "team_id", null: false
    t.string "session_label", limit: 80, null: false
    t.date "recorded_on", null: false
    t.integer "session_points"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["team_id", "session_label", "recorded_on"], name: "apa_team_stats_unique_date", unique: true
    t.index ["team_id"], name: "index_apa_team_stat_snapshots_on_team_id"
    t.check_constraint "length(btrim(session_label::text)) > 0", name: "apa_team_stats_nonempty_session"
    t.check_constraint "session_points IS NULL OR session_points >= 0 AND session_points <= 100000", name: "apa_team_stats_valid_points"
  end

  create_table "apa_teams", force: :cascade do |t|
    t.bigint "owner_id", null: false
    t.string "name", limit: 80, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["owner_id", "name"], name: "index_apa_teams_on_owner_id_and_name", unique: true
    t.index ["owner_id"], name: "index_apa_teams_on_owner_id"
    t.check_constraint "length(btrim(name::text)) > 0", name: "apa_teams_nonempty_name"
  end

  create_table "apa_users", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.string "email_address", null: false
    t.string "password_digest", null: false
    t.string "role", default: "member", null: false
    t.datetime "updated_at", null: false
    t.string "practice_display_name", limit: 80, default: "Me", null: false
    t.index ["email_address"], name: "index_apa_users_on_email_address", unique: true
    t.check_constraint "role::text = 'member'::text OR role::text = 'admin'::text OR role::text = 'practice_only'::text OR role::text = 'captain'::text", name: "apa_users_valid_role"
  end

  create_table "solid_cache_entries", force: :cascade do |t|
    t.binary "key", null: false
    t.binary "value", null: false
    t.datetime "created_at", null: false
    t.bigint "key_hash", null: false
    t.integer "byte_size", null: false
    t.index ["byte_size"], name: "index_solid_cache_entries_on_byte_size"
    t.index ["key_hash", "byte_size"], name: "index_solid_cache_entries_on_key_hash_and_byte_size"
    t.index ["key_hash"], name: "index_solid_cache_entries_on_key_hash", unique: true
  end

  add_foreign_key "apa_history_discovery_checkpoints", "apa_users", column: "owner_id"
  add_foreign_key "apa_history_games", "apa_history_player_matches", column: "player_match_id"
  add_foreign_key "apa_history_memberships", "apa_history_players", column: "player_id"
  add_foreign_key "apa_history_memberships", "apa_history_teams", column: "team_id"
  add_foreign_key "apa_history_player_matches", "apa_history_memberships", column: "away_membership_id"
  add_foreign_key "apa_history_player_matches", "apa_history_memberships", column: "home_membership_id"
  add_foreign_key "apa_history_player_matches", "apa_history_team_matches", column: "team_match_id"
  add_foreign_key "apa_history_players", "apa_users", column: "owner_id"
  add_foreign_key "apa_history_sessions", "apa_users", column: "owner_id"
  add_foreign_key "apa_history_team_matches", "apa_history_sessions", column: "session_id"
  add_foreign_key "apa_history_team_matches", "apa_history_teams", column: "away_team_id"
  add_foreign_key "apa_history_team_matches", "apa_history_teams", column: "home_team_id"
  add_foreign_key "apa_history_teams", "apa_history_sessions", column: "session_id"
  add_foreign_key "apa_history_teams", "apa_users", column: "owner_id"
  add_foreign_key "apa_league_snapshots", "apa_users", column: "owner_id"
  add_foreign_key "apa_league_sync_observations", "apa_users", column: "owner_id"
  add_foreign_key "apa_login_sessions", "apa_users", column: "user_id"
  add_foreign_key "apa_match_plans", "apa_users", column: "owner_id"
  add_foreign_key "apa_player_stat_snapshots", "apa_team_players", column: "team_player_id"
  add_foreign_key "apa_player_stat_snapshots", "apa_team_stat_snapshots", column: "team_stat_snapshot_id"
  add_foreign_key "apa_practice_games", "apa_practice_matches", column: "practice_match_id"
  add_foreign_key "apa_practice_matches", "apa_users", column: "user_id"
  add_foreign_key "apa_prediction_snapshots", "apa_users", column: "owner_id"
  add_foreign_key "apa_team_players", "apa_teams", column: "team_id"
  add_foreign_key "apa_team_session_results", "apa_teams", column: "team_id"
  add_foreign_key "apa_team_stat_snapshots", "apa_teams", column: "team_id"
  add_foreign_key "apa_teams", "apa_users", column: "owner_id"
end
