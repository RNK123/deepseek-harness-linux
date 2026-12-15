# CachyOS package (`PKGBUILD`)

`PKGBUILD` installs the `x86_64` release AppImage into `/opt/deepseek-harness`
and adds a `deepseek-harness` launcher, icon, and `.desktop` entry.

```sh
cd packaging/arch
makepkg -si
```

Normal releases refresh `_version`, `pkgver`, and the AppImage SHA-256 hash
automatically from `.github/workflows/linux-desktop.yml`.

## Manual update

1. Set `pkgver` (pacman version without hyphens, e.g. `0.3.0rc2`) and `_version`
   (release version, e.g. `0.3.0-rc.2`). `_tag` is derived automatically.
2. Run `updpkgsums` if you changed any source outside a CI release.
3. Build and install with `makepkg -si`.
