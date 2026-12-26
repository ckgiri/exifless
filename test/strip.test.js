import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ExifReader from 'exifreader';
import { ExiflessError, inspect, inspectBytes, strip, stripBytes } from 'exifless';

const PHOTOS = ['photo.jpg', 'progressive.jpg', 'photo.png', 'photo.webp', 'photo.heic', 'photo.avif'];
const fixture = (name) => readFileSync(new URL(`fixtures/${name}`, import.meta.url));
/** An independent reader, so a mistake in exifless cannot hide itself. */
const tags = (bytes) => ExifReader.load(Buffer.from(bytes));
const has = (bytes, text) => Buffer.from(bytes).includes(text);

for (const name of PHOTOS) {
  test(`${name}: removes every planted secret`, () => {
    const input = fixture(name);
    assert.equal(tags(input).Make.description, 'SecretCamera');
    assert.ok(tags(input).GPSLatitude);
    const before = Buffer.from(input);
    const output = stripBytes(input);
    assert.ok(input.equals(before), 'the input must not change');
    for (const secret of ['Secret', 'SERIAL', 'GPSLatitude', 'adobe']) assert.ok(!has(output, secret), secret);
    const left = tags(output);
    for (const tag of ['Make', 'GPSLatitude', 'BodySerialNumber', 'creator']) assert.equal(left[tag], undefined, tag);
  });

  test(`${name}: reports metadata, and a stripped file is clean`, () => {
    const found = inspectBytes(fixture(name));
    assert.equal(found.hasGps, true);
    const kinds = found.metadata.map((item) => item.kind);
    assert.ok(kinds.includes('exif') && kinds.includes('xmp'));
    const output = stripBytes(fixture(name));
    assert.deepEqual(inspectBytes(output), { format: found.format, metadata: [], hasGps: false });
    assert.deepEqual(stripBytes(output), output);
  });

  test(`${name}: damaged files give an ExiflessError or clean output`, () => {
    const input = fixture(name);
    const attempt = (bytes) => {
      try {
        stripBytes(bytes);
      } catch (error) {
        assert.ok(error instanceof ExiflessError, error.stack);
      }
    };
    for (let length = 0; length < input.length; length++) attempt(input.subarray(0, length));
    for (let at = 0; at < input.length; at++) {
      for (const value of [0x00, 0x7f, 0xff]) {
        const bytes = Buffer.from(input);
        bytes[at] = value;
        attempt(bytes);
      }
    }
  });
}

test('names each kind in a JPEG', () => {
  const kinds = inspectBytes(fixture('photo.jpg')).metadata.map((item) => item.kind);
  assert.deepEqual([...kinds].sort(), ['c2pa', 'exif', 'iptc', 'other', 'text', 'trailing', 'xmp']);
});

test('keeps orientation and color profile unless told otherwise', () => {
  const profiles = { 'photo.jpg': 'ICC_PROFILE', 'photo.png': 'iCCP', 'photo.webp': 'ICCP' };
  for (const [name, profile] of Object.entries(profiles)) {
    const kept = stripBytes(fixture(name));
    assert.equal(tags(kept).Orientation.value, 6, name);
    assert.ok(has(kept, profile), name);
    const options = { keepOrientation: false, keepColorProfile: false };
    const output = stripBytes(fixture(name), options);
    assert.equal(tags(output).Orientation, undefined, name);
    assert.ok(!has(output, profile), name);
    assert.deepEqual(inspectBytes(output, options).metadata, []);
    // A stripped file still holds both, so the stricter options must report them.
    const strict = inspectBytes(stripBytes(fixture(name)), options).metadata.map((item) => item.kind);
    assert.deepEqual(strict.sort(), ['exif', 'icc'], name);
  }
});

test('keeps compressed picture data byte for byte', () => {
  const [input, output] = [fixture('photo.jpg'), Buffer.from(stripBytes(fixture('photo.jpg')))];
  const scan = input.subarray(input.indexOf(Buffer.from([0xff, 0xda])), input.indexOf('SecretTrailer'));
  assert.ok(output.subarray(-scan.length).equals(scan));
  for (const name of ['photo.heic', 'photo.avif']) assert.equal(stripBytes(fixture(name)).length, fixture(name).length);
});

test('a clean file comes back unchanged', () => {
  assert.ok(fixture('clean.jpg').equals(stripBytes(fixture('clean.jpg'))));
});

test('gives back the type it was given', async () => {
  const bytes = fixture('photo.jpg');
  const file = await strip(new File([bytes], 'photo.jpg', { type: 'image/jpeg', lastModified: 1234 }));
  assert.ok(file instanceof File);
  assert.deepEqual([file.name, file.type], ['photo.jpg', 'image/jpeg']);
  assert.notEqual(file.lastModified, 1234);
  const blob = await strip(new Blob([bytes], { type: 'image/jpeg' }));
  assert.ok(blob instanceof Blob && !(blob instanceof File));
  assert.ok((await strip(bytes)) instanceof Uint8Array);
  assert.ok((await strip(new Uint8Array(bytes).buffer)) instanceof Uint8Array);
  assert.equal((await inspect(blob)).metadata.length, 0);
});

test('rejects other input', async () => {
  for (const bytes of [Buffer.alloc(0), Buffer.from('GIF89a'), Buffer.from('....ftypisom....mp42')]) {
    assert.throws(() => stripBytes(bytes), { name: 'ExiflessError', code: 'UNSUPPORTED_FORMAT' });
  }
  assert.throws(() => stripBytes(fixture('photo.png').subarray(0, 60)), { code: 'DAMAGED' });
  await assert.rejects(strip('photo.jpg'), TypeError);
});
