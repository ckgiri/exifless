import { text } from './bytes.js';
import { stripHeif } from './heif.js';
import { stripJpeg } from './jpeg.js';
import { stripPng } from './png.js';
import {
  ExiflessError,
  type ImageFormat,
  type Inspection,
  type Result,
  type Settings,
  type StripOptions,
} from './types.js';
import { stripWebp } from './webp.js';

export { ExiflessError } from './types.js';
export type { ExiflessErrorCode, FoundMetadata, ImageFormat, Inspection, MetadataKind, StripOptions } from './types.js';

/** Bytes of an image: an `ArrayBuffer`, or a view such as a `Uint8Array` or Node.js `Buffer`. */
export type ImageBytes = ArrayBuffer | ArrayBufferView;

function toBytes(input: ImageBytes): Uint8Array {
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (Object.prototype.toString.call(input) === '[object ArrayBuffer]') return new Uint8Array(input);
  throw new TypeError('exifless: expected a Blob, File, ArrayBuffer or typed array.');
}

const isBlob = (input: unknown): input is Blob => typeof Blob !== 'undefined' && input instanceof Blob;

/** Tells the format by content. File names and MIME types can be wrong. */
function detect(bytes: Uint8Array): ImageFormat {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (text(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WEBP') return 'webp';
  if (text(bytes, 4, 8) === 'ftyp') {
    // Skips the 4 version bytes between the main brand and the compatible ones.
    const size = Math.min(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0), 256);
    const brands = [text(bytes, 8, 12)];
    for (let at = 16; at + 4 <= size; at += 4) brands.push(text(bytes, at, at + 4));
    if (brands.some((brand) => /^avi[fs]$/.test(brand))) return 'avif';
    if (brands.some((brand) => /^(he[iv][cxms]|mif1|msf1)$/.test(brand))) return 'heic';
  }
  throw new ExiflessError('UNSUPPORTED_FORMAT', 'The input is not a JPEG, PNG, WebP, HEIC or AVIF file.');
}

function run(bytes: Uint8Array, options: StripOptions): Result & { format: ImageFormat } {
  const { keepOrientation = true, keepColorProfile = true } = options;
  const settings: Settings = { keepOrientation, keepColorProfile };
  const format = detect(bytes);
  const handlers = { jpeg: stripJpeg, png: stripPng, webp: stripWebp, heic: stripHeif, avif: stripHeif };
  return { format, ...handlers[format](bytes, settings) };
}

/** Removes metadata from image bytes and returns new bytes. The input is not changed. */
export function stripBytes(input: ImageBytes, options: StripOptions = {}): Uint8Array<ArrayBuffer> {
  return run(toBytes(input), options).output;
}

/** Lists the metadata in image bytes. With options, it lists what `stripBytes` would remove with them. */
export function inspectBytes(input: ImageBytes, options: StripOptions = {}): Inspection {
  const { format, metadata, hasGps } = run(toBytes(input), options);
  return { format, metadata, hasGps };
}

/**
 * Removes metadata without re-encoding the picture.
 * A `File` gives a `File` with the same name, a `Blob` gives a `Blob`, and bytes give a `Uint8Array`.
 */
export async function strip(input: File, options?: StripOptions): Promise<File>;
export async function strip(input: Blob, options?: StripOptions): Promise<Blob>;
export async function strip(input: ImageBytes, options?: StripOptions): Promise<Uint8Array<ArrayBuffer>>;
export async function strip(
  input: Blob | ImageBytes,
  options: StripOptions = {},
): Promise<Blob | Uint8Array<ArrayBuffer>> {
  if (!isBlob(input)) return stripBytes(input, options);
  const output = stripBytes(await input.arrayBuffer(), options);
  // lastModified is left out: for a photo it can be the time it was taken.
  if (typeof File !== 'undefined' && input instanceof File) return new File([output], input.name, { type: input.type });
  return new Blob([output], { type: input.type });
}

/** Lists the metadata in a file without changing it. */
export async function inspect(input: Blob | ImageBytes, options: StripOptions = {}): Promise<Inspection> {
  return inspectBytes(isBlob(input) ? await input.arrayBuffer() : input, options);
}
