#!/usr/bin/env python3
"""Build BNXYUNG7 Voice Lab Windows installers (setup + portable) with NSIS."""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ASSETS = HERE / "assets"
DIST = ROOT / "dist"

SETUP_NSI = HERE / "bnxyung7-voice-setup.nsi"
PORTABLE_NSI = HERE / "bnxyung7-voice-portable.nsi"

FONT_BOLD_CANDIDATES = [
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/DejaVuSans-Bold.ttf",
]
FONT_REG_CANDIDATES = [
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/DejaVuSans.ttf",
]


def load_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont:
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def vertical_gradient(size: tuple[int, int], top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    width, height = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(height):
        t = y / max(1, height - 1)
        color = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        for x in range(width):
            px[x, y] = color
    return img


def draw_spaced(draw: ImageDraw.ImageDraw, xy: tuple[float, float], text: str, font: ImageFont.FreeTypeFont, fill: tuple[int, int, int], spacing: float) -> None:
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + spacing


def build_icon() -> Path:
    src = ROOT / "icons" / "icon128.png"
    icon = Image.open(src).convert("RGBA")
    out = ASSETS / "icon.ico"
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    icon.save(out, format="ICO", sizes=sizes)
    return out


def build_header() -> Path:
    scale = 3
    w, h = 150, 57
    img = vertical_gradient((w * scale, h * scale), (16, 16, 21), (6, 6, 8)).convert("RGBA")
    draw = ImageDraw.Draw(img)

    icon = Image.open(ROOT / "icons" / "icon128.png").convert("RGBA")
    isz = 38 * scale
    icon = icon.resize((isz, isz), Image.LANCZOS)
    ix, iy = 8 * scale, ((h - 38) // 2) * scale
    img.alpha_composite(icon, (ix, iy))

    bold = load_font(FONT_BOLD_CANDIDATES, 13 * scale)
    small = load_font(FONT_REG_CANDIDATES, 7 * scale)
    draw.text((52 * scale, 12 * scale), "BNXYUNG7", font=bold, fill=(255, 255, 255))
    draw_spaced(draw, (52 * scale, 32 * scale), "VOICE LAB", small, (165, 165, 175), 1.4 * scale)
    draw_spaced(draw, (52 * scale, 43 * scale), "BETA 1.3.0", small, (110, 110, 120), 0.9 * scale)

    out = ASSETS / "header.bmp"
    img.convert("RGB").resize((w, h), Image.LANCZOS).save(out, format="BMP")
    return out


def build_welcome() -> Path:
    scale = 3
    w, h = 164, 314
    img = vertical_gradient((w * scale, h * scale), (18, 18, 24), (5, 5, 7)).convert("RGBA")

    glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([(-60 * scale, -90 * scale), (220 * scale, 190 * scale)], fill=(255, 255, 255, 26))
    glow = glow.filter(ImageFilter.GaussianBlur(28 * scale))
    img.alpha_composite(glow)
    draw = ImageDraw.Draw(img)

    icon = Image.open(ROOT / "icons" / "icon128.png").convert("RGBA")
    isz = 88 * scale
    icon = icon.resize((isz, isz), Image.LANCZOS)
    ix = ((w - 88) // 2) * scale
    iy = 42 * scale
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([ix - 6 * scale, iy + 6 * scale, ix + isz + 6 * scale, iy + isz + 14 * scale], radius=22 * scale, fill=(0, 0, 0, 140))
    shadow = shadow.filter(ImageFilter.GaussianBlur(9 * scale))
    img.alpha_composite(shadow)
    img.alpha_composite(icon, (ix, iy))

    title = load_font(FONT_BOLD_CANDIDATES, 18 * scale)
    sub = load_font(FONT_BOLD_CANDIDATES, 8 * scale)
    pill = load_font(FONT_BOLD_CANDIDATES, 7 * scale)
    body = load_font(FONT_REG_CANDIDATES, 9 * scale)
    tiny = load_font(FONT_REG_CANDIDATES, 7 * scale)

    tw = draw.textlength("BNXYUNG7", font=title)
    draw.text(((w * scale - tw) / 2, 152 * scale), "BNXYUNG7", font=title, fill=(255, 255, 255))

    label = "VOICE LAB"
    sp = 2.2 * scale
    total = sum(draw.textlength(c, font=sub) + sp for c in label) - sp
    draw_spaced(draw, ((w * scale - total) / 2, 178 * scale), label, sub, (150, 150, 162), sp)

    pill_text = "BETA 1.3.0"
    pw = draw.textlength(pill_text, font=pill)
    pad_x, pill_h = 9 * scale, 17 * scale
    pill_w = pw + pad_x * 2
    px0 = (w * scale - pill_w) / 2
    py0 = 196 * scale
    draw.rounded_rectangle([px0, py0, px0 + pill_w, py0 + pill_h], radius=pill_h / 2, fill=(255, 255, 255))
    draw.text(((w * scale - pw) / 2, py0 + 4.5 * scale), pill_text, font=pill, fill=(8, 8, 10))

    draw.line([(34 * scale, 230 * scale), ((w - 34) * scale, 230 * scale)], fill=(255, 255, 255, 30), width=scale)

    lines = [
        ("Voz en Discord", True),
        ("Cajón de Música", True),
        ("Volumen hasta 2000%", False),
        ("100% local · sin servidores", False),
    ]
    y = 242 * scale
    for text, strong in lines:
        font = body if strong else tiny
        fill = (255, 255, 255) if strong else (150, 150, 162)
        lw = draw.textlength(text, font=font)
        draw.text(((w * scale - lw) / 2, y), text, font=font, fill=fill)
        y += 14 * scale

    by = h * scale - 18 * scale
    sign = "by BNXYUNG7"
    sw = draw.textlength(sign, font=tiny)
    draw.text(((w * scale - sw) / 2, by), sign, font=tiny, fill=(120, 120, 130))

    out = ASSETS / "welcome.bmp"
    img.convert("RGB").resize((w, h), Image.LANCZOS).save(out, format="BMP")
    return out


def build_assets() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    build_icon()
    build_header()
    build_welcome()


def version_defs(version: str, version_name: str) -> str:
    parts = []
    for chunk in version.split("."):
        try:
            parts.append(str(int(chunk)))
        except ValueError:
            parts.append("0")
    while len(parts) < 4:
        parts.append("0")
    version_4 = ".".join(parts[:4])
    return (
        f'!define APP_VERSION "{version}"\n'
        f'!define APP_VERSION_NAME "{version_name}"\n'
        f'!define APP_VERSION_4 "{version_4}"\n'
    )


def check_extension_files_listed() -> None:
    src_files = sorted(p.name for p in (ROOT / "src").iterdir() if p.is_file())
    for nsi in (SETUP_NSI, PORTABLE_NSI):
        text = nsi.read_text(encoding="utf-8")
        missing = [name for name in src_files if f"src\\{name}" not in text]
        if missing:
            raise SystemExit(f"{nsi.name} no incluye: {', '.join(missing)}")
    icon_files = sorted(p.name for p in (ROOT / "icons").iterdir() if p.is_file())
    for nsi in (SETUP_NSI, PORTABLE_NSI):
        text = nsi.read_text(encoding="utf-8")
        missing = [name for name in icon_files if f"icons\\{name}" not in text]
        if missing:
            raise SystemExit(f"{nsi.name} no incluye: {', '.join(missing)}")


def find_makensis() -> Path:
    env = os.environ.get("MAKENSIS")
    candidates = [
        env,
        r"C:\Program Files (x86)\NSIS\makensis.exe",
        r"C:\Program Files\NSIS\makensis.exe",
        shutil.which("makensis"),
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return Path(candidate)
    raise SystemExit("No se encontró makensis.exe (NSIS). Instala NSIS o define MAKENSIS.")


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    version_name = manifest["version_name"]

    if not (HERE / "guia-instalacion.html").exists():
        raise SystemExit("Falta installer/guia-instalacion.html")

    check_extension_files_listed()
    build_assets()
    (HERE / "version.nsh").write_text(version_defs(version, version_name), encoding="utf-8")

    DIST.mkdir(parents=True, exist_ok=True)
    makensis = find_makensis()
    print(f"NSIS: {makensis}")

    outputs: list[Path] = []
    for nsi in (SETUP_NSI, PORTABLE_NSI):
        print(f"Compilando {nsi.name}...")
        result = subprocess.run(
            [str(makensis), "/INPUTCHARSET", "UTF8", "/V3", str(nsi)],
            cwd=str(HERE),
            capture_output=True,
            text=True,
        )
        tail = "\n".join((result.stdout + result.stderr).strip().splitlines()[-12:])
        if result.returncode != 0:
            print(tail)
            raise SystemExit(f"makensis falló para {nsi.name} (código {result.returncode})")
        print(tail)

    outputs = sorted(
        p for p in DIST.glob("*.exe") if f"{version}-Beta" in p.name
    )
    if len(outputs) < 2:
        raise SystemExit("No se generaron ambos ejecutables en dist/")

    lines = []
    for out in outputs:
        digest = sha256(out)
        size_kb = out.stat().st_size / 1024
        print(f"OK {out.name} ({size_kb:.0f} KB) sha256={digest}")
        lines.append(f"{digest}  {out.name}")
    (DIST / "SHA256SUMS.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
