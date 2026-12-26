"""Makes the photos in test/fixtures. Needs: pip install pillow pillow-heif

All pictures and metadata are invented here. The GPS position is the Eiffel Tower.
"""
from pathlib import Path

import pillow_heif
from PIL import Image, ImageCms, PngImagePlugin

pillow_heif.register_heif_opener()
OUT = Path(__file__).resolve().parent.parent / "test" / "fixtures"
OUT.mkdir(parents=True, exist_ok=True)

image = Image.new("RGB", (96, 64), (245, 245, 245))
image.paste((220, 30, 30), (0, 0, 48, 32))
image.paste((40, 60, 210), (0, 32, 48, 64))

exif = Image.Exif()
exif[0x010F] = "SecretCamera"
exif[0x0112] = 6
exif.get_ifd(0x8769)[0xA431] = "SERIAL-12345"
exif.get_ifd(0x8825).update({1: "N", 2: (48.0, 51.0, 30.0), 3: "E", 4: (2.0, 17.0, 40.0)})
XMP = (
    b'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
    b'<rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="48,51.5N" '
    b'xmlns:dc="http://purl.org/dc/elements/1.1/" dc:creator="SecretAuthor"/></rdf:RDF></x:xmpmeta>'
)
icc = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()


def segment(marker, body):
    return bytes([0xFF, marker]) + (len(body) + 2).to_bytes(2, "big") + body


# IPTC inside Photoshop's resource block, a C2PA box, a second picture's index and data after the end.
iptc = b"\x1c\x02\x50\x00\x0cSecretByline"
photoshop = b"Photoshop 3.0\0" + b"8BIM\x04\x04\0\0" + len(iptc).to_bytes(4, "big") + iptc + b"\0" * (len(iptc) % 2)
extra = segment(0xED, photoshop) + segment(0xEB, b"JP\0\1\0\0\0\1SecretC2PA") + segment(0xE2, b"MPF\0SecretMPF")

for name, options in {"photo": {}, "progressive": {"progressive": True}}.items():
    path = OUT / f"{name}.jpg"
    image.save(path, quality=90, exif=exif, xmp=XMP, icc_profile=icc, comment=b"SecretComment", **options)
    data = path.read_bytes()
    at = 4 + int.from_bytes(data[4:6], "big")  # after the JFIF segment
    path.write_bytes(data[:at] + extra + data[at:] + b"SecretTrailer")

text = PngImagePlugin.PngInfo()
text.add_text("Author", "SecretAuthor")
text.add_text("Comment", "SecretComment", zip=True)
text.add_itxt("XML:com.adobe.xmp", XMP.decode())
image.save(OUT / "photo.png", pnginfo=text, exif=exif, icc_profile=icc)
with open(OUT / "photo.png", "ab") as file:
    file.write(b"SecretTrailer")

image.save(OUT / "photo.webp", quality=90, exif=exif, xmp=XMP, icc_profile=icc)
image.save(OUT / "photo.avif", quality=80, exif=exif, xmp=XMP, icc_profile=icc)

image.save(OUT / "photo.heic", quality=90, exif=exif, xmp=XMP)
with open(OUT / "photo.heic", "ab") as file:
    body = b"SecretMotionVideo"
    file.write((len(body) + 8).to_bytes(4, "big") + b"mpvd" + body)
    body = bytes.fromhex("d8fec3d61b0e483c92975828877ec481") + b"SecretC2PA"
    file.write((len(body) + 8).to_bytes(4, "big") + b"uuid" + body)

image.save(OUT / "clean.jpg", quality=90)
for path in sorted(OUT.iterdir()):
    print(path.name, path.stat().st_size)
