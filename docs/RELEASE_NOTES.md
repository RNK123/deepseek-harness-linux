Linux desktop build of DeepSeek Harness __VERSION__ (x64 and arm64).

## Install

- **One-line installer (AppImage + `dsh-update`):**
  ```sh
  curl -fsSL https://github.com/__REPO__/releases/latest/download/install-linux.sh | bash
  ```
- **AppImage:** download for your architecture (`x86_64` or `arm64`), `chmod +x`, and run.
- **Debian / Ubuntu:** `sudo apt install ./deepseek-harness-__VERSION__-linux-*.deb`
- **Fedora / RHEL:** `sudo dnf install ./deepseek-harness-__VERSION__-linux-*.rpm`
- **Portable tarball:** `tar -xzf deepseek-harness-__VERSION__-linux-*.tar.gz`

Both x64 and arm64 AppImages support in-app auto-updates (`stable-linux.yml` / `stable-linux-arm64.yml`).
Verify downloads with `sha256sum -c SHA256SUMS.txt --ignore-missing`.
