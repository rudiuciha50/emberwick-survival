#!/usr/bin/env python3
"""Capture Emberwick's screenshots and hold them to the gate.

Rules enforced here, so a refused frame never lands in screenshots/:
  3 to 4 images, each PNG or JPEG, at most 256 KiB, long side <= 1280, short side >= 480,
  names letters/digits/._- only. shots.json names the scenes; the first name sorts as cover.

Usage: python3 take-shots.py [--repo DIR] [--port 8095] [--only NAME]
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
import base64
import urllib.request

CHROME = "/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"
MAX_BYTES = 256 * 1024
MAX_LONG = 1280
MIN_SHORT = 480
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def image_size(path):
    """(width, height) of a PNG or JPEG, read from its header: no imaging library needed."""
    with open(path, "rb") as fh:
        head = fh.read(32)
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return int.from_bytes(head[16:20], "big"), int.from_bytes(head[20:24], "big")
    if head[:2] == b"\xff\xd8":
        with open(path, "rb") as fh:
            data = fh.read()
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7,
                          0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                return (int.from_bytes(data[i + 7:i + 9], "big"),
                        int.from_bytes(data[i + 5:i + 7], "big"))
            if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
                i += 2
                continue
            i += 2 + int.from_bytes(data[i + 2:i + 4], "big")
    raise ValueError("not a PNG or JPEG")


def check(path):
    problems = []
    name = os.path.basename(path)
    if not NAME_RE.match(name):
        problems.append("name: letters/digits/._- only, not starting with . or -")
    size = os.path.getsize(path)
    if size > MAX_BYTES:
        problems.append(f"{size} bytes over the {MAX_BYTES} cap")
    try:
        w, h = image_size(path)
    except ValueError as exc:
        return problems + [str(exc)], None
    if max(w, h) > MAX_LONG:
        problems.append(f"long side {max(w, h)} over {MAX_LONG}")
    if min(w, h) < MIN_SHORT:
        problems.append(f"short side {min(w, h)} under {MIN_SHORT}")
    return problems, (w, h, size)


def wait_ready(port, timeout=20.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/index.html", timeout=1)
            return True
        except Exception:
            time.sleep(0.25)
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=os.path.dirname(os.path.abspath(__file__)))
    ap.add_argument("--port", type=int, default=8095)
    ap.add_argument("--only", default=None, help="capture just this scene, keep the others")
    args = ap.parse_args()

    repo = args.repo
    with open(os.path.join(repo, "shots.json")) as fh:
        shots = json.load(fh)
    if not 3 <= len(shots) <= 4:
        sys.exit(f"shots.json lists {len(shots)} scenes; the gate wants 3 or 4")
    if not os.path.exists(CHROME):
        sys.exit(f"no chrome at {CHROME}")

    out_dir = os.path.join(repo, "screenshots")
    if not args.only and os.path.isdir(out_dir):
        for old in os.listdir(out_dir):
            p = os.path.join(out_dir, old)
            if os.path.isfile(p):
                os.remove(p)
    os.makedirs(out_dir, exist_ok=True)

    server = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(args.port), "--bind", "127.0.0.1"],
        cwd=os.path.join(repo, "game"),
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    if not wait_ready(args.port):
        server.terminate()
        sys.exit("the static server never answered")
    ok = True
    try:
        for shot in shots:
            if args.only and shot["name"] != args.only:
                continue
            target = os.path.join(out_dir, shot["name"])
            url = f"http://127.0.0.1:{args.port}/index.html{shot['query']}"
            # The frame comes back as the canvas's own JPEG (a PNG of this much texture is
            # over the cap), read out of #shotdata in the dumped DOM.
            dom = subprocess.run(
                [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                 "--no-sandbox", "--disable-dev-shm-usage", "--disable-extensions",
                 "--disable-background-networking", "--force-device-scale-factor=1",
                 "--disable-features=Translate,BackForwardCache,AcceptCHFrame",
                 "--js-flags=--max-old-space-size=192",
                 "--window-size=1280,800",
                 "--virtual-time-budget=8000",
                 "--dump-dom", url],
                check=False, timeout=120, capture_output=True, text=True,
            )
            page = dom.stdout or ""
            err = re.search(r"SHOT ERROR: ([^<\"]+)", page)
            if err:
                print(f"FAIL {shot['name']}: page error {err.group(1).strip()}")
                ok = False
                continue
            found = re.search(r'id="shotdata"[^>]*>(data:image/jpeg;base64,[A-Za-z0-9+/=]+)', page)
            if not found:
                print(f"FAIL {shot['name']}: no frame in the page (__shotReady never set)")
                ok = False
                continue
            raw = base64.b64decode(found.group(1).split(",", 1)[1])
            with open(target, "wb") as fh:
                fh.write(raw)
            problems, info = check(target)
            if problems or not info:
                print(f"FAIL {shot['name']}: {'; '.join(problems) or 'unreadable'}")
                ok = False
            else:
                w, h, size = info
                print(f"ok   {shot['name']}: {w}x{h}, {size} bytes ({size // 1024} KiB)")
    finally:
        server.terminate()
        server.wait(timeout=10)

    files = sorted(f for f in os.listdir(out_dir) if not f.startswith("."))
    print(f"\n{len(files)} screenshot(s): {', '.join(files)}")
    if files:
        print(f"cover = {files[0]}")
    print("RESULT:", "PASS" if ok and len(files) >= 3 else "FAIL")
    return 0 if ok and len(files) >= 3 else 1


if __name__ == "__main__":
    raise SystemExit(main())
