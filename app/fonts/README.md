# Geist

The site uses Latin subsets of Geist Sans and Geist Mono for the interface, punctuation and arrows. CSS loads the full Sans face on demand for extended names. Other scripts in code blocks use the system monospace fallback. Both fonts use the [SIL Open Font License](OFL.txt).

To refresh the subsets after upgrading Geist, run this from the repo root with FontTools and Brotli installed.

```sh
pyftsubset node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2 \
  --output-file=app/fonts/GeistLatin.woff2 --flavor=woff2 --layout-features='*' \
  --unicodes='U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212,U+FEFF,U+FFFD'
pyftsubset node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2 \
  --output-file=app/fonts/GeistMonoLatin.woff2 --flavor=woff2 --layout-features='*' \
  --unicodes='U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212,U+FEFF,U+FFFD'
```
