from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1] / 'public'
for size in (192, 512):
    scale = size / 192
    image = Image.new('RGB', (size, size), '#18333d')
    draw = ImageDraw.Draw(image)
    def points(values):
        return tuple(round(value * scale) for value in values)
    draw.ellipse(points((39, 39, 153, 153)), outline='#d8b47b', width=round(3 * scale))
    draw.ellipse(points((48, 48, 144, 144)), outline='#71919a', width=round(scale))
    outline = [(96,48),(108,84),(144,96),(108,108),(96,144),(84,108),(48,96),(84,84),(96,48)]
    draw.line([points(point) for point in outline], fill='#f6e3b8', width=round(3 * scale), joint='curve')
    draw.ellipse(points((90,90,102,102)), fill='#f6e3b8')
    image.save(root / f'icon-{size}.png', optimize=True)
