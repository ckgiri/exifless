#!/usr/bin/env node
import { chmod, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { inspectBytes, stripBytes, type Inspection } from './index.js';

const HELP = `Usage: exifless <files or folders...> [options]

Removes EXIF, GPS, XMP, IPTC, C2PA and text metadata from JPEG, PNG, WebP, HEIC and AVIF files.
The picture itself is not re-encoded. photo.jpg is written to photo-clean.jpg unless you choose otherwise.
Folders are searched with their subfolders, except node_modules and folders that start with a dot.

Options:
  -i, --in-place           replace the original files
  -o, --out <folder>       write results to this folder, with the same names
  -c, --check              change nothing; list metadata and exit with 1 if there is any
      --gps-only           with --check, report only files with a GPS position
      --no-orientation     also remove the orientation (sideways photos will show sideways)
      --no-color-profile   also remove the color profile (colors can change)
  -f, --force              overwrite files that exist
  -v, --version            print the version
  -h, --help               print this help
`;

interface Entry {
  path: string;
  /** Path inside the folder that was given, used with --out. */
  name: string;
}

async function findFiles(folder: string, root = folder): Promise<Entry[]> {
  const entries: Entry[] = [];
  const items = await readdir(folder, { withFileTypes: true });
  for (const item of items.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = join(folder, item.name);
    if (item.isDirectory()) {
      if (item.name !== 'node_modules' && !item.name.startsWith('.')) entries.push(...(await findFiles(path, root)));
    } else if (item.isFile() && /\.(jpe?g|jfif|png|webp|heic|heif|hif|avif)$/i.test(item.name)) {
      entries.push({ path, name: relative(root, path) });
    }
  }
  return entries;
}

function describe({ metadata, hasGps }: Inspection): string {
  const kinds = [...new Set(metadata.map((item) => item.kind))];
  const bytes = metadata.reduce((sum, item) => sum + item.bytes, 0);
  return `${hasGps ? 'GPS position, ' : ''}${kinds.join(', ')} (${bytes} bytes)`;
}

/** Writes a new file and then swaps it in, so a crash cannot leave half a photo. */
async function replaceFile(path: string, bytes: Uint8Array): Promise<void> {
  const temporary = `${path}.exifless-${process.pid}`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await chmod(temporary, (await stat(path)).mode);
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'in-place': { type: 'boolean', short: 'i', default: false },
      out: { type: 'string', short: 'o' },
      check: { type: 'boolean', short: 'c', default: false },
      'gps-only': { type: 'boolean', default: false },
      'no-orientation': { type: 'boolean', default: false },
      'no-color-profile': { type: 'boolean', default: false },
      force: { type: 'boolean', short: 'f', default: false },
      version: { type: 'boolean', short: 'v', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.version) {
    const manifest = await readFile(new URL('../package.json', import.meta.url), 'utf8');
    console.log((JSON.parse(manifest) as { version: string }).version);
    return 0;
  }
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  if (positionals.length === 0) {
    console.error(HELP);
    return 2;
  }
  if ([values['in-place'], values.out !== undefined, values.check].filter(Boolean).length > 1) {
    throw new Error('use only one of --in-place, --out and --check.');
  }
  // An unset shell variable gives an empty value, which would write to the current folder.
  if (values.out?.trim() === '') throw new Error('--out needs a folder.');
  if (values['gps-only'] && !values.check) throw new Error('--gps-only works only with --check.');

  const entries: Entry[] = [];
  for (const path of positionals) {
    const isFolder = (await stat(path).catch(() => undefined))?.isDirectory();
    entries.push(...(isFolder ? await findFiles(path) : [{ path, name: basename(path) }]));
  }
  const options = {
    keepOrientation: !values['no-orientation'],
    keepColorProfile: !values['no-color-profile'],
  };

  let found = 0;
  let failures = 0;
  for (const { path, name } of entries) {
    try {
      const input = await readFile(path);
      const inspection = inspectBytes(input, options);
      const clean = inspection.metadata.length === 0;
      if (values.check) {
        if (clean || (values['gps-only'] && !inspection.hasGps)) continue;
        found++;
        console.log(`${path}: ${describe(inspection)}`);
        continue;
      }
      if (clean && values.out === undefined) {
        console.log(`${path}: already clean`);
        continue;
      }
      const output = stripBytes(input, options);
      let target = path;
      if (values['in-place']) {
        await replaceFile(path, output);
      } else {
        const extension = extname(path);
        target =
          values.out === undefined
            ? `${path.slice(0, -extension.length || undefined)}-clean${extension}`
            : join(values.out, name);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, output, { flag: values.force ? 'w' : 'wx' });
      }
      console.log(`${path} -> ${target}: ${clean ? 'already clean' : `removed ${describe(inspection)}`}`);
    } catch (error) {
      failures++;
      const { code, message, path: target } = error as NodeJS.ErrnoException;
      console.error(`${path}: ${code === 'EEXIST' ? `${target} exists. Use --force to overwrite it.` : message}`);
    }
  }
  if (values.check)
    console.log(
      `${entries.length} files checked, ${found} with ${values['gps-only'] ? 'a GPS position' : 'metadata'}.`,
    );
  return failures > 0 || found > 0 ? 1 : 0;
}

main().then(
  (code) => (process.exitCode = code),
  (error: unknown) => {
    console.error(`exifless: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  },
);
