"""用项目根目录的 logo.png 生成 Android 各密度图标。

用法：python scripts/make_android_icons.py
输出：app/android/app/src/main/res/mipmap-*/ic_launcher.png、ic_launcher_round.png、ic_launcher_foreground.png
"""
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(os.path.dirname(ROOT), "logo.png")
RES = os.path.join(ROOT, "app", "android", "app", "src", "main", "res")

LEGACY = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
ADAPTIVE = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}


def round_icon(img, size):
    big = img.resize((size * 4, size * 4), Image.LANCZOS)
    mask = Image.new("L", big.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, big.size[0] - 1, big.size[1] - 1), fill=255)
    out = Image.new("RGBA", big.size, (0, 0, 0, 0))
    out.paste(big, (0, 0), mask)
    return out.resize((size, size), Image.LANCZOS)


def main():
    src = Image.open(SRC).convert("RGBA")
    for dpi, size in LEGACY.items():
        d = os.path.join(RES, f"mipmap-{dpi}")
        os.makedirs(d, exist_ok=True)
        src.resize((size, size), Image.LANCZOS).save(os.path.join(d, "ic_launcher.png"))
        round_icon(src, size).save(os.path.join(d, "ic_launcher_round.png"))
        # 自适应图标：108dp 画布，内容占 66%，四周留安全区
        canvas = ADAPTIVE[dpi]
        fg = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
        inner = int(canvas * 0.66)
        fg.paste(src.resize((inner, inner), Image.LANCZOS), ((canvas - inner) // 2, (canvas - inner) // 2), src.resize((inner, inner), Image.LANCZOS))
        fg.save(os.path.join(d, "ic_launcher_foreground.png"))
        print(f"{dpi}: legacy={size} adaptive={canvas}")


if __name__ == "__main__":
    main()
