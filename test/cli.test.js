import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const fixtures = fileURLToPath(new URL('fixtures', import.meta.url));
let folder;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'exifless-'));
  cpSync(fixtures, join(folder, 'photos/trip'), { recursive: true });
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: folder, encoding: 'utf8' });
const read = (path) => readFileSync(join(folder, path));

test('writes a -clean copy and keeps the original', () => {
  const before = read('photos/trip/photo.jpg');
  assert.equal(run('photos/trip/photo.jpg').status, 0);
  assert.ok(read('photos/trip/photo.jpg').equals(before));
  assert.ok(!read('photos/trip/photo-clean.jpg').includes('Secret'));
  const again = run('photos/trip/photo.jpg');
  assert.equal(again.status, 1);
  assert.match(again.stderr, /--force/);
  assert.equal(run('photos/trip/photo.jpg', '--force').status, 0);
  assert.match(run('photos/trip/clean.jpg').stdout, /already clean/);
  assert.ok(!existsSync(join(folder, 'photos/trip/clean-clean.jpg')));
});

test('--check finds metadata, and --in-place removes it', () => {
  const dirty = run('photos', '--check');
  assert.equal(dirty.status, 1);
  assert.match(dirty.stdout, /photo\.heic: GPS position, exif/);
  assert.match(dirty.stdout, /7 files checked, 6 with metadata/);
  assert.equal(run('photos', '--in-place').status, 0);
  assert.equal(run('photos', '--check').status, 0);
  assert.equal(run('photos', '--check', '--gps-only').status, 0);
  assert.equal(readdirSync(join(folder, 'photos/trip')).length, 7);
});

test('--out keeps the folder layout, and skips node_modules', () => {
  mkdirSync(join(folder, 'photos/node_modules'));
  cpSync(join(fixtures, 'photo.png'), join(folder, 'photos/node_modules/x.png'));
  assert.equal(run('photos', '-o', 'web').status, 0);
  assert.equal(readdirSync(join(folder, 'web/trip')).length, 7);
  assert.deepEqual(readdirSync(join(folder, 'web')), ['trip']);
});

test('goes on after a bad file and exits with 1', () => {
  writeFileSync(join(folder, 'bad.jpg'), 'nope');
  const result = run('bad.jpg', 'missing.jpg', 'photos/trip/photo.webp');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bad\.jpg: The input is not[^]*missing\.jpg/);
  assert.ok(existsSync(join(folder, 'photos/trip/photo-clean.webp')));
  assert.equal(run('bad.jpg', '--check').status, 1);
});

test('an empty --out does not touch the original', () => {
  const before = read('photos/trip/photo.jpg');
  cpSync(join(folder, 'photos/trip/photo.jpg'), join(folder, 'photo.jpg'));
  for (const value of ['', ' ']) {
    const result = run('photo.jpg', `--out=${value}`, '--force');
    assert.equal(result.status, 2);
    assert.match(result.stderr, /--out needs a folder/);
  }
  assert.ok(read('photo.jpg').equals(before));
});

test('help, version and bad options', () => {
  assert.match(run('--help').stdout, /Usage/);
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(run('--version').stdout.trim(), manifest.version);
  for (const args of [[], ['--nope'], ['a.jpg', '-i', '-c'], ['a.jpg', '--gps-only']]) {
    assert.equal(run(...args).status, 2, args.join(' '));
  }
});
