# Labelled sheets from shoot.mjs pictures: python art/fighters/mockups/sheet.py <pictures folder> <checks folder> [2]   (2 = the second round, D1 to D3)
import os, sys
from PIL import Image, ImageDraw, ImageFont
SRC, CHK, OUT = sys.argv[1], sys.argv[2], os.path.dirname(os.path.abspath(__file__))
F = lambda n: ImageFont.truetype('arialbd.ttf', n)
NAMES = {'v6': 'NOW (v6)', 'A': 'A  One-piece sleeves', 'B': 'B  Your drawing', 'C': 'C  Cape', 'D': 'D  Side-on'}
ROUND2 = {'v6': 'NOW (v6)', 'D': 'D  Last round', 'D1': 'D1  Long coat', 'D2': 'D2  Open sleeves', 'D3': 'D3  Big squares'}

def sheet(name, cells, cols, w, heads=None, q=86):
    """cells: (file, label) pairs, left to right."""
    ims = [(Image.open(f).convert('RGB'), l) for f, l in cells]
    h = max(round(i.height * w / i.width) for i, _ in ims); top = 64 if heads else 0
    s = Image.new('RGB', (cols * w, top + -(-len(ims) // cols) * h), 'white'); d = ImageDraw.Draw(s)
    for c, t in enumerate(heads or []): d.text((c * w + w / 2, 32), t, 'black', F(38), 'mm')
    for k, (i, l) in enumerate(ims):
        x, y = k % cols * w, top + k // cols * h
        s.paste(i.resize((w, round(i.height * w / i.width)), Image.LANCZOS), (x, y)); d.rectangle((x, y, x + w - 1, y + h - 1), outline='white', width=3)
        if l:
            b = d.textbbox((x + 18, y + 14), l, F(34)); d.rectangle((b[0] - 10, b[1] - 8, b[2] + 10, b[3] + 8), fill='white', outline='black', width=3); d.text((x + 18, y + 14), l, 'black', F(34))
    s.save(os.path.join(OUT, name), quality=q)

if sys.argv[3:] == ['2']:
    sheet('round2.jpg', [(f'{SRC}/{o}-{p}-fight.png', n if p == 'guard' else '') for o, n in ROUND2.items() for p in ('guard', 'windup', 'strike', 'strikelow', 'block')], 5, 560, ['Guard', 'High wind-up', 'High strike', 'Low strike', 'Block'])
    for o in ('D1', 'D2', 'D3'): sheet(f'close-{o}.jpg', [(f'{SRC}/{o}-{p}-hands.png', ROUND2[o] if p == 'guard' else '') for p in ('guard', 'windup')], 1, 1280)
    sheet('checks-round2.jpg', [(f'{CHK}/{o}-{p}.png', ROUND2[o] if p == 'side' else '') for o in ('D1', 'D2', 'D3') for p in ('side', 'ko', 'extras')], 3, 640, ['K.O. camera angle', 'Cut in half', 'Other outfits, hats, belts'])
    sys.exit()
sheet('compare.jpg', [(f'{SRC}/{o}-{p}-fight.png', NAMES[o] if p == 'guard' else '') for o in NAMES for p in ('guard', 'windup', 'strike', 'block')], 4, 640, ['Guard', 'High wind-up', 'Strike', 'Block'])
for o in 'ABCD': sheet(f'close-{o}.jpg', [(f'{SRC}/{o}-{p}-hands.png', NAMES[o] if p == 'guard' else '') for p in ('guard', 'strike')], 1, 1280)
sheet('lines.jpg', [(f'{SRC}/B-guard-hands.png', 'B  thin line'), (f'{SRC}/B2-guard-hands.png', "B  your drawing's bold line")], 1, 1280)
sheet('checks.jpg', [(f'{CHK}/{o}-{p}.png', NAMES[o] if p == 'side' else '') for o in 'ABCD' for p in ('side', 'ko', 'extras')], 3, 640, ['K.O. camera angle', 'Cut in half', 'Other outfits, hats, belts'])
