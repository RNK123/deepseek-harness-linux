CachyOS / AppImage (`x86_64`) desktop build of DeepSeek Harness __VERSION__.

## Install

- **CachyOS (`PKGBUILD`):**
  ```sh
  git clone https://github.com/__REPO__
  cd deepseek-harness-linux/packaging/arch
  makepkg -si
  ```
- **AppImage:** download `deepseek-harness-__VERSION__-linux-x86_64-unsigned.AppImage`, `chmod +x`, and run.

The AppImage supports in-app auto-updates (`stable-linux.yml`).
Verify downloads with `sha256sum -c SHA256SUMS.txt --ignore-missing`.
