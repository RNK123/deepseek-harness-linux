#!/usr/bin/env bash
set -euo pipefail

# Build the CachyOS / Arch .pkg.tar.zst package and pacman repository database
# from an already-built AppImage and refreshed PKGBUILD.
# Designed to run inside an archlinux:base-devel container during CI releases.

if [ "$#" -ne 5 ]; then
  echo "usage: $0 <version> <appimage-path> <icon-path> <pkgbuild-path> <output-dir>" >&2
  exit 1
fi

version="$1"
appimage_path="$(realpath "$2")"
icon_path="$(realpath "$3")"
pkgbuild_path="$(realpath "$4")"
output_dir="$(realpath -m "$5")"

appimage_name="deepseek-harness-${version}-linux-x86_64-unsigned.AppImage"
if [ "$(basename "$appimage_path")" != "$appimage_name" ]; then
  echo "build-arch-package: expected AppImage named $appimage_name, got $(basename "$appimage_path")" >&2
  exit 1
fi

mkdir -p "$output_dir"

build_dir="$(mktemp -d /tmp/dsh-arch-build.XXXXXX)"
cleanup() {
  rm -rf "$build_dir"
}
trap cleanup EXIT

cp "$pkgbuild_path" "$build_dir/PKGBUILD"
cp "$icon_path" "$build_dir/deepseek-harness.png"
cp "$appimage_path" "$build_dir/$appimage_name"

# Fast zstd level 1: the AppImage payload is already squashfs-compressed.
cat > "$build_dir/makepkg.conf" <<'EOF'
source /etc/makepkg.conf
PKGEXT='.pkg.tar.zst'
COMPRESSZST=(zstd -c -T0 -1 -)
EOF

if [ "$(id -u)" -eq 0 ]; then
  if ! id -u builder >/dev/null 2>&1; then
    useradd -m -s /bin/bash builder
  fi
  chown -R builder:builder "$build_dir"
  su - builder -c "cd '$build_dir' && makepkg --config '$build_dir/makepkg.conf' --nodeps --noconfirm"
else
  (
    cd "$build_dir"
    makepkg --config "$build_dir/makepkg.conf" --nodeps --noconfirm
  )
fi

pkg_files=("$build_dir"/deepseek-harness-bin-*-x86_64.pkg.tar.zst)
if [ "${#pkg_files[@]}" -ne 1 ] || [ ! -f "${pkg_files[0]}" ]; then
  echo "build-arch-package: expected exactly one .pkg.tar.zst in $build_dir" >&2
  ls -la "$build_dir" >&2
  exit 1
fi

pkg_file="${pkg_files[0]}"
pkg_name="$(basename "$pkg_file")"

(
  cd "$build_dir"
  repo-add deepseek-harness.db.tar.gz "$pkg_name"
)

cp -f "$pkg_file" "$output_dir/$pkg_name"
# Dereference symlinks so GitHub Releases uploads real database files.
cp -L -f "$build_dir/deepseek-harness.db" "$output_dir/deepseek-harness.db"
cp -L -f "$build_dir/deepseek-harness.files" "$output_dir/deepseek-harness.files"

echo "Built Arch package and pacman repo metadata in $output_dir:"
ls -lh "$output_dir/$pkg_name" "$output_dir/deepseek-harness.db" "$output_dir/deepseek-harness.files"
