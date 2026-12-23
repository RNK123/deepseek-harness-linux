#!/usr/bin/env bash
set -euo pipefail

# CachyOS / Arch Linux installer for DeepSeek Harness (x86_64).
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/RNK123/deepseek-harness-linux/master/packaging/arch/install.sh | bash
#   curl -fsSL https://raw.githubusercontent.com/RNK123/deepseek-harness-linux/master/packaging/arch/install.sh | bash -s -- --repo

REPO="${DSH_REPO:-RNK123/deepseek-harness-linux}"
BRANCH="${DSH_BRANCH:-master}"
PACMAN_REPO_NAME="deepseek-harness"
PACMAN_REPO_URL="https://github.com/${REPO}/releases/latest/download"
PKGBUILD_URL="https://raw.githubusercontent.com/${REPO}/${BRANCH}/packaging/arch/PKGBUILD"
API_LATEST_URL="https://api.github.com/repos/${REPO}/releases/latest"

MODE="auto"
NOCONFIRM=0

usage() {
  cat <<EOF
Install DeepSeek Harness on CachyOS / Arch Linux (x86_64).

Usage:
  install.sh [OPTIONS]

Options:
  --repo          Add the [${PACMAN_REPO_NAME}] pacman repository to /etc/pacman.conf
                  and install via pacman (enables automatic updates with pacman -Syu)
  --pkgbuild      Download only the PKGBUILD into a temp directory and run makepkg -si
  -y, --noconfirm Pass --noconfirm to pacman / makepkg
  -h, --help      Show this help message

Default behavior downloads the latest prebuilt .pkg.tar.zst from GitHub Releases,
verifies its SHA-256 checksum, and installs it with pacman -U (falling back to
PKGBUILD + makepkg -si if no prebuilt package is published yet).
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo) MODE="repo" ;;
    --pkgbuild) MODE="pkgbuild" ;;
    -y|--noconfirm) NOCONFIRM=1 ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
  shift
done

if [ "$(uname -m)" != "x86_64" ]; then
  echo "Error: only x86_64 is supported (detected $(uname -m))." >&2
  exit 1
fi

for cmd in curl pacman; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: required command '$cmd' not found." >&2
    exit 1
  fi
done

run_interactive() {
  if [ ! -t 0 ] && [ -r /dev/tty ]; then
    "$@" </dev/tty
  else
    "$@"
  fi
}

sudo_cmd() {
  if [ "$(id -u)" -eq 0 ]; then
    run_interactive "$@"
  else
    run_interactive sudo "$@"
  fi
}

pacman_flags=()
if [ "$NOCONFIRM" -eq 1 ]; then
  pacman_flags+=(--noconfirm)
fi

install_via_repo() {
  if ! grep -q "^\[${PACMAN_REPO_NAME}\]" /etc/pacman.conf; then
    echo "==> Adding [${PACMAN_REPO_NAME}] repository to /etc/pacman.conf..."
    sudo_cmd sh -c 'printf "\n[%s]\nSigLevel = Optional TrustAll\nServer = %s\n" "$1" "$2" >> /etc/pacman.conf' \
      _ "$PACMAN_REPO_NAME" "$PACMAN_REPO_URL"
  else
    echo "==> Repository [${PACMAN_REPO_NAME}] is already configured in /etc/pacman.conf."
  fi

  echo "==> Syncing repository and installing deepseek-harness-bin..."
  sudo_cmd pacman -Sy "${pacman_flags[@]}" deepseek-harness-bin
  echo "==> Done! Future updates will install automatically with 'sudo pacman -Syu'."
}

install_via_pkgbuild() {
  if [ "$(id -u)" -eq 0 ]; then
    echo "Error: makepkg cannot run as root. Re-run as a regular user." >&2
    exit 1
  fi
  if ! command -v makepkg >/dev/null 2>&1; then
    echo "Error: 'makepkg' not found. Install base-devel first: sudo pacman -S --needed base-devel" >&2
    exit 1
  fi

  local tmpdir
  tmpdir="$(mktemp -d /tmp/dsh-install.XXXXXX)"
  trap 'rm -rf "${tmpdir:-}"' EXIT

  echo "==> Downloading PKGBUILD from ${PKGBUILD_URL}..."
  curl -fsSL "$PKGBUILD_URL" -o "$tmpdir/PKGBUILD"

  echo "==> Building and installing with makepkg -si..."
  (
    cd "$tmpdir"
    run_interactive makepkg -si "${pacman_flags[@]}"
  )
  echo "==> Done! Launch 'deepseek-harness' or open DeepSeek Harness from your application menu."
}

install_via_prebuilt() {
  echo "==> Checking latest release of ${REPO}..."
  local release_json pkg_url sums_url pkg_name tmpdir
  release_json="$(curl -fsSL -H 'Accept: application/vnd.github+json' "$API_LATEST_URL")"
  pkg_url="$(printf '%s\n' "$release_json" | grep -Eo 'https://[^"]+/deepseek-harness-bin-[^"]+-x86_64\.pkg\.tar\.zst' | head -n1 || true)"

  if [ -z "$pkg_url" ]; then
    echo "==> No prebuilt .pkg.tar.zst found on the latest release; falling back to PKGBUILD."
    install_via_pkgbuild
    return
  fi

  sums_url="$(printf '%s\n' "$release_json" | grep -Eo 'https://[^"]+/SHA256SUMS\.txt' | head -n1 || true)"
  pkg_name="$(basename "$pkg_url")"

  tmpdir="$(mktemp -d /tmp/dsh-install.XXXXXX)"
  trap 'rm -rf "${tmpdir:-}"' EXIT

  echo "==> Downloading ${pkg_name}..."
  curl -fL --progress-bar "$pkg_url" -o "$tmpdir/$pkg_name"

  if [ -n "$sums_url" ]; then
    echo "==> Verifying SHA-256 checksum..."
    curl -fsSL "$sums_url" -o "$tmpdir/SHA256SUMS.txt"
    if grep -q " ${pkg_name}\$" "$tmpdir/SHA256SUMS.txt"; then
      (
        cd "$tmpdir"
        sha256sum -c SHA256SUMS.txt --ignore-missing
      )
    else
      echo "Warning: ${pkg_name} not listed in SHA256SUMS.txt; skipping checksum verification." >&2
    fi
  fi

  echo "==> Installing ${pkg_name} with pacman..."
  sudo_cmd pacman -U "${pacman_flags[@]}" "$tmpdir/$pkg_name"
  echo "==> Done! Launch 'deepseek-harness' or open DeepSeek Harness from your application menu."
}

case "$MODE" in
  repo) install_via_repo ;;
  pkgbuild) install_via_pkgbuild ;;
  auto) install_via_prebuilt ;;
esac
