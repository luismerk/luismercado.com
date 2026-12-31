class AddClassificationToApaPracticeMatches < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_practice_matches, :classification, :string, default: 'practice', null: false
    add_check_constraint :apa_practice_matches, "classification IN ('practice', 'competitive')",
                         name: 'apa_practice_matches_classification_check'
  end
end
