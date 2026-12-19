# This file is auto-generated from the current state of the database.
# Use the migrations to modify the database incrementally.
ActiveRecord::Schema[8.1].define(version: 2026_12_19_000200) do
  enable_extension "pg_catalog.plpgsql"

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

  create_table "apa_users", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.string "email_address", null: false
    t.string "password_digest", null: false
    t.datetime "updated_at", null: false
    t.index ["email_address"], name: "index_apa_users_on_email_address", unique: true
  end

  add_foreign_key "apa_login_sessions", "apa_users", column: "user_id"
end
