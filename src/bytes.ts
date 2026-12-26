import { ExiflessError } from './types.js';

export function damaged(what: string): ExiflessError {
  return new ExiflessError('DAMAGED', `The file is damaged: ${what}.`);
}

/** Reads bytes as one character each. */
export function text(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < Math.min(end, bytes.length); i++) out += String.fromCharCode(bytes[i]!);
  return out;
}

export const latin1 = (value: string) => Uint8Array.from(value, (char) => char.charCodeAt(0));

export function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Reads numbers, and throws a clear error in place of a RangeError when the file ends early. */
export class Reader {
  readonly #view: DataView;

  constructor(readonly bytes: Uint8Array) {
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  /** An unsigned number of 0, 1, 2, 4 or 8 bytes. */
  uint(at: number, size: number, littleEndian = false): number {
    if (at < 0 || at + size > this.bytes.length) throw damaged('it ends too early');
    switch (size) {
      case 0:
        return 0;
      case 1:
        return this.#view.getUint8(at);
      case 2:
        return this.#view.getUint16(at, littleEndian);
      case 4:
        return this.#view.getUint32(at, littleEndian);
      case 8:
        return Number(this.#view.getBigUint64(at, littleEndian));
      default:
        throw damaged(`it uses a ${size}-byte number`);
    }
  }
}
