CachyOS / AppImage (`x86_64`) desktop build of DeepSeek Harness __VERSION__.

## Install

- **CachyOS (one-liner, prebuilt package):**
  ```sh
  curl -fsSL https://raw.githubusercontent.com/__REPO__/master/packaging/arch/install.sh | bash
  ```
- **CachyOS (pacman repo for `pacman -Syu` auto-updates):**
  ```sh
  curl -fsSL https://raw.githubusercontent.com/__REPO__/master/packaging/arch/install.sh | bash -s -- --repo
  ```
- **CachyOS (direct `pacman -U`):**
  ```sh
  sudo pacman -U https://github.com/__REPO__/releases/download/v__VERSION__/deepseek-harness-bin-__PKGVER__-1-x86_64.pkg.tar.zst
  ```
- **AppImage:** download `deepseek-harness-__VERSION__-linux-x86_64-unsigned.AppImage`, `chmod +x`, and run.

The AppImage supports in-app auto-updates (`stable-linux.yml`).
Verify downloads with `sha256sum -c SHA256SUMS.txt --ignore-missing`.
