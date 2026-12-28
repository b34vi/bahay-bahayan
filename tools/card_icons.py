# Pixel icons for Build > Structure / Earthworks cards. 24x24 art px each, game palettes (walls.js BAM/STONE, P2 earth/water),
# no outlines, flat 2-3 shade forms, a soft contact shadow. Output: sheet (12 cells in a row, transparent) + a preview plate.
import sys
from PIL import Image, ImageDraw
BAM = ['#7a5c2c', '#a07f3e', '#c3a05b', '#dcc078', '#efdc9e']
WOOD = ['#4a3b2e', '#6e5a46', '#8a7560', '#a28c74']
EARTH = ['#5a4330', '#6e5a42', '#8f7650', '#b09866', '#ccb57b']
WATER = ['#4f7d74', '#6f9580', '#97bcb4', '#dde8d4']
STONE = ['#5c5d57', '#85857a', '#aaa796', '#d3cdb8']
GREEN = ['#3f6b3a', '#5f8a4a', '#7c9e4f', '#a9bb5e']
RICE = ['#6c904c', '#8baa53', '#bcc46a']
SH = (31, 52, 70, 90)
S = 24
def new(): return Image.new('RGBA', (S, S), (0, 0, 0, 0))
def R(d, x, y, w, h, c): d.rectangle((x, y, x + w - 1, y + h - 1), fill=c)
def shadow(d, x, y, w): R(d, x + 1, y, w, 2, SH)
def sawali(d, x, y, w, h):
    for yy in range(h):
        for xx in range(w):
            v = ((xx // 3) % 2 == 0) ^ (((xx + yy) // 2) % 2 == 0)
            d.point((x + xx, y + yy), fill=BAM[3] if v else BAM[2])
    R(d, x, y + h - 1, w, 1, BAM[0])
def wallpiece(d, x, y, w):                   # cap 3 px + face 9 px
    shadow(d, x, y + 12, w)
    R(d, x, y, w, 3, BAM[1]); R(d, x, y, w, 1, BAM[3]); R(d, x, y + 2, w, 1, BAM[0])
    sawali(d, x, y + 3, w, 9)
    for px in range(x, x + w, 6): R(d, px, y + 3, 1, 9, BAM[1])
def icon_room():
    im = new(); d = ImageDraw.Draw(im)
    R(d, 4, 6, 16, 14, SH)                                           # shadow
    R(d, 3, 4, 16, 14, BAM[0])                                       # walls seen from above (dark tops)
    for yy in range(6, 16):
        for xx in range(5, 17): d.point((xx, yy), fill=BAM[3] if (yy % 3) else BAM[2])   # bamboo slat floor
    R(d, 3, 4, 16, 2, BAM[1]); R(d, 3, 4, 2, 14, BAM[1])
    R(d, 9, 16, 4, 2, BAM[3])                                         # door gap
    sawali(d, 3, 18, 16, 3); R(d, 9, 18, 4, 3, BAM[0])                # one front face with the door gap
    return im
def icon_wall():
    im = new(); d = ImageDraw.Draw(im); wallpiece(d, 2, 6, 20); return im
def icon_floor():
    im = new(); d = ImageDraw.Draw(im)
    R(d, 4, 7, 17, 13, SH)
    for yy in range(5, 17):
        for xx in range(3, 20):
            c = BAM[3] if yy % 3 else BAM[1]
            if xx in (11,) : c = BAM[1]
            d.point((xx, yy), fill=c)
    R(d, 3, 17, 17, 2, BAM[0])
    return im
def icon_door():
    im = new(); d = ImageDraw.Draw(im); wallpiece(d, 2, 6, 20)
    R(d, 9, 7, 6, 11, WOOD[1]); R(d, 10, 8, 4, 10, WOOD[2]); R(d, 13, 12, 1, 2, '#e0c060'); R(d, 9, 7, 6, 1, WOOD[0])
    return im
def icon_window():
    im = new(); d = ImageDraw.Draw(im); wallpiece(d, 2, 6, 20)
    R(d, 9, 9, 7, 6, '#2b2420'); R(d, 10, 10, 5, 4, '#3a3530'); R(d, 11, 10, 1, 4, BAM[2])
    R(d, 8, 7, 9, 2, '#a3462e'); R(d, 8, 7, 9, 1, '#c25a3c')           # tukod shutter (nipa red-brown)
    return im
def water(d, x, y, w, h):
    R(d, x, y, w, h, WATER[1]); R(d, x, y, w, 1, WATER[0])
    for xx in range(x + 2, x + w - 2, 5): R(d, xx, y + h // 2, 2, 1, WATER[3])
def icon_bridge():
    im = new(); d = ImageDraw.Draw(im)
    R(d, 0, 4, 24, 4, GREEN[2]); water(d, 0, 8, 24, 10); R(d, 0, 18, 24, 4, GREEN[2])
    R(d, 3, 9, 18, 2, SH)
    for xx in range(3, 21): R(d, xx, 7, 1, 9, BAM[3] if xx % 2 else BAM[2])          # deck planks
    R(d, 3, 6, 18, 1, BAM[0]); R(d, 3, 15, 18, 1, BAM[0])
    for xx in (3, 9, 15, 20): R(d, xx, 4, 1, 4, BAM[1])                              # rail posts
    R(d, 3, 4, 18, 1, BAM[2])
    return im
def icon_stones():
    im = new(); d = ImageDraw.Draw(im)
    water(d, 0, 5, 24, 14)
    for (x, y) in ((3, 12), (10, 9), (17, 12)):
        R(d, x, y + 2, 6, 2, SH); R(d, x, y, 6, 4, STONE[2]); R(d, x, y, 6, 1, STONE[3]); R(d, x, y + 3, 6, 1, STONE[1])
    return im
def icon_dig():
    im = new(); d = ImageDraw.Draw(im)
    R(d, 3, 7, 18, 13, EARTH[3]); R(d, 5, 9, 14, 9, EARTH[1]); R(d, 5, 9, 14, 3, EARTH[0])
    R(d, 3, 7, 18, 1, EARTH[4])
    R(d, 15, 2, 1, 9, WOOD[2]); R(d, 13, 10, 5, 3, STONE[2]); R(d, 13, 12, 5, 1, STONE[1])   # pala stuck in the dirt
    return im
def icon_canal():
    im = new(); d = ImageDraw.Draw(im)
    R(d, 0, 6, 24, 4, EARTH[3]); R(d, 0, 14, 24, 4, EARTH[3])
    water(d, 0, 9, 24, 6); R(d, 0, 9, 24, 1, EARTH[1]); R(d, 0, 6, 24, 1, EARTH[4])
    return im
def icon_fillt():
    im = new(); d = ImageDraw.Draw(im)
    R(d, 3, 17, 18, 2, SH)
    pts = [(3, 18), (6, 11), (10, 7), (14, 7), (18, 11), (21, 18)]
    d.polygon(pts, fill=EARTH[2]); d.polygon([(6, 11), (10, 7), (14, 7), (12, 10), (8, 12)], fill=EARTH[4])
    d.polygon([(14, 7), (18, 11), (21, 18), (16, 18)], fill=EARTH[1])
    for (x, y) in ((9, 14), (13, 12), (16, 15)): d.point((x, y), fill=EARTH[0])
    R(d, 20, 6, 1, 9, WOOD[2]); R(d, 18, 14, 5, 3, STONE[2]); R(d, 18, 16, 5, 1, STONE[1])   # pala
    return im
def icon_till():
    im = new(); d = ImageDraw.Draw(im)
    R(d, 2, 4, 20, 16, EARTH[2]); R(d, 4, 6, 16, 12, WATER[1])            # pilapil + flooded plot
    for x in range(5, 19, 3):
        for y in range(7, 17, 3): R(d, x, y, 1, 2, RICE[1]); d.point((x + 1, y), fill=RICE[2])
    R(d, 2, 20, 20, 1, EARTH[0])
    return im
def icon_bed():
    im = new(); d = ImageDraw.Draw(im)
    R(d, 4, 16, 17, 2, SH)
    R(d, 3, 8, 18, 9, EARTH[1]); R(d, 3, 8, 18, 2, EARTH[3]); R(d, 3, 16, 18, 1, EARTH[0])
    for x in (5, 10, 15):
        R(d, x, 6, 3, 3, GREEN[2]); R(d, x + 1, 5, 1, 2, GREEN[3]); R(d, x, 8, 3, 1, GREEN[1])   # pechay
        R(d, x + 2, 11, 3, 3, GREEN[2]); R(d, x + 3, 10, 1, 2, GREEN[3])
    return im
ICONS = [('room', icon_room), ('wall', icon_wall), ('floor', icon_floor), ('door', icon_door), ('window', icon_window), ('bridge', icon_bridge),
         ('stones', icon_stones), ('dig', icon_dig), ('canal', icon_canal), ('fillt', icon_fillt), ('till', icon_till), ('bed', icon_bed)]
out = sys.argv[1] if len(sys.argv) > 1 else 'icons.png'
sheet = Image.new('RGBA', (S * len(ICONS), S), (0, 0, 0, 0))
for k, (n, f) in enumerate(ICONS): sheet.paste(f(), (k * S, 0))
sheet.save(out)
# preview plate: cards at 3x on the HUD paper, with a 1-art-px grid behind each icon
labels = ['Room', 'Wall', 'Floor', 'Door', 'Window', 'Tulay', 'Tapakan', 'Hukay', 'Kanal', 'Tambak', 'Palayan', 'Kama']
K = 4; cw = S * K + 24
pl = Image.new('RGB', (cw * 6 + 70, (S * K + 50) * 2 + 30), '#e9dcb8'); d = ImageDraw.Draw(pl)
for k, (n, f) in enumerate(ICONS):
    x = 10 + (k % 6) * (cw + 10); y = 10 + (k // 6) * (S * K + 60)
    d.rectangle((x, y, x + cw, y + S * K + 40), fill='#f3ead0', outline='#a0703a', width=3)
    for g in range(0, S + 1, 4): d.line((x + 12 + g * K, y + 8, x + 12 + g * K, y + 8 + S * K), fill='#e2d6b4'); d.line((x + 12, y + 8 + g * K, x + 12 + S * K, y + 8 + g * K), fill='#e2d6b4')
    ic = f().resize((S * K, S * K), Image.NEAREST); pl.paste(ic, (x + 12, y + 8), ic)
    d.text((x + cw // 2 - len(labels[k]) * 3, y + S * K + 18), labels[k], fill='#3a2a18')
pl.save(out.replace('.png', '-plate.png'))
