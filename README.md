# exifless

Remove EXIF, GPS, XMP, IPTC and C2PA metadata from photos without re-encoding them.

[![npm version](https://img.shields.io/npm/v/exifless?color=cb3837&logo=npm)](https://www.npmjs.com/package/exifless)
[![CI](https://github.com/ckgiri/exifless/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/exifless/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

Phone photos often store where and when they were taken, and with which device. exifless removes that from JPEG, PNG, WebP, HEIC and AVIF files. The pixels stay exactly the same, photos stay upright, and colors stay correct. It has zero dependencies and runs in browsers and Node.js 20 or newer.

```sh
npm install exifless
```

## Clean photos before upload

```js
import { strip } from 'exifless';

input.addEventListener('change', async () => {
  const file = await strip(input.files[0]); // a File with the same name and type
  form.set('photo', file);
});
```

## Clean photos on a server

```js
import { readFile, writeFile } from 'node:fs/promises';
import { strip } from 'exifless';

await writeFile('clean.jpg', await strip(await readFile('photo.jpg')));
```

## Command line

```sh
npx exifless photo.jpg               # writes photo-clean.jpg
npx exifless ./photos --in-place     # replaces the files, with subfolders
npx exifless ./photos --out ./web    # writes to another folder
```

### Stop private photos from reaching your website

`--check` changes nothing. It exits with code 1 if it finds metadata, so a CI job or a pre-commit hook fails:

```sh
npx exifless ./public --check              # any metadata
npx exifless ./public --check --gps-only   # only GPS positions
```

```text
public/team.jpg: GPS position, exif, xmp (9214 bytes)
12 files checked, 1 with metadata.
```

## API

### `strip(input, options?)`

Returns a promise of the cleaned photo. A `File` gives a `File`, a `Blob` gives a `Blob`, and an `ArrayBuffer`, typed array or `Buffer` gives a `Uint8Array`. The input is not changed.

| Option             | Default | Meaning                                                          |
| ------------------ | ------- | ---------------------------------------------------------------- |
| `keepOrientation`  | `true`  | Keeps the orientation tag, so photos taken sideways show upright |
| `keepColorProfile` | `true`  | Keeps the ICC color profile. Without it, colors can change       |

Both options apply to JPEG, PNG and WebP. HEIC and AVIF store orientation and color with the picture, so both always stay.

### `inspect(input, options?)`

Returns a promise of what `strip` would remove:

```js
{
  format: 'jpeg',
  hasGps: true,
  metadata: [{ kind: 'exif', bytes: 8412 }, { kind: 'xmp', bytes: 802 }],
}
```

`kind` is `exif`, `xmp`, `iptc`, `c2pa`, `icc`, `text`, `trailing` or `other`.

### `stripBytes(bytes, options?)` and `inspectBytes(bytes, options?)`

The same functions without promises, for bytes only.

### Errors

Errors are `ExiflessError` objects with a `code`. `UNSUPPORTED_FORMAT` means another kind of file. `DAMAGED` means the file's structure is broken, so exifless cannot be sure it found everything.

## What is removed

| Format     | Removed                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------- |
| JPEG       | EXIF, XMP, IPTC, C2PA, comments, other application segments, and data after the end of the picture |
| PNG        | EXIF, XMP, C2PA, text, the modification time, unknown optional chunks, and data after the end      |
| WebP       | EXIF, XMP, C2PA, unknown chunks, and data after the end                                            |
| HEIC, AVIF | EXIF, XMP and other embedded documents, C2PA, descriptions, and unknown top-level boxes            |

- **HEIC and AVIF files keep their size.** Metadata is overwritten with empty data, because moving bytes would break the file.
- **HDR JPEGs become standard photos.** Phones store the HDR layer as a second picture after the first one, and exifless removes it. Motion photos lose their video in the same way.
- **Extra pictures inside HEIC files stay**, such as depth maps and thumbnails.
- **Visible content stays.** exifless does not change faces, street signs or file names.
- GIF, TIFF, RAW and video files are not supported.

## License

[MIT](LICENSE)
