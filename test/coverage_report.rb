# Optional native Ruby line coverage, without a new gem dependency.
require 'coverage'
Coverage.start(lines: true)
at_exit do
  root = File.expand_path('..', __dir__) + '/'
  results = Coverage.result.select { |path, _| path.start_with?(root + 'app/') }
  files = Dir.glob(root + 'app/**/*.rb')
  covered = total = 0
  files.each do |path|
    lines = results.dig(path, :lines)
    unless lines
      puts "UNLOADED #{path.delete_prefix(root)}"
      next
    end
    count = lines.compact.size
    hit = lines.count { |n| n && n > 0 }
    total += count
    covered += hit
    puts format('%6.2f%% %s (%d/%d)', count.zero? ? 100 : 100.0 * hit / count, path.delete_prefix(root), hit, count)
  end
  puts format('Loaded application Ruby line coverage: %.2f%% (%d/%d); loaded files %d/%d',
              total.zero? ? 0 : 100.0 * covered / total, covered, total, results.size, files.size)
end
