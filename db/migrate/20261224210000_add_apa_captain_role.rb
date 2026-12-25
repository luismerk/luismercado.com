class AddApaCaptainRole < ActiveRecord::Migration[8.1]
  OLD_ROLES = "role = 'member' OR role = 'admin' OR role = 'practice_only'".freeze
  NEW_ROLES = "#{OLD_ROLES} OR role = 'captain'".freeze

  def change
    [:apa_users, :apa_invitations].each do |table|
      name = "#{table}_valid_role"
      remove_check_constraint table, OLD_ROLES, name: name
      add_check_constraint table, NEW_ROLES, name: name
    end
  end
end
