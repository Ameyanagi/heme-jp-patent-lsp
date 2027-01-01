# Install and try it

Compare numeric ranges, trace explicit examples and navigate claim references in Japanese patent drafts locally inside VS Code. All built-in samples are synthetic and run in Restricted Mode without network access or runtime downloads.

If you previously installed the combined extension, **uninstall `heme-local.heme-patent`** in that VS Code profile to avoid duplicate providers and warnings.

## Install the VS Code extension

Build the local, unsigned VSIX from the repository root on Linux x64 or macOS 15+ on Apple silicon. You need [Blood](https://github.com/anomalyco/blood) 0.0.30, Clang 16+ on Linux x64 (Apple Clang 17+ or Clang 18+ on Apple silicon), Git, Node.js 22+ with npm, Bash, unzip and desktop VS Code. The build fetches locked dependencies; the installed extension needs no runtime downloads.

```sh
scripts/package.sh
code --install-extension "$PWD/dist/heme-jp-patent-$(scripts/target.sh).vsix"
```

You can also download the VSIX for your platform from a successful [CI run](https://github.com/Ameyanagi/heme-jp-patent-lsp/actions/workflows/ci.yml). Builds of `main` keep it for 14 days, and GitHub asks you to sign in. Extract the archive and choose **Extensions: Install from VSIX** in the Command Palette (**Cmd+Shift+P** on macOS or **Ctrl+Shift+P** on Linux).

The shortcuts below are for Linux. On macOS use **Cmd+.** for Quick Fix, **Cmd+Z** for Undo, **Cmd+K**, **M** for the language mode, **Shift+Option+H** for the call hierarchy and **Ctrl+Shift+Cmd+→** for Expand Selection.

## Try the specification example

Choose **Heme JP Patent: Open Specification Example** in the Command Palette. An unsaved copy of [collector.jppat](../examples/collector.jppat) opens at `さらに好ましくは`. The draft describes a fictional condensation collector with a detachable inspection strip ([Figures 1 and 2](../examples/collector-figures.svg)). All values are fictional design examples; no prototypes or measurements are reported.

1. **Compare ranges and inlay hints.** Hover over `さらに好ましくは` in paragraph `【００１０】`. Compare the stated examples against the 17 to 20 μm interval. Example 2 states `１８０００ｎｍ` (18 μm) and displays an inline `= 18 μm` unit-conversion inlay hint linking back to the governing base range. Comparison example 1 (`３０μｍ`) sits outside the open upper bound `３０μｍ未満` without raising a warning on its own.
2. **Check range narrowing.** Change `２２μｍ以下` in `より好ましくは` to `１９μｍ以下`. Only the inner `１７μｍ以上２０μｍ以下` is underlined, and the diagnostic links back to the preceding interval. Undo to clear it; there is no automatic numerical fix.
3. **Follow material listings.** Hover over `例えば` in paragraph `【０００７】`. Put the caret on `銅` and press **F12** to jump between the listing, two examples and one comparison. From an example, **F12** returns to the listing and **Shift+F12** lists every occurrence. Titanium (`チタン`) is listed without a matching example statement.
4. **Complete specification prose.** Replace `さらに好ましくは` with `さらに好` and choose the suggested wording.

![VS Code editing collector.jppat in paragraph 0010 after typing さらに好 before １７μｍ以上２０μｍ以下である, showing the completion item さらに好ましくは labeled 明細書の表現](screenshots/collector-autocomplete.png)

Press **Tab** to accept `さらに好ましくは`. The existing `１７μｍ以上２０μｍ以下である。` stays intact. To request suggestions manually after IME confirmation, run **Trigger Suggest**. Short prefixes such as `例え`, `本実施`, `以下` and heading prefixes such as `【発` also work. The screenshots omit the `= 18 μm` inlay hint that the current server adds after `１８０００ｎｍ`.

![VS Code showing collector.jppat after accepting さらに好ましくは with Tab while preserving the following １７μｍ以上２０μｍ以下である text](screenshots/collector-tab.png)

## Try the claim example

1. Open the Command Palette and choose **Heme JP Patent: Open Example**. Each run opens a fresh, unsaved copy of [dew.jppat](../examples/dew.jppat) with five claims.
2. In **Outline** (`特許請求の範囲`), choose `請求項２` and press **Shift+F12**. References include the interval `１～３` in claim 4. Hover over any explicit reference for a preview, or press **F12** to jump to its heading.
3. In `【請求項５】`, place the caret on the underlined `９` after `請求項` and press **Ctrl+.**. Read the claim excerpts and choose **引用を請求項２に変更**. Only `９` changes to `２`, the warning clears and **F12** now leads to claim 2.
4. Press **Ctrl+Z** once to restore the original text and warning. Put the caret on the number of claim 2 and run **Show Call Hierarchy** (**Shift+Alt+H**) to inspect claim 4 depending on it, then switch directions to inspect the claims it cites.
5. Delete the `９` in claim 5 and press **Ctrl+Space** after `請求項` to list claims 1 through 4. Typing `項` also opens the list. Select an entry to read its excerpt.

![VS Code editing dew.jppat in Restricted Mode after removing the number 9 in claim 5. The cursor follows 請求項, the list offers 請求項１ through 請求項４, and the selected 請求項２ shows its body excerpt](screenshots/jp-completion.png)

For your own draft, open a local `.jppat` file or choose **Japanese Patent Claims** with **Ctrl+K**, **M** in a local text file or untitled buffer. Plain text and unrelated `.uspat` files stay inactive by default, and switching back to **Plain Text** clears the draft's diagnostics.

## 明細書のサンプルを試す

コマンドパレットで **Heme JP Patent: 明細書のサンプルを開く** を選びます。架空の「検査片を備えた結露水回収板」を題材にしています。寸法は説明用の設計値で、実験データではありません。

- **範囲を見比べる**　段落【００１０】の「さらに好ましくは」にマウスを置きます。１７～２０ μm の範囲に対して、実施例２の「１８０００ｎｍ」が「18 μm」として表示されます。実施例２の「１８０００ｎｍ」の右には基本範囲の単位に換算したインレイヒント（`= 18 μm`）も表示され、**Ctrl**（macOS は **Cmd**）を押しながらクリックすると基本範囲へ移動できます。冒頭の「３０μｍ未満」に戻ると、比較例１の３０ μm が上限を含まないため範囲外だと分かります。
- **修正の影響を確認する**　「より好ましくは」の上限「２２」だけを「１９」に変更します。続く「１７μｍ以上２０μｍ以下」の警告を開くと、比較した箇所に移動できます。元に戻すと警告は消えます。
- **例示をたどる**　段落【０００７】の「例えば」にマウスを置くと、銅、アルミニウム、チタンの記載先が分かります。「銅」で **F12** を押して実施例と比較例を確認し、実施例の「銅」で **F12** を押して戻ります。**Shift+F12** で参照先も一覧できます。
- **定型文を補完する**　「さらに好ましくは」の部分を「さらに好」と打ち直し、候補を **Tab** で確定します。後ろの数値や読点は残ります。ほかに「例え」「本実施」「以下」などの書き出しや、見出しの「【発」も試せます。IME の確定後に候補が出ない場合は、コマンドパレットから **候補をトリガー** を実行します。

同じ項目名の数値、明示された材料名、隣接する範囲表現を照合します。条件の一致、実施の有無、権利範囲や補正の可否は判断しません。文脈の異なる同名の項目が混在する場合は、元の記載を確認してください。

## 日本語で試す

コマンドパレットで **Heme JP Patent: 日本の請求項のサンプルを開く** を選ぶと、練習用の未保存のコピーが開きます。番号にカーソルを置き、**F12** で見出しに移動、**Shift+F12** で引用箇所を一覧表示できます。

最後の「請求項９」の「９」で **Ctrl+.** を押し、各候補の抜粋を確認します。練習として **引用を請求項２に変更** を選ぶと、「９」だけが「２」に変わり、警告が消えます。**Ctrl+Z** を１回押すと、元の文章と警告が戻ります。候補は文書順で最大４件です。どの引用先が適切かは利用者が判断してください。

請求項の番号で **Shift+Alt+H**（呼び出し階層の表示）を押すと、請求項の従属関係をツリーでたどれます。「呼び出し元」はその請求項を引用する請求項、「呼び出し先」はその請求項が引用する請求項です。いずれも同じ草稿の中だけを調べます。請求項や明細書の見出しは折りたたむことができ、**Shift+Alt+→** で番号、引用、行、請求項の順に選択範囲を広げられます。

「特許文献１の請求項９」のように外部の文献を引用する場合は、途中で改行しても、草稿内の請求項への移動や修正候補の表示を控えます。「（取り消し）」「〔削除〕」などの表示がある請求項は補完候補から外れます。文献や状態の表記によっては判別できないことがあります。

草稿の拡張子は `.jppat` です。新規ファイルや `.txt` では **Ctrl+K**、**M** の順に押して **Japanese Patent Claims** を選びます。旧版の `heme-local.heme-patent` は警告の重複を避けるためアンインストールしてください。このツールは草稿内の番号と引用の一部を確認するもので、特許性や出願要件は判断しません。
