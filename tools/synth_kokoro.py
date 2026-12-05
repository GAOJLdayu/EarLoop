# -*- coding: utf-8 -*-
"""
synth_kokoro.py —— 用 Kokoro-82M（Apache-2.0）批量合成单句母带，供本仓库的 HTML 训练器使用。

仓库里只带了 4 句试听音频（audio/masters_oss 下），其余句子默认走浏览器系统语音。
想听到全量真人感更好的开源音色，就在本机跑一遍这个脚本（GPU 约 30 分钟）。

    python tools/synth_kokoro.py --all
    python tools/synth_kokoro.py --levels L1 --limit 20     # 只做 L1 前 20 句
    python tools/synth_kokoro.py --ids L1-001,L2-014        # 只做指定句子
    python tools/synth_kokoro.py --manifest-only            # 只重建清单

产出：
    audio/masters_oss/<Lx>/<ID>/<variant>.mp3
    web/data/masters.js        （前端读这份清单，含 window.MASTER_BASE）

依赖见 tools/requirements.txt。音频只用于自用或遵循 Kokoro 权重协议分发。
"""
import argparse
import json
import os
import string
import subprocess
import sys
import time
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CORPUS = ROOT / "web" / "data" / "corpus.json"
OUT_DIR = ROOT / "audio" / "masters_oss"
WEB_MANIFEST = ROOT / "web" / "data" / "masters.js"
TMP = ROOT / "tools" / "_tmp"
SR = 24000

# variant id 与 web/js/audio.js 里的 VARIANTS 一一对应，改名会前端静默回退到系统语音
VARIANTS = {
    "v1_f_clear":  ("af_heart",  0.82, 0.0,  "女声·慢速清晰"),
    "v2_m_clear":  ("am_michael", 0.88, 0.0,  "男声·慢速清晰"),
    "v3_f_nat":    ("af_bella",  1.00, 0.0,  "女声·自然语速"),
    "v4_m_nat":    ("am_fenrir", 1.02, 0.0,  "男声·自然语速"),
    "v5_f_expr":   ("af_nicole", 1.06, 0.0,  "女声·轻快"),
    "v6_m_fast":   ("am_puck",   1.20, 0.0,  "男声·快语速"),
    "v7_f_low":    ("af_sarah",  0.95, -2.5, "女声·低沉变调"),
    "v8_m_bright": ("am_echo",   1.05, 2.0,  "男声·明亮变调"),
}

PREFIXES = ["over", "under", "counter", "inter", "intra", "trans", "cross", "multi",
            "super", "hyper", "micro", "macro", "semi", "anti", "auto", "post", "pre",
            "non", "mis", "out", "up", "down", "re", "co", "de", "un", "self", "well"]
REPAIRS = {}


def ffmpeg_exe():
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def apply_pitch(src_wav, dst_mp3, semitone):
    """变调不变时长，并归一到 -16 LUFS（Kokoro 原生电平偏低约 8 dB）"""
    chain = []
    if abs(semitone) >= 0.01:
        r = 2 ** (semitone / 12.0)
        chain.append(f"asetrate={SR}*{r:.6f},aresample={SR},atempo={1/r:.6f}")
    chain.append("loudnorm=I=-16:TP=-2.0:LRA=11")
    subprocess.run([ffmpeg_exe(), "-hide_banner", "-loglevel", "error", "-y", "-i", str(src_wav),
                    "-af", ",".join(chain), "-ar", str(SR), "-ac", "1",
                    "-c:a", "libmp3lame", "-b:a", "64k", str(dst_mp3)], check=True)


def load_pipeline():
    # espeak-ng 负责词表外单词（Venmo、专名）的发音兜底。不显式给 dll 路径，
    # phonemizer 找不到库，兜底静默失效，随后整句合成会抛 TypeError。
    try:
        import espeakng_loader
        from phonemizer.backend.espeak.wrapper import EspeakWrapper
        EspeakWrapper.set_library(espeakng_loader.get_library_path())
        os.environ["PHONEMIZER_ESPEAK_DATA_PATH"] = espeakng_loader.get_data_path()
    except Exception as e:
        print(f"  [warn] espeak 兜底未启用（{type(e).__name__}），OOV 单词改走连字符修复")

    import torch
    from kokoro import KPipeline
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"设备：{device}" + (f" / {torch.cuda.get_device_name(0)}" if device == "cuda" else ""))
    try:
        pipe = KPipeline(lang_code="a", device=device)
    except TypeError:
        pipe = KPipeline(lang_code="a")
    if not getattr(pipe.g2p, "fallback", None):
        try:
            from misaki import espeak as mespeak
            pipe.g2p.fallback = mespeak.EspeakFallback(british=False)
        except Exception:
            pass
    print("OOV 兜底：" + ("espeak-ng 已就绪" if pipe.g2p.fallback else "未启用"))
    return pipe


def g2p_ok(pipe, text):
    try:
        pipe.g2p(text)
        return True
    except Exception:
        return False


def hyphenate(pipe, word):
    core = word.strip(string.punctuation)
    cands = []
    for pre in sorted(PREFIXES, key=len, reverse=True):
        if core.lower().startswith(pre) and len(core) - len(pre) >= 4:
            cands.append(core[:len(pre)] + "-" + core[len(pre):])
    for suf in ("ing", "ings", "ed", "tion", "sion", "ness", "ment", "able", "ible", "ly", "er", "ism"):
        if core.lower().endswith(suf) and len(core) - len(suf) >= 4:
            cands.append(core[:-len(suf)] + "-" + core[-len(suf):])
    mid = len(core) // 2
    cands += [core[:k] + "-" + core[k:] for k in range(mid, 1, -1)]
    for cand in cands:
        if g2p_ok(pipe, cand):
            REPAIRS[word] = cand
            return word.replace(core, cand)
    return word


def repair_text(pipe, text):
    if g2p_ok(pipe, text):
        return text
    words = text.split()
    for i, w in enumerate(words):
        if w and not g2p_ok(pipe, w):
            words[i] = hyphenate(pipe, w)
    return " ".join(words)


def synth(pipe, text, voice, speed):
    import numpy as np
    chunks = []
    for _, _, audio in pipe(text, voice=voice, speed=speed):
        chunks.append(audio.detach().cpu().numpy() if hasattr(audio, "detach") else np.asarray(audio))
    return np.concatenate(chunks).astype("float32")


def write_manifests(rows):
    import mutagen.mp3 as mp3mod
    manifest = {}
    for p in sorted(OUT_DIR.rglob("*.mp3")):
        try:
            dur = mp3mod.MP3(str(p)).info.length
        except Exception:
            dur = 0
        manifest.setdefault(p.parent.name, {})[p.stem] = round(dur, 2)
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=0), encoding="utf-8")
    WEB_MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    WEB_MANIFEST.write_text(
        "window.MASTERS=" + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n"
        "window.MASTER_BASE='../audio/masters_oss';\n", encoding="utf-8")
    miss = [r["id"] for r in rows if len(manifest.get(r["id"], {})) < len(VARIANTS)]
    print(f"清单：{len(manifest)} 句 / {sum(len(v) for v in manifest.values())} 条"
          + (f"，缺变体 {len(miss)} 句：{miss[:8]}" if miss else "，无缺句"))
    return manifest


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--levels", default="")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--ids", default="")
    ap.add_argument("--variants", default="")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--manifest-only", action="store_true", help="只按磁盘成品重建清单")
    args = ap.parse_args()

    rows = json.loads(CORPUS.read_text(encoding="utf-8"))["sentences"]
    if args.ids:
        want = {s.strip() for s in args.ids.split(",") if s.strip()}
        rows = [r for r in rows if r["id"] in want]
    elif args.levels:
        picked = []
        for lv in [s.strip().upper() for s in args.levels.split(",") if s.strip()]:
            sub = [r for r in rows if r["level"] == lv]
            picked += sub[:args.limit] if args.limit else sub
        rows = picked

    if args.manifest_only:
        write_manifests(rows)
        return

    vids = [v for v in VARIANTS if not args.variants or v in args.variants.split(",")]
    TMP.mkdir(parents=True, exist_ok=True)
    print(f"待合成：{len(rows)} 句 × {len(vids)} 变体 = {len(rows) * len(vids)} 条")
    pipe = load_pipeline()

    done = fail = 0
    t0 = time.time()
    for i, row in enumerate(rows, 1):
        for vid in vids:
            voice, speed, pitch, _ = VARIANTS[vid]
            out = OUT_DIR / row["level"] / row["id"] / f"{vid}.mp3"
            if out.exists() and not args.force:
                done += 1
                continue
            out.parent.mkdir(parents=True, exist_ok=True)
            wav_path = TMP / f"{row['id']}_{vid}.wav"
            try:
                import numpy as np
                try:
                    audio = synth(pipe, row["en"], voice, speed)
                except TypeError:
                    audio = synth(pipe, repair_text(pipe, row["en"]), voice, speed)
                with wave.open(str(wav_path), "wb") as w:
                    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
                    w.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
                apply_pitch(wav_path, out, pitch)
                wav_path.unlink(missing_ok=True)
                done += 1
            except Exception as e:
                fail += 1
                print(f"  FAIL {row['id']}/{vid}: {str(e)[:120]}")
                wav_path.unlink(missing_ok=True)
        if i % 10 == 0 or i == len(rows):
            el = time.time() - t0
            print(f"  {i}/{len(rows)} 句  ok={done} fail={fail}  {el:.0f}s", flush=True)

    write_manifests(rows)
    if REPAIRS:
        (ROOT / "tools" / "_tts_repairs.json").write_text(
            json.dumps(REPAIRS, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"词表外单词按连字符修复 {len(REPAIRS)} 个：{REPAIRS}")
    print(f"完成：{done} 条，失败 {fail}，用时 {(time.time() - t0) / 60:.1f} 分钟")


if __name__ == "__main__":
    main()
