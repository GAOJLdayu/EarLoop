"""把 audio/masters_oss 的 12,000 条 mp3 母带转成 App 用的 Opus。

用法（旧 base 解释器，带 imageio_ffmpeg）：
  python scripts/build_mobile_audio.py --src ..\\audio\\masters_oss --out build\\mobile_audio

输出结构 <out>/<Lx>/<ID>/<variant>.ogg，已存在且比源文件新的自动跳过。
"""
import argparse
import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor

import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def transcode(job):
    src, dst, bitrate = job
    if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
        return dst, os.path.getsize(dst), "skip"
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    tmp = dst + ".part.ogg"
    cmd = [
        FFMPEG, "-y", "-loglevel", "error", "-i", src,
        "-ac", "1", "-ar", "24000",
        "-c:a", "libopus", "-b:a", f"{bitrate}k", "-vbr", "on",
        "-application", "audio", "-frame_duration", "40",
        tmp,
    ]
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        msg = r.stderr.decode("utf-8", "ignore")[:300]
        if os.path.exists(tmp):
            os.remove(tmp)
        return dst, 0, "FAIL " + msg
    os.replace(tmp, dst)
    return dst, os.path.getsize(dst), "ok"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=r"..\audio\masters_oss")
    ap.add_argument("--out", default=r"build\mobile_audio")
    ap.add_argument("--bitrate", type=int, default=24)
    ap.add_argument("--workers", type=int, default=max(2, (os.cpu_count() or 4) - 2))
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()

    src = os.path.abspath(args.src)
    out = os.path.abspath(args.out)
    jobs = []
    for root, _dirs, files in os.walk(src):
        for f in files:
            if not f.lower().endswith(".mp3"):
                continue
            p = os.path.join(root, f)
            rel = os.path.relpath(p, src)
            jobs.append((p, os.path.join(out, os.path.splitext(rel)[0] + ".ogg"), args.bitrate))
    jobs.sort()
    if args.limit:
        jobs = jobs[: args.limit]
    print(f"files={len(jobs)} workers={args.workers} bitrate={args.bitrate}k -> {out}", flush=True)

    done = fail = skip = 0
    total = 0
    fails = []
    with ProcessPoolExecutor(max_workers=args.workers) as ex:
        for i, (dst, size, status) in enumerate(ex.map(transcode, jobs, chunksize=16), 1):
            if status == "ok":
                done += 1
                total += size
            elif status == "skip":
                skip += 1
                total += size
            else:
                fail += 1
                fails.append(f"{dst} :: {status}")
            if i % 500 == 0 or i == len(jobs):
                print(f"  {i}/{len(jobs)}  ok={done} skip={skip} fail={fail}  {total/1048576:.1f} MB", flush=True)

    man = {
        "bitrate": f"{args.bitrate}k",
        "sample_rate": 24000,
        "channels": 1,
        "count": done + skip,
        "bytes": total,
        "fails": fails,
    }
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(man, fh, ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in man.items() if k != "fails"}, ensure_ascii=False))
    if fails:
        print("FAILED:", len(fails))
        for line in fails[:10]:
            print(" ", line)
        sys.exit(1)


if __name__ == "__main__":
    main()
