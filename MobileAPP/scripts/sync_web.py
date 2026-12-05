"""把 web/ 同步成 App 的 www/，并做 App 专用改动。

只读仓库根目录下的 web/，不写回；所有 App 差异集中在这里，方便日后再同步。

用法：python scripts/sync_web.py [--skip-audio]
"""
import json
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # 仓库根目录
MOB = os.path.join(ROOT, "MobileAPP")
SRC = os.path.join(ROOT, "web")
DST = os.path.join(MOB, "app", "www")
AUDIO_SRC = os.path.join(MOB, "build", "mobile_audio")
APPWEB = os.path.join(MOB, "appweb")

RULES = [
    ("window.MASTER_BASE='../audio/masters_oss';", "window.MASTER_BASE='audio';"),
]


def patch_masters(path):
    with open(path, "r", encoding="utf-8") as fh:
        txt = fh.read()
    for a, b in RULES:
        if a not in txt:
            raise SystemExit(f"没找到要替换的片段：{a}")
        txt = txt.replace(a, b)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(txt)


def patch_index(path):
    with open(path, "r", encoding="utf-8") as fh:
        txt = fh.read()
    flag = '<script>window.EARLOOP_APP=true;</script>'
    if flag not in txt:
        txt = txt.replace("</head>", flag + "\n</head>")
    shell = '<script src="js/shell.js"></script>'
    if shell not in txt:
        txt = txt.replace('<script src="js/app.js"></script>',
                          '<script src="js/app.js"></script>\n' + shell)
    css = '<link rel="stylesheet" href="css/mobile.css">'
    if css not in txt:
        txt = txt.replace('<link rel="stylesheet" href="css/style.css">',
                          '<link rel="stylesheet" href="css/style.css">\n' + css)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(txt)


def main():
    if os.path.isdir(DST):
        shutil.rmtree(DST)
    os.makedirs(DST)
    shutil.copytree(SRC, DST, dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns("*.map", "node_modules", ".git"))

    patch_masters(os.path.join(DST, "data", "masters.js"))
    patch_index(os.path.join(DST, "index.html"))
    shutil.copy2(os.path.join(APPWEB, "shell.js"), os.path.join(DST, "js", "shell.js"))
    shutil.copy2(os.path.join(APPWEB, "mobile.css"), os.path.join(DST, "css", "mobile.css"))

    if True:
        if not os.path.isdir(AUDIO_SRC):
            raise SystemExit("缺少 build/mobile_audio，先跑 build_mobile_audio.py")
        dst_audio = os.path.join(DST, "audio")
        cmd = [os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "robocopy.exe"),
               AUDIO_SRC, dst_audio, "/MIR", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/R:1", "/W:1"]
        r = subprocess.run(cmd, capture_output=True)
        if r.returncode > 7:
            raise SystemExit("robocopy 失败：" + r.stdout.decode("utf-8", "ignore")[-800:])

    total = 0
    files = 0
    for root, _d, fs in os.walk(DST):
        for f in fs:
            total += os.path.getsize(os.path.join(root, f))
            files += 1
    print(json.dumps({"www_files": files, "www_mb": round(total / 1048576, 1)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
