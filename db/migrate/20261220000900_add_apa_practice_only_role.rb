class AddApaPracticeOnlyRole < ActiveRecord::Migration[8.1]
  OLD_ROLES = "role IN ('member', 'admin')".freeze
  NEW_ROLES = "role = 'member' OR role = 'admin' OR role = 'practice_only'".freeze

  def change
    remove_check_constraint :apa_users, OLD_ROLES, name: "apa_users_valid_role"
    add_check_constraint :apa_users, NEW_ROLES, name: "apa_users_valid_role"
    remove_check_constraint :apa_invitations, OLD_ROLES, name: "apa_invitations_valid_role"
    add_check_constraint :apa_invitations, NEW_ROLES, name: "apa_invitations_valid_role"
  end
end
