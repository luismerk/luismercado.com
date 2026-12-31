require 'test_helper'
require_relative '../../script/apa_direct_database_url'
require 'erb'
require 'yaml'
require 'open3'

class ApaDirectDatabaseUrlTest < ActiveSupport::TestCase
  test 'preserves encoded username and password, host port and query exactly' do
    input = 'postgresql://captain%40example:secret%3A%40%2B%2F@ep-demo-pooler.us-east-1.aws.neon.tech:5432/apa_production?sslmode=require&channel_binding=require'
    expected = 'postgresql://captain%40example:secret%3A%40%2B%2F@ep-demo.us-east-1.aws.neon.tech:5432/apa_production?sslmode=require&channel_binding=require'
    assert_equal expected, ApaDirectDatabaseUrl.call(input)
  end

  test 'command-line transformation writes only the complete transformed URL' do
    input = 'postgresql://captain:secret%40value@ep-demo-pooler.us-east-1.aws.neon.tech/apa_production?sslmode=require'
    output, stderr, status = Open3.capture3({ 'DATABASE_URL' => input }, RbConfig.ruby,
                                            Rails.root.join('script/apa_direct_database_url.rb').to_s)
    assert status.success?, stderr
    assert_equal input.sub('@ep-demo-pooler.', '@ep-demo.'), output
  end

  test 'leaves a direct URL intact' do
    input = 'postgresql://captain:secret@ep-demo.us-east-1.aws.neon.tech/apa_production?sslmode=require'
    assert_equal input, ApaDirectDatabaseUrl.call(input)
  end

  test 'rejects missing or empty credentials, non-Neon hosts, wrong database and non-TLS' do
    base = 'postgresql://captain:secret@ep-demo-pooler.us-east-1.aws.neon.tech/apa_production?sslmode=require'
    [
      base.sub(':secret', ''), base.sub('secret', ''), base.sub('.neon.tech', '.example.com'),
      base.sub('apa_production', 'wrong_database'), base.sub('sslmode=require', 'sslmode=disable'), nil
    ].each do |input|
      assert_raises(ApaDirectDatabaseUrl::InvalidConfiguration) { ApaDirectDatabaseUrl.call(input) }
    end
  end

  test 'production Rails database configuration resolves the direct endpoint and password' do
    input = 'postgresql://captain:secret%3A%40%2B%2F@ep-demo-pooler.us-east-1.aws.neon.tech/apa_production?sslmode=require&channel_binding=require'
    previous = ENV.fetch('DATABASE_URL', nil)
    ENV['DATABASE_URL'] = ApaDirectDatabaseUrl.call(input)
    rendered = ERB.new(File.read(Rails.root.join('config/database.yml'))).result
    parsed = YAML.safe_load(rendered, aliases: true)
    configuration = ActiveRecord::DatabaseConfigurations.new(parsed).configs_for(env_name: 'production',
                                                                                 name: 'primary').configuration_hash
    assert_equal 'ep-demo.us-east-1.aws.neon.tech', configuration[:host]
    assert_equal 'apa_production', configuration[:database]
    assert_equal 'captain', configuration[:username]
    assert_equal 'secret:@+/', configuration[:password]
    assert_equal 'require', configuration[:sslmode]
  ensure
    ENV['DATABASE_URL'] = previous
  end
end
