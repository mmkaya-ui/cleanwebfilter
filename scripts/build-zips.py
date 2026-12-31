#!/usr/bin/env python3
"""Reproducible zero-dependency ZIP builder for all CleanWeb release editions."""

import json
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FF_DIR = os.path.join(ROOT, "cleanweb-firefox")
CR_DIR = os.path.join(ROOT, "profanity-filter-extension")
OUT_DIR = os.path.join(ROOT, "releases")


def build_zip(src_dir, out_path, manifest_override=None):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    if os.path.exists(out_path):
        os.remove(out_path)
    count = 0
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for dirpath, dirnames, filenames in os.walk(src_dir):
            dirnames[:] = sorted(
                d for d in dirnames if d not in ("tests", ".git", "__pycache__", "node_modules")
            )
            for fn in sorted(filenames):
                if fn.endswith((".zip", ".xpi", ".crx", ".bak")):
                    continue
                full = os.path.join(dirpath, fn)
                rel = os.path.relpath(full, src_dir).replace(os.sep, "/")
                if rel == "manifest.json" and manifest_override is not None:
                    with open(full, "r", encoding="utf-8") as f:
                        data = json.load(f)
                    manifest_override(data)
                    zf.writestr(rel, json.dumps(data, ensure_ascii=False, indent=2) + "\n")
                else:
                    zf.write(full, rel)
                count += 1
        for lic_name in ("LICENSE", "COMMERCIAL-LICENSE.md"):
            lic_path = os.path.join(ROOT, lic_name)
            if os.path.exists(lic_path):
                zf.write(lic_path, lic_name)
                count += 1
    with zipfile.ZipFile(out_path, "r") as zf:
        names = zf.namelist()
        assert all("\\" not in n for n in names), "Backslash found in zip entry"
        assert not any(n.startswith("tests/") for n in names), "tests/ must not be packaged"
        mf = json.loads(zf.read("manifest.json").decode("utf-8"))
    gid = mf.get("browser_specific_settings", {}).get("gecko", {}).get("id", "chromium-mv3")
    print(f"{os.path.basename(out_path)}: {os.path.getsize(out_path):,} B | files={count} | name={mf['name']} | ver={mf['version']} | id={gid}")


def amo_public_override(manifest):
    manifest["name"] = "CleanWeb"
    if "browser_action" in manifest:
        manifest["browser_action"]["default_title"] = "CleanWeb"
    manifest["browser_specific_settings"]["gecko"]["id"] = "cleanweb@mmkaya.github.io"


if __name__ == "__main__":
    build_zip(FF_DIR, os.path.join(OUT_DIR, "cleanweb-amo-public.zip"), amo_public_override)
    build_zip(FF_DIR, os.path.join(OUT_DIR, "cleanweb-firefox-v3.zip"))
    build_zip(CR_DIR, os.path.join(OUT_DIR, "profanity-filter-extension.zip"))
