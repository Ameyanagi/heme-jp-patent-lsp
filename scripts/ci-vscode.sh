#!/usr/bin/env bash
# Only for disposable CI runners. Verify the pinned archive before extraction.
set -euo pipefail
cd "${RUNNER_TEMP:?Requires a GitHub Actions runner}"
if [[ $(uname -s) == Darwin ]]; then
  curl --proto '=https' --proto-redir '=https' --fail --silent --show-error \
    --location --retry 3 --max-time 240 --output vscode.zip \
    https://update.code.visualstudio.com/1.151.1/darwin-arm64/stable
  echo 'c802ae7f615d363eb5c1b7e69618b8abf5d7423be6cf513966054431a018e643  vscode.zip' | shasum -a 256 -c -
  ditto -x -k vscode.zip vscode
  printf 'VSCODE_BIN=%s/vscode/Visual Studio Code.app/Contents/MacOS/Code\n' "$PWD" >> "$GITHUB_ENV"
  exit 0
fi
curl --proto '=https' --proto-redir '=https' --fail --silent --show-error \
  --location --retry 3 --max-time 240 --output vscode.tar.gz \
  https://update.code.visualstudio.com/1.151.1/linux-x64/stable
echo 'c1deb877948ed2fc6245ed022871e965c75111387ca7a379006008d5386e8255  vscode.tar.gz' | sha256sum --check
mkdir -p vscode
tar -xzf vscode.tar.gz --strip-components=1 -C vscode
sudo chown root:root vscode/chrome-sandbox
sudo chmod 4755 vscode/chrome-sandbox
printf 'VSCODE_BIN=%s/vscode/code\n' "$PWD" >> "$GITHUB_ENV"
