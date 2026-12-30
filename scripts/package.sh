#!/usr/bin/env bash
# Build locally. No publishing, signing, or global installation.
set -euo pipefail
cd "$(dirname "$0")/.."
platform=$(scripts/target.sh)
scripts/build.sh
mkdir -p dist
archive="$PWD/dist/heme-jp-patent-$platform.vsix"
(
  # VS Code exposes this text in the extension details. Keep the two
  # original-code licenses distinct from upstream notices.
  license_file="$PWD/editors/vscode/LICENSE.txt"
  if [[ -e "$license_file" ]]; then
    echo "A generated license file is already present" >&2
    exit 1
  fi
  trap 'rm -f "$license_file"' EXIT
  {
    printf '%s\n\n' "SPDX-License-Identifier: MIT OR Apache-2.0" \
      "Original code is available under either of the following licenses, at your option."
    cat LICENSE-MIT LICENSE-APACHE
    printf '\n\n'
    cat THIRD-PARTY-NOTICES.md
  } > "$license_file"
  cd editors/vscode
  node_modules/.bin/vsce package --target "$platform" --out "$archive"
)
unzip -p "$archive" extension/bin/heme-jp-patent-lsp | cmp - editors/vscode/bin/heme-jp-patent-lsp
unzip -p "$archive" extension/extension.cjs | cmp - editors/vscode/extension.cjs
for name in collector dew; do
  unzip -p "$archive" "extension/examples/$name.jppat" | cmp - "examples/$name.jppat"
done
# Catch a stale binary or sample in a packaged build.
test "$(unzip -Z1 "$archive" 'extension/bin/*')" = extension/bin/heme-jp-patent-lsp
unzip -Z1 "$archive" 'extension/examples/*' | LC_ALL=C sort | diff -u <(
  printf '%s\n' extension/examples/collector.jppat extension/examples/dew.jppat
) -
for translation in package.nls.json package.nls.ja.json l10n/bundle.l10n.ja.json; do
  unzip -p "$archive" "extension/$translation" | cmp - "editors/vscode/$translation"
done
unzip -p "$archive" extension/node_modules/vscode-languageclient/package.json >/dev/null
unzip -p "$archive" extension/LICENSE.txt | grep -F "MIT OR Apache-2.0" >/dev/null
