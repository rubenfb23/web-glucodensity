# Glucodensity website

Static site built with Jekyll 3.10 (the version GitHub Pages runs), with no plugins and no JavaScript build step.
It follows the MBZUAI brand guidelines (March 2026) and the style of digitalbiostatistics.github.io.

## Where things live

| What | File |
| --- | --- |
| All page text, per language | `_data/i18n/<lang>.yml` (en, ar, es, gl, pl, ru) |
| Publication list | `_data/publications.yml` |
| Languages and pages | `_data/languages.yml`, `_data/pages.yml` |
| Page templates | `_layouts/*.html` |
| Header, footer, language menu | `_includes/` |
| Styles and figures | `assets/css/site.css`, `assets/js/site.js` |
| Encrypted Code-page section | `_data/protected.json` (generated, see below) |

English is served from the root; other languages under `/<code>/`.
To edit text, change the YAML file for that language. `en.yml` is the reference.
After editing translations, check that every language still has the same keys:

```bash
ruby scripts/check-i18n.rb
```

Adding a language or a page: add it to `_data/languages.yml` or `_data/pages.yml`, then run `scripts/make-pages.sh` to create the stub `index.html` files.

## Password-protected section

The digitalfda block on the Code page is encrypted with AES-256-GCM (key derived with PBKDF2-SHA256).
Only the ciphertext is committed; the readable HTML lives in `private/`, which is git-ignored.
The browser decrypts it locally when the right password is entered.

```bash
GD_PASSWORD=... node scripts/protect.mjs decrypt   # _data/protected.json -> private/code.<lang>.html
# edit private/code.<lang>.html
GD_PASSWORD=... node scripts/protect.mjs encrypt   # private/ -> _data/protected.json
```

To make the section public later, move its HTML into `_layouts/code.html` and delete the vault block.

## Run locally

With Ruby installed: `bundle install && bundle exec jekyll serve`. Or with Docker:

```bash
docker run --rm -p 4000:4000 -v "$PWD:/srv/site" -v gd-gems:/usr/local/bundle -w /srv/site ruby:3.3 bash -lc "bundle install && bundle exec jekyll serve --host 0.0.0.0"
```

Then open http://localhost:4000/web-glucodensity/.

## Moving to glucodensity.github.io

In `_config.yml`, set `url: "https://digitalbiostatistics.github.io"` (or the final domain) and `baseurl: ""`, push to the new repository, and enable GitHub Pages from the `main` branch.
