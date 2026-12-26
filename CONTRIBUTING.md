# Contributing to exifless

Run `npm install`, then `npm run check` for lint, formatting, types, tests and package checks.

- Each format has one file in `src/`: `jpeg.ts`, `png.ts`, `webp.ts`, and `heif.ts` for HEIC and AVIF.
- Unknown data is removed by default. A new entry in a list of needed parts must be something that changes how the picture looks.
- `scripts/fixtures.py` makes the test photos. Never add a real photo with metadata.

To release, update the version in `package.json` and `CHANGELOG.md`, commit, and push a tag such as `v1.0.1`. The release workflow publishes to npm.
