#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
platform=$(scripts/target.sh)
# On Linux use a private Xvfb display. On macOS run a disposable desktop
# instance in the CI user's session, with a separate profile and extensions.
unset DISPLAY WAYLAND_DISPLAY
profile=$(mktemp -d)
profile=$(cd "$profile" && pwd -P)
cleanup_profile() {
  # The editor may finish a cache write just after the test host exits.
  local status=$?
  if ! rm -rf -- "$profile" 2>/dev/null; then
    rm -rf -- "$profile" || echo "Could not completely remove the test profile." >&2
  fi
  exit "$status"
}
trap cleanup_profile EXIT
export JP_PATENT_TEST_SAMPLES="$profile/samples"
mkdir -p "$JP_PATENT_TEST_SAMPLES/.vscode" "$profile/data/User" "$profile/driver" "$profile/extensions"
cp examples/dew.jppat examples/collector.jppat "$JP_PATENT_TEST_SAMPLES/"
# Keep Japanese contents identical so an accidental filename selector is visible.
cp examples/dew.jppat "$JP_PATENT_TEST_SAMPLES/unrelated.uspat"
cat > "$profile/other.txt" <<'TEXT'
【請求項１】灯。
【請求項２】請求項９に記載の灯。
TEXT
cp "$profile/other.txt" "$JP_PATENT_TEST_SAMPLES/"
cat > "$profile/workspace-settings.json" <<'JSON'
{
  "heme-jp-patent.serverPath": "/no-such-server",
  "heme-jp-patent.command": "/no-such-command"
}
JSON
cp "$profile/workspace-settings.json" "$JP_PATENT_TEST_SAMPLES/.vscode/settings.json"
# Leave editor, language and Unicode settings at their product defaults.
cat > "$profile/user-settings.json" <<'JSON'
{
  "chat.disableAIFeatures": true,
  "telemetry.telemetryLevel": "off",
  "extensions.autoCheckUpdates": false,
  "extensions.autoUpdate": "off",
  "security.workspace.trust.startupPrompt": "never",
  "update.mode": "none",
  "workbench.startupEditor": "none"
}
JSON
cp "$profile/user-settings.json" "$profile/data/User/settings.json"
export MESA_SHADER_CACHE_DISABLE=true
export XDG_CACHE_HOME="$profile/cache"
export XDG_STATE_HOME="$profile/state"
# A terminal launched by VS Code inherits CLI hooks. Keep this test in its
# own profile, and run the Electron executable so Xvfb lives until exit.
unset ELECTRON_RUN_AS_NODE VSCODE_IPC_HOOK_CLI VSCODE_PORTABLE
if [[ $platform == darwin-arm64 ]]; then
  editor=${VSCODE_BIN:-/Applications/Visual Studio Code.app/Contents/MacOS/Code}
  cli=${editor%/MacOS/Code}/Resources/app/bin/code
  limit=$(command -v gtimeout || command -v timeout) || {
    echo 'Install GNU coreutils for test time limits.' >&2
    exit 1
  }
  launch=("$editor")
else
  if ! editor=$(command -v -- "${VSCODE_BIN:-code}"); then
    echo "VS Code not found. Set VSCODE_BIN to the Linux executable or its bin/code launcher." >&2
    exit 1
  fi
  editor=$(readlink -f -- "$editor")
  if [[ "$editor" == */bin/code && -x "${editor%/bin/code}/code" ]]; then
    editor="${editor%/bin/code}/code"
  fi
  cli=$editor
  if [[ -x "$(dirname "$editor")/bin/code" ]]; then cli="$(dirname "$editor")/bin/code"; fi
  limit=timeout
  launch=(xvfb-run -a "$editor")
fi
profile_args=(--extensions-dir="$profile/extensions" --disable-telemetry)
# A development extension can bypass Restricted Mode. The test driver has
# only metadata; the actual client is a regular extension in a fresh profile.
cat > "$profile/driver/package.json" <<'JSON'
{
  "name": "heme-jp-patent-test-host",
  "publisher": "ameyanagi",
  "version": "0.0.0",
  "engines": { "vscode": "^1.91.0" }
}
JSON
id=$(node -p "const pkg = require('./editors/vscode/package.json'); pkg.publisher + '.' + pkg.name")
if [[ "${1:-}" == --packaged ]]; then
  "$limit" 60s "${VSCODE_CLI:-$cli}" "${profile_args[@]}" --user-data-dir="$profile/data" \
    --install-extension "$PWD/dist/heme-jp-patent-$platform.vsix" </dev/null
  installed=("$profile/extensions/$id"-*)
  test "${#installed[@]}" -eq 1
  export JP_PATENT_TEST_EXTENSION="${installed[0]}"
  test ! -e "$JP_PATENT_TEST_EXTENSION/test.cjs"
  test ! -e "$JP_PATENT_TEST_EXTENSION/node_modules/@vscode/vsce"
else
  ln -s "$PWD/editors/vscode" "$profile/extensions/$id"
  export JP_PATENT_TEST_EXTENSION="$PWD/editors/vscode"
fi
extensions=("$profile"/extensions/*/)
test "${#extensions[@]}" -eq 1
test -x "$JP_PATENT_TEST_EXTENSION/bin/heme-jp-patent-lsp"
run_profile() {
  local start=$1 data="$profile/$1"
  mkdir -p "$data/User"
  cp "$profile/user-settings.json" "$data/User/settings.json"
  JP_PATENT_TEST_START=$start "$limit" 90s "${launch[@]}" "${profile_args[@]}" \
    --user-data-dir="$data" --disable-gpu --skip-welcome --skip-release-notes \
    --extensionDevelopmentPath="$profile/driver" \
    --extensionTestsPath="$PWD/editors/vscode/test.cjs" \
    "$JP_PATENT_TEST_SAMPLES" </dev/null 2>&1 | tee "$data/run.log"
  grep -Fq 'Heme JP Patent passed' "$data/run.log" || {
    echo "VS Code exited without the Japanese patent test result. Check VSCODE_BIN ($editor)." >&2
    exit 1
  }
  cmp "$data/User/settings.json" "$profile/user-settings.json"
  cmp "$JP_PATENT_TEST_SAMPLES/.vscode/settings.json" "$profile/workspace-settings.json"
  cmp "$JP_PATENT_TEST_SAMPLES/other.txt" "$profile/other.txt"
  cmp "$JP_PATENT_TEST_SAMPLES/unrelated.uspat" examples/dew.jppat
  cmp "$JP_PATENT_TEST_SAMPLES/dew.jppat" examples/dew.jppat
  cmp "$JP_PATENT_TEST_SAMPLES/collector.jppat" examples/collector.jppat
}

# Both the filename and example command should work from a cold start.
run_profile language
run_profile command
run_profile specification
