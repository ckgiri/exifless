export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'heic' | 'avif';

export type MetadataKind =
  /** Camera, date, serial numbers and often the GPS position. */
  | 'exif'
  /** Adobe's XML metadata: edits, authors, ratings. */
  | 'xmp'
  /** Captions, bylines and contact details from photo agencies and Photoshop. */
  | 'iptc'
  /** Content Credentials: who or what made the picture. */
  | 'c2pa'
  /** Color profile. Removed only with `keepColorProfile: false`. */
  | 'icc'
  /** Comments and text fields. */
  | 'text'
  /** Data after the end of the picture, such as a motion photo's video or a second picture. */
  | 'trailing'
  /** Anything else that is not needed to show the picture. */
  | 'other';

export interface StripOptions {
  /**
   * Keep the orientation tag, so photos taken sideways still show upright. Default: true.
   * It is written to a new EXIF block that holds nothing else.
   */
  keepOrientation?: boolean;
  /** Keep the color profile, so colors don't change. Default: true. */
  keepColorProfile?: boolean;
}

export interface FoundMetadata {
  kind: MetadataKind;
  /** Size in the file. */
  bytes: number;
}

export interface Inspection {
  format: ImageFormat;
  /** What `strip` would remove, in file order. Empty for a clean file. */
  metadata: FoundMetadata[];
  /** True when EXIF or XMP holds a GPS position. */
  hasGps: boolean;
}

export type ExiflessErrorCode =
  /** The input is not a JPEG, PNG, WebP, HEIC or AVIF file. */
  | 'UNSUPPORTED_FORMAT'
  /** The file's structure is broken, so metadata could be missed. */
  | 'DAMAGED';

export class ExiflessError extends Error {
  override readonly name = 'ExiflessError';
  readonly code: ExiflessErrorCode;

  constructor(code: ExiflessErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** What a format handler gives back. */
export interface Result extends Omit<Inspection, 'format'> {
  output: Uint8Array<ArrayBuffer>;
}

export type Settings = Required<StripOptions>;
