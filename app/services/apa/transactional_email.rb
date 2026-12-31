require 'erb'

module Apa
  class TransactionalEmail
    TEMPLATE = Rails.root.join('app/views/apa/transactional_email/layout.html.erb')

    def self.render(brand:, heading:, introduction:, description:, action:, url:, notice:)
      ERB.new(File.read(TEMPLATE)).result_with_hash(
        brand: brand, heading: heading, introduction: introduction, description: description,
        action: action, url: url, notice: notice, escape: ERB::Util.method(:html_escape)
      )
    end
  end
end
