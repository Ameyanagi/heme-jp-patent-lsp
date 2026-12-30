#!/usr/bin/env bash
# VSIX platform of the native Blood executable produced by scripts/build.sh.
set -euo pipefail
case "$(uname -sm)" in
  'Linux x86_64') printf '%s\n' linux-x64 ;;
  'Darwin arm64') printf '%s\n' darwin-arm64 ;;
  *) echo 'Build on Linux x86_64 or Apple silicon macOS using native tools.' >&2; exit 1 ;;
esac
