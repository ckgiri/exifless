# Changelog

## Unreleased

- An empty `--out` is now an error. Before, it wrote to the current folder, and with `--force` it could replace the original photos there.

## 1.0.0

First release.

- `strip` and `inspect` for JPEG, PNG, WebP, HEIC and AVIF, in browsers and Node.js.
- `stripBytes` and `inspectBytes` without promises.
- `exifless` command with `--in-place`, `--out` and `--check`.
