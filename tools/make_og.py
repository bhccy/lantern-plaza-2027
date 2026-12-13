"""OG 공유 미리보기 이미지(1200x630)를 코드로 생성한다. 외부 이미지 파일을 쓰지 않는다."""
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import random

W, H = 1200, 630
FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
HORIZON = 470

base = Image.new("RGB", (W, H), (7, 11, 30))
d = ImageDraw.Draw(base)

# 하늘 그라데이션
stops = [(0.0, (7, 11, 30)), (0.62, (22, 32, 74)), (1.0, (43, 42, 92))]
for y in range(H):
    t = y / H
    for i in range(len(stops) - 1):
        a, ca = stops[i]
        b, cb = stops[i + 1]
        if a <= t <= b:
            k = (t - a) / (b - a)
            d.line([(0, y), (W, y)], fill=tuple(int(ca[j] + (cb[j] - ca[j]) * k) for j in range(3)))
            break

random.seed(2027)
for _ in range(240):
    x, y = random.random() * W, random.random() * H * 0.66
    r = random.choice([0.6, 0.8, 1.0, 1.2, 1.6])
    g = int(150 + random.random() * 105)
    d.ellipse([x - r, y - r, x + r, y + r], fill=(g, g, g))

# 달 + 부드러운 글로우
glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([985 - 150, 165 - 150, 985 + 150, 165 + 150], fill=(255, 244, 214, 70))
glow = glow.filter(ImageFilter.GaussianBlur(60))
base = Image.alpha_composite(base.convert("RGBA"), glow).convert("RGB")
d = ImageDraw.Draw(base)
d.ellipse([985 - 58, 165 - 58, 985 + 58, 165 + 58], fill=(255, 246, 220))
d.ellipse([985 - 74, 165 - 40, 985 - 20, 165 + 14], fill=(238, 226, 194))
d.ellipse([985 + 16, 165 + 20, 985 + 42, 165 + 46], fill=(238, 226, 194))

# 먼 산 2겹
d.polygon([(0, 476), (120, 408), (250, 458), (370, 396), (480, 450), (610, 402),
           (750, 454), (870, 400), (1010, 452), (1130, 408), (1200, 444), (1200, 520), (0, 520)],
          fill=(24, 33, 62))
d.polygon([(0, 512), (140, 458), (300, 500), (440, 452), (570, 500), (710, 458),
           (850, 502), (990, 460), (1110, 504), (1200, 474), (1200, 540), (0, 540)],
          fill=(17, 24, 46))

# 강
for y in range(HORIZON, 590):
    t = (y - HORIZON) / (590 - HORIZON)
    c = (int(18 - 10 * t), int(48 - 26 * t), int(72 - 40 * t))
    d.line([(0, y), (W, y)], fill=c)
for i in range(30):
    y = HORIZON + 6 + i * 4
    a = max(4, 14 - i * 0.4)
    d.line([(0, y), (W, y)], fill=(int(50 + a), int(96 + a), int(126 + a)))

# 눈 광장
d.rectangle([0, 590, W, H], fill=(221, 227, 238))
d.rectangle([0, 590, W, 596], fill=(190, 200, 216))


def lantern_layer(cx, cy, scale, color):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    r = 44 * scale
    for k in range(5, 0, -1):
        rr = r * (1 + k * 0.55)
        ld.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=color + (10,))
    layer = layer.filter(ImageFilter.GaussianBlur(9 * scale))
    ld = ImageDraw.Draw(layer)
    w, h = r * 1.3, r * 1.62
    ld.rounded_rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], radius=min(w, h) * 0.34,
                         fill=color + (255,))
    ld.rounded_rectangle([cx - w / 2 + 1, cy - h / 2 + 1, cx + w / 2 - 1, cy - h / 2 + h * 0.3],
                         radius=w * 0.22, fill=(255, 255, 255, 46))
    ld.ellipse([cx - 3 * scale, cy + h * 0.16 - 3 * scale, cx + 3 * scale, cy + h * 0.16 + 3 * scale],
               fill=(255, 245, 214, 235))
    # 빛 꼬리
    ld.ellipse([cx - w * 0.16, cy + h / 2, cx + w * 0.16, cy + h / 2 + 26 * scale], fill=color + (34,))
    return layer


LANTERNS = [
    (820, 400, 0.44, (255, 138, 155)),
    (742, 148, 0.40, (183, 155, 255)),
    (556, 368, 0.62, (255, 183, 77)),
    (880, 262, 0.46, (127, 196, 255)),
    (1050, 352, 0.34, (127, 214, 176)),
    (700, 430, 0.24, (255, 183, 77)),
]
for item in LANTERNS:
    base = Image.alpha_composite(base.convert("RGBA"), lantern_layer(*item)).convert("RGB")

# 텍스트 패널
panel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
pd = ImageDraw.Draw(panel)
pd.rounded_rectangle([48, 52, 690, 322], radius=30, fill=(6, 10, 26, 176))
panel = panel.filter(ImageFilter.GaussianBlur(1))
base = Image.alpha_composite(base.convert("RGBA"), panel).convert("RGB")
d = ImageDraw.Draw(base)

f_big = ImageFont.truetype(FONT, 60)
f_mid = ImageFont.truetype(FONT, 25)
f_small = ImageFont.truetype(FONT, 19)

d.text((92, 82), "2027 NEW YEAR WISH", font=f_small, fill=(255, 216, 168))
d.text((90, 116), "신년 소원 등불 광장", font=f_big, fill=(241, 245, 255))
d.text((92, 200), "이름만 정하면 바로 입장,", font=f_mid, fill=(198, 209, 236))
d.text((92, 234), "밤하늘에 내 소원 등불을 띄워요.", font=f_mid, fill=(198, 209, 236))
d.text((92, 280), "LANTERN PLAZA · lp.wish", font=f_small, fill=(255, 183, 77))

base.save("public/og.png", "PNG", optimize=True)
print("saved", base.size)
