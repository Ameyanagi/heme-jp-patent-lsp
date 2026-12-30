# Heme JP Patent

Compare numeric ranges, track explicit examples and navigate claim references in Japanese patent drafts. Heme JP Patent indexes each open document separately, warns about broken links and offers edits you can review. The server runs locally over standard I/O. The VS Code extension works in Restricted Mode.

```text
【書類名】特許請求の範囲
【請求項１】取り外し可能な受け皿を備える集露器。
【請求項２】前記受け皿が２本の案内レールを有する、請求項１に記載の集露器。
```

The file extension is `.jppat` and the language ID is `heme-patent-jp`. The [example draft](examples/dew.jppat) is synthetic. Draft messages and Quick Fix titles use Japanese. The command palette and language status support English and Japanese.

This experimental editing aid checks limited structural patterns. It gives no legal advice and makes no assessment of patent validity or filing requirements. A quiet draft can still contain errors.

## Install and try it

If you previously installed the combined extension, **uninstall `heme-local.heme-patent`** in that VS Code profile to avoid duplicate providers and warnings.

Build the local, unsigned VSIX from the repository root on Linux x64 or macOS 15+ on Apple silicon. You need [Blood](https://github.com/anomalyco/blood) 0.0.26, Clang 16+, Git, Node.js 22+ with npm, Bash, unzip and desktop VS Code. The build fetches locked dependencies. The installed extension needs no runtime downloads.

```sh
scripts/package.sh
code --install-extension "$PWD/dist/heme-jp-patent-$(scripts/target.sh).vsix"
```

You can also download the VSIX for your platform from a successful [CI run](https://github.com/Ameyanagi/heme-jp-patent-lsp/actions/workflows/ci.yml). Extract the archive and select **Extensions: Install from VSIX**. Use **Cmd+Shift+P** on macOS or **Ctrl+Shift+P** on Linux for the Command Palette.

## Try the specification example

Choose **Heme JP Patent: Open Specification Example** in the Command Palette. The unsaved copy opens at `さらに好ましくは`. The example compares designs for a condensation collector with a detachable inspection strip. All values are fictional. No prototypes or measurements are reported.

1. Hover over `さらに好ましくは`. Compare the stated examples with the 17 to 20 μm interval. Example 2 uses `１８０００ｎｍ` (18 μm). The comparison example is outside the interval. This alone raises no warning.
2. Change the previous `２２μｍ以下` to `１９μｍ以下`. Only the inner `１７μｍ以上２０μｍ以下` is underlined. The warning points back to the preceding interval. Undo to clear it. There is no automatic numerical fix.
3. Hover over `例えば` in paragraph 0007. Choose `銅` and press **F12** to see two examples and one comparison. From an example, **F12** returns to the listing. Titanium is listed without a matching statement.
4. Replace `さらに好ましくは` with `さらに好` and choose the suggested wording. The existing `１７μｍ` remains intact. To request suggestions manually use **Trigger Suggest**. A short prefix such as `例え` also works before an existing Japanese comma.

### 明細書のサンプルを試す

コマンドパレットで **Heme JP Patent: 明細書のサンプルを開く** を選びます。架空の「検査片を備えた結露水回収板」を題材にしています。寸法は説明用の設計値で、実験データではありません。

- **範囲を見比べる**　段落【００１０】の「さらに好ましくは」にマウスを置きます。１７～２０ μm の範囲に対して、実施例２の「１８０００ｎｍ」が「18 μm」として表示されます。冒頭の「３０μｍ未満」に戻ると、比較例１の３０ μm が上限を含まないため範囲外だと分かります。
- **修正の影響を確認する**　「より好ましくは」の上限「２２」だけを「１９」に変更します。続く「１７μｍ以上２０μｍ以下」の警告を開くと、比較した箇所に移動できます。元に戻すと警告は消えます。
- **例示をたどる**　段落【０００７】の「例えば」にマウスを置くと、銅、アルミニウム、チタンの記載先が分かります。「銅」で **F12** を押して実施例と比較例を確認し、実施例の「銅」で **F12** を押して戻ります。**Shift+F12** で参照先も一覧できます。
- **定型文を補完する**　「さらに好ましくは」の部分を「さらに好」と打ち直し、候補を **Tab** で確定します。後ろの数値や読点は残ります。ほかに「例え」「本実施」「以下」などの書き出しや、見出しの「【発」も試せます。IME の確定後に候補が出ない場合は、コマンドパレットから **候補をトリガー** を実行します。

同じ項目名の数値、明示された材料名、隣接する範囲表現を照合します。条件の一致、実施の有無、権利範囲や補正の可否は判断しません。文脈の異なる同名の項目が混在する場合は、元の記載を確認してください。

The [complete example](examples/collector.jppat) includes a specification, four claims and an abstract. [Figures 1 and 2](examples/collector-figures.svg) show the aligned channels and a cross section of the coated inspection groove. Recognition is conservative.

- The scanner handles adjacent `好ましくは`, `より好ましくは` and `さらに好ましくは` tiers, open and closed bounds, decimal values, nm, μm, mm, percentages and Celsius. It compares compatible units exactly. A bare wave dash leaves endpoint inclusion uncertain. Reversed or empty ranges are flagged separately. Approximation, rounding, and scientific or grouped notation are outside this grammar.
- The material list links matching category and value labels to explicit statements such as `金属は銅である。`. A matching name alone cannot establish identical test conditions, disclosure, feasibility or legal support.
- For each document the measurement and listing indexes are independently withheld above 4,096 entries. The scanner considers at most 24 alternatives per list. Range hovers show at most 16 other entries. At most 32 range warnings are added. Prose completion looks back at most 512 lines and 128 KiB for a recognized section. It does not fill in measurements or assert that any test was run.

## Try the claim example

1. Press **Ctrl+Shift+P** and choose **Heme JP Patent: Open Example**. Each invocation opens a fresh, unsaved copy with five claims. You can also open the saved [dew.jppat](examples/dew.jppat) directly.
2. In **Outline**, choose `請求項２` and press **Shift+F12**. The references include the interval `１～３` in claim 4. Hover over an explicit reference for a preview, or use **F12** to visit its heading.
3. In the last claim, place the caret on the underlined `９` after `請求項` and press **Ctrl+.**. Read the excerpts. For this exercise, choose **引用を請求項２に変更**. Only `９` changes to `２`. The warning clears and **F12** now leads to claim 2.
4. Press **Ctrl+Z** once to restore the text and warning. To try completion, type `請求項` in a claim body. If the list does not appear, press **Ctrl+Space**.

For your own draft, open a local `.jppat` file or choose **Japanese Patent Claims** with **Ctrl+K**, **M** in a local text file or untitled editor. Plain text and unrelated `.uspat` files stay inactive by default. Switching back to **Plain Text** clears the draft's diagnostics.

### 日本語で試す

コマンドパレットで **Heme JP Patent: 日本の請求項のサンプルを開く** を選ぶと、練習用の未保存のコピーが開きます。番号にカーソルを置き、**F12** で見出しに移動、**Shift+F12** で引用箇所を一覧表示できます。

最後の「請求項９」の「９」で **Ctrl+.** を押し、各候補の抜粋を確認します。練習として **引用を請求項２に変更** を選ぶと、「９」だけが「２」に変わり、警告が消えます。**Ctrl+Z** を１回押すと、元の文章と警告が戻ります。候補は文書順で最大４件です。どの引用先が適切かは利用者が判断してください。

「特許文献１の請求項９」のように外部の文献を引用する場合は、途中で改行しても、草稿内の請求項への移動や修正候補の表示を控えます。「（取り消し）」「〔削除〕」などの表示がある請求項は補完候補から外れます。文献や状態の表記によっては判別できないことがあります。

草稿の拡張子は `.jppat` です。新規ファイルや `.txt` では **Ctrl+K**、**M** の順に押して **Japanese Patent Claims** を選びます。旧版の `heme-local.heme-patent` は警告の重複を避けるためアンインストールしてください。このツールは草稿内の番号と引用の一部を確認するもので、特許性や出願要件は判断しません。

## What the server reads

- **Headings and sections.** Use `【請求項１】` or `【請求項1】`. Bodies can span lines and contain multilingual prose. Numbered character placeholders such as `【外１】` stay in the claim body. A heading may follow another body or a section marker on the same line. A marker such as `【書類名】特許請求の範囲`, `【特許請求の範囲】` or `特許請求の範囲` excludes an earlier preamble. Without a marker, the server treats the text as an extract. A new document label such as `【書類名】図面` ends the section.
- **Numbers.** Positive IDs have up to six decimal digits. ASCII and full-width digits share an identity. Kanji numbers such as `請求項一` are outside the grammar. Figures, component labels and ordinary quantities do not start links.
- **Lists and ranges.** Examples include `請求項１、２、又は３`, `請求項１及び／又は２・３`, `請求項１～３のいずれか１項` and `請求項１から請求項３まで、又は９`. Ranges also accept `乃至`, `ないし`, several Unicode dashes and tildes, and `ー` directly between digits. A line can wrap before a number after a keyword, separator or operator. A comma may also wrap before `又は` or another conjunction. A blank line, comment or new heading ends a pending citation.
- **Quantities.** In `請求項１および２０～３０℃で加熱する`, only `１` is a reference. The scanner also checks the next line when a bare interval wraps after `～` or another range operator. Unusual units, other wrap points or a new phrase after an interval can confuse this check.
- **External citations.** Recognized sources include `特許文献１の`, `特開平１０－１２３４５６号公報の`, `ＷＯ２０２０／１２３４５６の` and `親出願の`. A reference to one of these sources stays out of local navigation, diagnostics, completion and Quick Fixes. The citation can wrap after its source or within a list or range, as in `特許文献１の請求項９又は請求項１０`. A new sentence, blank line, comment or heading ends the context. An independent reference can still point to a local claim. Unfamiliar identifiers or intervening prose can make the scope ambiguous. There is no publication lookup.
- **Status labels.** Short labels at the start of a claim body or continuation line, such as `（取り消し）`, `〔削除〕`, `（本項削除）` and `（撤回）`, flag the claim for editing safeguards. A standalone `【削除】` can also mark the preceding claim. The server recognizes text patterns only.
- **Notes.** Use `//` at line start or after whitespace. A leading `#` after optional indentation also starts a note unless followed by a digit. The comments and file extension are editor conventions.

Use one claim set per draft. The server reads plain text. It has no PDF, DOCX or XML importer and does not resolve cross-file references, infer dependencies from prose or check amendment status.

## Navigation, warnings and edits

Hover shows the heading's line, its first nonempty body line and a reference count. Put the caret on a number or immediately after its last digit. **Go to Definition** lists all matching headings for a duplicate. **Find All References** selects the printed digits for an endpoint and the entire interval for an implied number. Forward references can resolve. Numbering gaps alone are quiet.

Completion offers earlier, unambiguous headings at recognized citation positions. It skips marked headings and stays off inside a marked claim. It defaults to full-width digits after `請求項`, keeps a mixed-width prefix and continues in the width of the last typed digit. It replaces only the existing number.

| Diagnostic code | Meaning |
| --- | --- |
| `missing-claim` | A target has no heading here. A range reports its first absent number. |
| `duplicate-claim` | A later heading reuses a number. A related location links to the first one. |
| `repeated-reference` | A printed number repeats in separate entries of the same list. |
| `self-reference` | A claim cites itself directly or within a range. |
| `reversed-range` | The first endpoint exceeds the last. |

Each citation entry produces at most one warning. The first 100 warnings are shown, followed by a summary when necessary. A missing-number hover is suppressed when the same warning is already visible at that position. Overlapping intervals only trigger a repetition warning for a repeated printed endpoint.

**Quick Fix** applies to a visible `missing-claim` warning for a single explicit number. Select its digits exactly, or put the caret on or immediately after them. Up to four eligible earlier headings appear in document order with excerpts. The last option reports any additional eligible headings omitted. No choice is preferred or applied automatically. One versioned edit preserves the digit width and leaves the rest of the draft untouched.

A local citation can wrap before `に記載` or `で規定`. Quick Fixes are withheld when the claim set contains a recognized deletion or amendment marker. Lists, intervals, duplicate or unfinished headings, possible publication identifiers, ambiguous phrases, leading zeroes and mixed-width numbers can also suppress the choices. An eligible target needs a usable excerpt, a lower number and an earlier position. It must have no apparent dependency or a single resolved chain of earlier references. The tool cannot determine the author's intent.

## Runtime and integration

The VS Code extension `ameyanagi.heme-jp-patent` starts its bundled `heme-jp-patent-lsp` in the binary directory. It sends only `file` and `untitled` documents in Japanese Patent Claims mode. The command ID is `heme-jp-patent.openExample`. **Language Status** shows whether local checks are starting, active or stopped. Language-specific defaults wrap prose and allow Japanese text and the ideographic space (U+3000), while retaining warnings for other invisible characters and bidirectional controls.

The extension accepts no workspace command or server URL. The server declares only `.Stdio`, has no file or network access and uses the text supplied by the client. Analysis works offline. Other VS Code features and extensions have their own behavior.

For another LSP client, build the standalone executable and launch it over stdio.

```sh
scripts/fetch.sh
blood build --frozen --release -o heme-jp-patent-lsp
```

Send `languageId` exactly `heme-patent-jp`. Heme ignores other language IDs before storing a snapshot, even on a `.jppat` URI. The server also skips analysis for `.uspat` paths if the user overrides their mode. Untitled buffers and neutral names such as `.txt` follow the selected mode. Its diagnostic source is `heme-jp-patent`. It supports UTF-8, UTF-16 and UTF-32 positions, incremental synchronization, symbols, hover, definitions, references, completion and Quick Fixes. For [versioned edits](https://github.com/Ameyanagi/heme-lsp/blob/4fb9c4c58c669187d8344fdc48f63712a4eedec2/docs/actions.md), advertise `textDocument.codeAction.codeActionLiteralSupport` and `workspace.workspaceEdit.documentChanges`. The VS Code client discards late actions if the document closes, changes version or language, or the request is canceled.

Local edits rescan from the preceding heading through the next unchanged heading. Later positions shift and diagnostics are rechecked across the draft. Changed section labels and ambiguous boundaries trigger a full rebuild. A range occupies one index entry. Beyond 4,096 headings or 16,384 citation entries the server reports a limit and discards the partial index. Heme caps LSP payloads at 16 MiB.

## Development and verification

For the unpacked extension, run `scripts/build.sh` followed by `code --extensionDevelopmentPath="$PWD/editors/vscode" examples/dew.jppat`. The [CI workflow](.github/workflows/ci.yml) pins Node 24.13.1 and VS Code 1.151.1. Install ShellCheck, actionlint, Xvfb and xauth for the full local checks. The installed VSIX tests on macOS use native VS Code and GNU coreutils. Set `VSCODE_BIN` to desktop VS Code's executable if it is outside PATH.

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

The property sweep compares incremental and fresh parses after arbitrary edits. The [stdio test](scripts/test-stdio.cjs) drives the compiled server directly against saved and unsaved examples, including unrelated language IDs, wrapped publication citations, status changes and exact versioned edits. Each editor run uses fresh profiles (Xvfb on Linux) in Restricted Mode and exercises cold starts by filename and both commands. The specification run checks exact units, linked ranges, reverse navigation, changed examples, automatic and manual completion, and Undo. The second run installs only the generated VSIX. Tests cover mode changes, an unrelated `.uspat`, server restart, navigation, completion, the `２` choice and one Undo, and verify that files and settings are unchanged.

For [paired edit and full-parse benchmarks](src/benchmark_tests.blood), use `blood bench --frozen --samples 15 --warmup-ms 25 --min-ms 100`. Both paths compute diagnostics. Timings exclude snapshot creation and editor communication.

## Provenance and license

This independent Japanese server was extracted from [Ameyanagi/heme-patent-lsp at d58630c](https://github.com/Ameyanagi/heme-patent-lsp/commit/d58630c88bd4c84057a5ef593a47add8989da3ba). Its Blood namespace is `jppatentls`. The [manifest](package.blood) and [lock](package.lock) pin the public [Heme framework at 4fb9c4c](https://github.com/Ameyanagi/heme-lsp/commit/4fb9c4c58c669187d8344fdc48f63712a4eedec2).

You may use the original code under either the [MIT License](LICENSE-MIT) or the [Apache License, Version 2.0](LICENSE-APACHE), at your option. The SPDX expression is `MIT OR Apache-2.0`. See [third-party notices](THIRD-PARTY-NOTICES.md) for upstream components.
