#!/usr/bin/env bash
# Creates the small front-matter files that tell Jekyll which layout and language each URL uses.
# Run it after adding a language to _data/languages.yml or a page to _data/pages.yml.
set -euo pipefail
cd "$(dirname "$0")/.."
languages=$(grep -E '^- code:' _data/languages.yml | awk '{print $3}')
page_ids=$(grep -E '^- id:' _data/pages.yml | awk '{print $3}')
for language in $languages; do
  for page_id in $page_ids; do
    page_path=$(awk -v id="$page_id" '$0 ~ "^- id: "id"$" {found=1; next} found && /path:/ {gsub(/"/, "", $2); print $2; exit}' _data/pages.yml)
    if [ "$language" = "en" ]; then directory="$page_path"; else directory="$language/$page_path"; fi
    mkdir -p "./$directory"
    printf -- '---\nlayout: %s\nlang: %s\npage_id: %s\n---\n' "$page_id" "$language" "$page_id" > "./${directory}index.html"
  done
done
echo "Pages generated for: $languages"
