# Heme JP Patent

Compare numerical ranges, check explicit examples and follow claim references in Japanese patent drafts. Open a local
`.jppat` file, or use **Ctrl+K**, **M** to choose **Japanese Patent Claims**
for an untitled buffer or local text file. Plain text and `.uspat` stay inactive.

If you used the combined extension, uninstall `heme-local.heme-patent` first
to avoid duplicate providers and warnings.

## Try the specification example

Choose **Heme JP Patent: Open Specification Example** in the Command Palette. The unsaved copy opens at `さらに好ましくは`. The example compares designs for a condensation collector with a detachable inspection strip. All values are fictional. No prototypes or measurements are reported.

1. Hover over `さらに好ましくは`. Compare the stated examples with the 17 to 20 μm interval. Example 2 uses `１８０００ｎｍ` (18 μm), which also displays an inline `= 18 μm` unit-conversion hint linking back to the base range. The comparison example is outside the interval. This alone raises no warning.
2. Change the previous `２２μｍ以下` to `１９μｍ以下`. Only the inner `１７μｍ以上２０μｍ以下` is underlined. The warning points back to the preceding interval. Undo to clear it. There is no automatic numerical fix.
3. Hover over `例えば` in paragraph 0007. Choose `銅` and press **F12** to see two examples and one comparison. From an example, **F12** returns to the listing. Titanium is listed without a matching statement.
4. Replace `さらに好ましくは` with `さらに好` and choose the suggested wording. The existing `１７μｍ` remains intact. To request suggestions manually use **Trigger Suggest**. A short prefix such as `例え` also works before an existing Japanese comma.

### 明細書のサンプルを試す

コマンドパレットで **Heme JP Patent: 明細書のサンプルを開く** を選びます。架空の「検査片を備えた結露水回収板」を題材にしています。寸法は説明用の設計値で、実験データではありません。

- **範囲を見比べる**　段落【００１０】の「さらに好ましくは」にマウスを置きます。１７～２０ μm の範囲に対して、実施例２の「１８０００ｎｍ」が「18 μm」として表示されます。実施例２の「１８０００ｎｍ」の右には基本範囲の単位に換算したインレイヒント（`= 18 μm`）も表示され、**Ctrl**（macOS は **Cmd**）を押しながらクリックすると基本範囲へ移動できます。冒頭の「３０μｍ未満」に戻ると、比較例１の３０ μm が上限を含まないため範囲外だと分かります。
- **修正の影響を確認する**　「より好ましくは」の上限「２２」だけを「１９」に変更します。続く「１７μｍ以上２０μｍ以下」の警告を開くと、比較した箇所に移動できます。元に戻すと警告は消えます。
- **例示をたどる**　段落【０００７】の「例えば」にマウスを置くと、銅、アルミニウム、チタンの記載先が分かります。「銅」で **F12** を押して実施例と比較例を確認し、実施例の「銅」で **F12** を押して戻ります。**Shift+F12** で参照先も一覧できます。
- **定型文を補完する**　「さらに好ましくは」の部分を「さらに好」と打ち直し、候補を **Tab** で確定します。後ろの数値や読点は残ります。ほかに「例え」「本実施」「以下」などの書き出しや、見出しの「【発」も試せます。IME の確定後に候補が出ない場合は、コマンドパレットから **候補をトリガー** を実行します。

同じ項目名の数値、明示された材料名、隣接する範囲表現を照合します。条件の一致、実施の有無、権利範囲や補正の可否は判断しません。文脈の異なる同名の項目が混在する場合は、元の記載を確認してください。

## Try the claim example

1. Press **Ctrl+Shift+P** and choose **Heme JP Patent: Open Example**.
   It opens a fresh, unsaved copy of a synthetic draft.
2. In **Outline**, select `請求項２`. **Shift+F12** finds the reference
   within `１～３` in claim 4.
3. On the underlined `９` in the last claim, press **Ctrl+.** to see the
   Quick Fixes. Read the excerpts. For this exercise, choose
   **引用を請求項２に変更**. Only the digit changes, and the warning clears.
4. Press **F12** on the new `２` to visit its heading. Press **Ctrl+Z** once
   to restore the original text and warning.

## サンプルで試す

コマンドパレットで **Heme JP Patent: 日本の請求項のサンプルを開く** を選ぶと、
未保存のコピーが開きます。最後の「請求項９」の「９」にカーソルを置き、
**Ctrl+.** を押します。各候補の抜粋を確認し、練習として **引用を請求項２に変更**
を選ぶと、数字だけが変わり、警告が消えます。**F12** で引用先に移動できます。
**Ctrl+Z** を１回押すと、元の文章と警告が戻ります。

請求項の番号で **Shift+Alt+H** を押すと、同じ草稿内の従属関係をツリーで表示します。
請求項や明細書の見出しは折りたためます。

「請求項」と入力すると、先行する請求項の番号を補完できます。候補が表示されないときは
**Ctrl+Space** を押してください。「特許文献１の請求項９」などの外部引用や、
「（取り消し）」「〔削除〕」などの表示がある請求項は補完の対象から外れます。

草稿の拡張子は `.jppat` です。新規ファイルやテキストファイルでは、
**Ctrl+K**、**M** の順に押して **Japanese Patent Claims** を選びます。
旧版の `heme-local.heme-patent` は警告の重複を避けるためアンインストールしてください。

## Editing

```text
【請求項１】取り外し可能な受け皿を備える集露器。
【請求項２】前記受け皿が２本の案内レールを有する、請求項１に記載の集露器。
```

Hover over a number for the heading's line, excerpt and reference count.
Type `請求項` to see earlier numbers. If needed, press **Ctrl+Space**.
Both ASCII and full-width digits work. Draft messages and edit titles are
in Japanese.

**Show Call Hierarchy** (**Shift+Alt+H**) on a claim number lists the claims of
the same draft that cite it, or the claims it cites. Claims, specification
sections, examples and note blocks fold. **Expand Selection** grows from a number
to its citation or measurement, line, claim or section, and draft. When a stated
example or comparison measurement uses a different compatible length unit from
its governing base range, an inline unit-conversion hint appears beside the
value with a clickable link to the base range.

Quick Fixes can offer up to four earlier headings for a single missing number.
They preserve its digit width and leave the choice to you. Ambiguous headings,
ranges, lists and deletion markers can suppress edits. Completion skips claims
marked with labels such as `（取り消し）` or `〔削除〕`.

Each open document is independent. Recognized external citations such as
`特許文献１の請求項９又は請求項１０` stay out of local checks and suggestions,
even across consecutive lines. Unfamiliar sources and intervening prose can
make the scope ambiguous.

The bundled Linux x64 or Apple silicon macOS server runs locally over standard I/O, including in
Restricted Mode. It has no file or network access. The extension accepts no
workspace command and downloads nothing at runtime. Check **Language Status**
to see if the server is running.

This experimental tool checks limited structural patterns. It gives no legal
advice and makes no assessment of validity or filing requirements. See the
[project guide](https://github.com/Ameyanagi/heme-jp-patent-lsp) for syntax,
limits and build instructions.
