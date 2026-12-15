# CachyOS / Arch Linux packaging

This directory contains the CachyOS/Arch installer script (`install.sh`) and
`PKGBUILD` for `deepseek-harness-bin` (`x86_64`).

The package installs the release AppImage into `/opt/deepseek-harness` and adds
a `/usr/bin/deepseek-harness` symlink, icon, and `.desktop` entry.

## Quick install

```sh
# Install the latest prebuilt .pkg.tar.zst (falls back to PKGBUILD if unavailable)
curl -fsSL https://raw.githubusercontent.com/RNK123/deepseek-harness-linux/master/packaging/arch/install.sh | bash

# Configure the [deepseek-harness] pacman repo and install (auto-updates with pacman -Syu)
curl -fsSL https://raw.githubusercontent.com/RNK123/deepseek-harness-linux/master/packaging/arch/install.sh | bash -s -- --repo

# Build locally from PKGBUILD without cloning the repository
curl -fsSL https://raw.githubusercontent.com/RNK123/deepseek-harness-linux/master/packaging/arch/install.sh | bash -s -- --pkgbuild
```

## Pacman repository

Each GitHub Release publishes `deepseek-harness-bin-<pkgver>-1-x86_64.pkg.tar.zst`,
`deepseek-harness.db`, and `deepseek-harness.files`. Add to `/etc/pacman.conf`:

```ini
[deepseek-harness]
SigLevel = Optional TrustAll
Server = https://github.com/RNK123/deepseek-harness-linux/releases/latest/download
```

Then run `sudo pacman -Sy deepseek-harness-bin`.

## Manual `PKGBUILD` update

Normal releases refresh `_version`, `pkgver`, and the AppImage SHA-256 hash
automatically from `.github/workflows/linux-desktop.yml`.

1. Set `pkgver` (pacman version without hyphens, e.g. `0.3.0rc2`) and `_version`
   (release version, e.g. `0.3.0-rc.2`). `_tag` is derived automatically.
2. Run `updpkgsums` if you changed any source outside a CI release.
3. Build and install with `makepkg -si`.
