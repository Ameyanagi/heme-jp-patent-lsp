# Runtime, protocol and verification

Heme JP Patent is an independent Blood language server built on the [Heme framework](https://ameyanagi.github.io/heme-lsp/) (`0e3e014`). It runs strictly offline over standard I/O and indexes each open document in isolation.

## Standalone stdio server

Build the standalone native executable and launch it over stdio from any LSP client:

```sh
scripts/fetch.sh
blood build --frozen --release -o heme-jp-patent-lsp
```

At startup, the server validates its handler registrations with `heme.Server.checked`. An invalid registration stops immediately with a diagnostic message on `stderr` rather than running with partial handlers.

### Language ID and single-draft isolation

- **Strict `languageId`.** Send `languageId` exactly `heme-patent-jp`. Heme ignores other language IDs before storing a document snapshot, even if the URI ends in `.jppat`.
- **Single-draft index.** The server maintains an independent `Draft` per open URI and never resolves a claim number, measurement or material across files—even when multiple revisions are open on the same connection.
- **`.uspat` exclusion.** Even if a user manually overrides the language mode on a `.uspat` URI, `conflicting_suffix` skips analysis so US patent drafts stay untouched. Untitled buffers and neutral filenames such as `.txt` follow the chosen mode.
- **VS Code integration.** Extension `ameyanagi.heme-jp-patent` launches its bundled binary directly from the extension directory, supports Restricted Mode (`untrustedWorkspaces.supported: true`), disables virtual workspaces and sends only `file` and `untitled` documents. Its language defaults wrap long lines and stop VS Code from highlighting Japanese text and the ideographic space (`U+3000`) as unusual, while warnings for other invisible and bidirectional control characters remain.

## Offline `[.Stdio]` capability model

The Blood manifest ([package.blood](../package.blood)) declares only one runtime capability. This excerpt leaves out its pinned Heme dependencies:

```blood
Package {
    name: "jppatentls"
    toolchain: "0.0.26"
    entry: "jppatentls.main"
    caps: [.Stdio]
}
```

The server has no filesystem or network capabilities, and the VS Code extension accepts no workspace command or external server URL. All analysis runs offline solely on text sent by the editor.

## Protocol details and limits

- **Push-only diagnostics.** Warnings are pushed from `analyze` with diagnostic source `heme-jp-patent`. Pull diagnostics are intentionally left unregistered so editors such as VS Code never display duplicate warnings.
- **Positions and sync.** Supports UTF-8, UTF-16 and UTF-32 position encodings and incremental text synchronization.
- **Capabilities.** Supports document symbols (`特許請求の範囲`), hover (plain text and escaped Markdown), definitions (`LocationLink` and `Location`), references, `.Write`/`.Read` document highlights, folding ranges, selection ranges, call hierarchy, unit-conversion inlay hints, completion and Quick Fixes.
- **Versioned Quick Fix edits.** Advertise `textDocument.codeAction.codeActionLiteralSupport` and `workspace.workspaceEdit.documentChanges` to receive versioned edits (see [Heme Quick Fixes](https://ameyanagi.github.io/heme-lsp/actions/)). The VS Code client discards late actions if the document closes, changes version or language, or the request is canceled.
- **Incremental rescanning.** Local edits rescan from the preceding heading through the next unchanged heading, shifting later positions and rechecking diagnostics across the draft. Changed section labels or ambiguous boundaries trigger a clean full rebuild.
- **Hard caps.** Beyond 4,096 headings or 16,384 citation entries, the server reports a limit notice and discards the partial index. Heme caps LSP message payloads at 16 MiB.

## Development and verification

For local extension development, run `scripts/build.sh` followed by:

```sh
code --extensionDevelopmentPath="$PWD/editors/vscode" examples/dew.jppat
```

The [CI workflow](../.github/workflows/ci.yml) runs on both `ubuntu-24.04` (`linux-x64`) and `macos-15` (`darwin-arm64`), pinning Blood 0.0.26, Node 24.13.1 and VS Code 1.151.1. Run the full verification suite locally (install ShellCheck, actionlint, Xvfb and xauth on Linux; native VS Code and GNU coreutils on macOS; set `VSCODE_BIN` if desktop VS Code is outside `PATH`):

```sh
shellcheck scripts/*.sh
actionlint
scripts/fetch.sh
blood check --frozen
blood lint --frozen
blood test --frozen --engine native
blood test --frozen --engine vm
blood test --frozen --engine native --seeds 4096
blood test --frozen --release
blood test --frozen --asan
blood test --frozen --ubsan
blood test --frozen --release --guard
blood test --frozen --release --guard=underflow
scripts/package.sh
node scripts/test-stdio.cjs
scripts/test-vscode.sh
scripts/test-vscode.sh --packaged
```

- **Property and differential checks.** A 4,096-seed property sweep and differential `check_rebuild` tests compare incremental `reuse(...)` against fresh parses after arbitrary edits. `heme_verify` tests cover UTF-8/UTF-16/UTF-32 across `Minimal`, `Standard` and `Modern` capability profiles, edit/undo/close/reopen lifecycles and `.uspat` exclusion.
- **End-to-end stdio and VS Code suites.** [test-stdio.cjs](../scripts/test-stdio.cjs) drives the compiled binary directly over JSON-RPC, verifying call hierarchy, folding, highlights, selection ranges, unit-conversion inlay hints, `LocationLink`, escaped Markdown hover and annotated Quick Fixes. `scripts/test-vscode.sh` exercises both unpacked and packaged VSIX installs in isolated Restricted Mode profiles.
- **Benchmarks.** Run paired edit vs. full-parse benchmarks in [benchmark_tests.blood](../src/benchmark_tests.blood):

```sh
blood bench --frozen --samples 15 --warmup-ms 25 --min-ms 100
```

## Heme ecosystem and license

Heme JP Patent was extracted from [Ameyanagi/heme-patent-lsp at d58630c](https://github.com/Ameyanagi/heme-patent-lsp/commit/d58630c88bd4c84057a5ef593a47add8989da3ba) under the Blood namespace `jppatentls`, pinning [Heme at 0e3e014](https://github.com/Ameyanagi/heme-lsp/commit/0e3e014772ca130b6f9fc0da5f8096873f69154b).

| Project | Guides | Source |
| --- | --- | --- |
| Heme, the Blood LSP framework and verification harness | [Heme docs](https://ameyanagi.github.io/heme-lsp/) | [heme-lsp](https://github.com/Ameyanagi/heme-lsp) |
| Heme US Patent for US patent drafts (`.uspat`) | [US Patent docs](https://ameyanagi.github.io/heme-us-patent-lsp/) | [heme-us-patent-lsp](https://github.com/Ameyanagi/heme-us-patent-lsp) |
| Heme JP Law for Japanese statutory drafts (`.jplaw`) | [JP Law docs](https://ameyanagi.github.io/heme-jp-law-lsp/) | [heme-jp-law-lsp](https://github.com/Ameyanagi/heme-jp-law-lsp) |
| Heme US Law for US statutory drafts (`.uslaw`) | [US Law docs](https://ameyanagi.github.io/heme-us-law-lsp/) | [heme-us-law-lsp](https://github.com/Ameyanagi/heme-us-law-lsp) |

Original code is dual-licensed under `MIT OR Apache-2.0` ([MIT License](../LICENSE-MIT), [Apache License 2.0](../LICENSE-APACHE)). See [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md) for upstream component notices.
