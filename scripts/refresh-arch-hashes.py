#!/usr/bin/env python3
"""Refresh the CachyOS / Arch PKGBUILD version and SHA-256 hashes from a published release."""

import hashlib
import re
import sys
from pathlib import Path


def replace_once(text: str, pattern: str, replacement: str, label: str) -> str:
    updated, count = re.subn(pattern, replacement, text, count=1, flags=re.M)
    if count != 1:
        raise SystemExit(f"refresh-arch-hashes: failed to update {label} in packaging/arch/PKGBUILD")
    return updated


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: refresh-arch-hashes.py <version> <x64-sha256>")
    version, x64 = sys.argv[1:3]
    if not re.fullmatch(r"[0-9a-f]{64}", x64):
        raise SystemExit(f"refresh-arch-hashes: invalid x64 sha256: {x64!r}")

    pkgver = re.sub(r"-(alpha|beta|rc)\.", r"\1", version).replace("-", "")
    icon_hash = hashlib.sha256(Path("apps/desktop/resources/icon.png").read_bytes()).hexdigest()

    path = Path("packaging/arch/PKGBUILD")
    text = path.read_text(encoding="utf-8")

    old_version_match = re.search(r"^_version=(.*)$", text, flags=re.M)
    old_pkgrel_match = re.search(r"^pkgrel=([0-9]+)$", text, flags=re.M)
    old_sums_match = re.search(
        r"^sha256sums=\(\n  '([0-9a-f]{64}|SKIP)'\n  '([0-9a-f]{64}|SKIP)'\n\)$",
        text,
        flags=re.M,
    )
    if not old_version_match or not old_pkgrel_match or not old_sums_match:
        raise SystemExit("refresh-arch-hashes: failed to read existing metadata in packaging/arch/PKGBUILD")

    old_version = old_version_match.group(1)
    old_pkgrel = int(old_pkgrel_match.group(1))
    old_icon_hash, old_x64_hash = old_sums_match.group(1), old_sums_match.group(2)

    if old_version != version:
        new_pkgrel = 1
    elif old_icon_hash != icon_hash or old_x64_hash != x64:
        new_pkgrel = old_pkgrel + 1
    else:
        new_pkgrel = old_pkgrel

    text = replace_once(text, r"^_version=.*$", f"_version={version}", "_version")
    text = replace_once(text, r"^_tag=.*$", "_tag=v${_version}", "_tag")
    text = replace_once(text, r"^pkgver=.*$", f"pkgver={pkgver}", "pkgver")
    text = replace_once(text, r"^pkgrel=.*$", f"pkgrel={new_pkgrel}", "pkgrel")
    text = replace_once(
        text,
        r"^sha256sums=\(\n  '(?:[0-9a-f]{64}|SKIP)'\n  '(?:[0-9a-f]{64}|SKIP)'\n\)$",
        f"sha256sums=(\n  '{icon_hash}'\n  '{x64}'\n)",
        "sha256sums",
    )
    path.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
