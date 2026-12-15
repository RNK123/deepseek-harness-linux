#!/usr/bin/env python3
"""Refresh the Arch PKGBUILD version and SHA-256 hashes from a published release."""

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
    if len(sys.argv) != 4:
        raise SystemExit("usage: refresh-arch-hashes.py <version> <x64-sha256> <arm64-sha256>")
    version, x64, arm64 = sys.argv[1:4]
    for label, digest in (("x64", x64), ("arm64", arm64)):
        if not re.fullmatch(r"[0-9a-f]{64}", digest):
            raise SystemExit(f"refresh-arch-hashes: invalid {label} sha256: {digest!r}")

    pkgver = re.sub(r"-(alpha|beta|rc)\.", r"\1", version).replace("-", "")
    icon_hash = hashlib.sha256(Path("apps/desktop/resources/icon.png").read_bytes()).hexdigest()

    path = Path("packaging/arch/PKGBUILD")
    text = path.read_text(encoding="utf-8")
    text = replace_once(text, r"^_version=.*$", f"_version={version}", "_version")
    text = replace_once(text, r"^_tag=.*$", "_tag=v${_version}", "_tag")
    text = replace_once(text, r"^pkgver=.*$", f"pkgver={pkgver}", "pkgver")
    text = replace_once(
        text,
        r"^(sha256sums=\(')(?:[0-9a-f]{64}|SKIP)('\))$",
        rf"\g<1>{icon_hash}\g<2>",
        "sha256sums",
    )
    text = replace_once(
        text,
        r"^(sha256sums_x86_64=\(')(?:[0-9a-f]{64}|SKIP)('\))$",
        rf"\g<1>{x64}\g<2>",
        "sha256sums_x86_64",
    )
    text = replace_once(
        text,
        r"^(sha256sums_aarch64=\(')(?:[0-9a-f]{64}|SKIP)('\))$",
        rf"\g<1>{arm64}\g<2>",
        "sha256sums_aarch64",
    )
    path.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
