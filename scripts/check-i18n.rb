# Checks that every translation in _data/i18n has the same keys (and list lengths) as en.yml.
#   ruby scripts/check-i18n.rb
require "yaml"

def key_paths(node, prefix = "")
  case node
  when Hash then node.flat_map { |key, value| key_paths(value, prefix.empty? ? key.to_s : "#{prefix}.#{key}") }
  when Array then ["#{prefix}[#{node.size}]"] + node.each_with_index.flat_map { |value, index| key_paths(value, "#{prefix}[#{index}]") }
  else [prefix]
  end
end

directory = File.expand_path("../_data/i18n", __dir__)
reference_keys = key_paths(YAML.load_file(File.join(directory, "en.yml")))
problems = 0
Dir[File.join(directory, "*.yml")].sort.each do |file|
  next if file.end_with?("en.yml")
  translation_keys = key_paths(YAML.load_file(file))
  missing = reference_keys - translation_keys
  extra = translation_keys - reference_keys
  problems += missing.size + extra.size
  puts "#{File.basename(file)}: #{missing.empty? && extra.empty? ? 'OK' : ''}"
  missing.each { |key| puts "  missing #{key}" }
  extra.each { |key| puts "  extra   #{key}" }
end
exit(problems.zero? ? 0 : 1)
