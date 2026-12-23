# Test commands

From the repository root:

```sh
python3 tools/build.py
python3 tests/package.test.py
node tests/worker.test.mjs "$PWD/mueen" final
python3 tests/tajweed-contrast.py
```

Optional preview integration / reader and UI checks use separately installed Playwright and Chromium. Set PLAYWRIGHT_PATH if the package is outside standard Node module resolution and CHROMIUM_PATH if Chromium is not the default Playwright browser. Set WIDTH, HEIGHT, LANG, STYLE and THEME for reader-layout variants. Run, for example:

```sh
node tests/tajweed-feedback.cjs "$PWD/dist/Mueen-V2.html"
mkdir -p /tmp/mueen-theme-qa
node tests/tajweed-theme-render.cjs "$PWD/dist/Mueen-V2.html" /tmp/mueen-theme-qa
node tests/integration-preview.cjs "$PWD/dist/Mueen-V2.html"
node tests/card-prayer.cjs "$PWD/dist/Mueen-V2.html"
node tests/reset-preview.cjs "$PWD/dist/Mueen-V2.html"
node tests/reader-layout.cjs "$PWD/dist/Mueen-V2.html"
```

The source includes the licensed, fixed annotation table; do not regenerate or change Quran text merely to adjust color coverage. See SOURCE-STATUS.md and THIRD-PARTY.md. The real Chrome upgrade and notification tests remain release gates.
