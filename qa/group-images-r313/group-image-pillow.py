import io, struct, sys, warnings
from PIL import Image, ImageOps

MAX = 2 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 8_000_000
warnings.simplefilter('error', Image.DecompressionBombWarning)
TYPES = {'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WEBP'}
try:
    expected = TYPES[sys.argv[1]]
    raw = sys.stdin.buffer.read(MAX + 1)
    if not raw or len(raw) > MAX:
        raise ValueError()
    with Image.open(io.BytesIO(raw), formats=[expected]) as probe:
        w, h = probe.size
        if not (0 < w <= 4096 and 0 < h <= 4096 and w*h <= 8_000_000) or getattr(probe, 'n_frames', 1) != 1:
            raise ValueError()
        probe.verify()
    with Image.open(io.BytesIO(raw), formats=[expected]) as image:
        oriented = ImageOps.exif_transpose(image)
        mode = 'RGBA' if ('A' in oriented.getbands() or 'transparency' in oriented.info) else 'RGB'
        clean = Image.new(mode, oriented.size)
        clean.paste(oriented.convert(mode))
        buffer = io.BytesIO()
        clean.save(buffer, 'WEBP', quality=82, method=2)
        out = buffer.getvalue()
        if len(out) > MAX:
            raise ValueError()
        sys.stdout.buffer.write(struct.pack('>II', *clean.size) + out)
except Exception:
    sys.exit(1)

