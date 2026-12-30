# Heme JP Patent

Follow numbered references in Japanese patent claim drafts. Open a local
`.jppat` file, or use **Ctrl+K**, **M** to choose **Japanese Patent Claims**
for an untitled buffer or local text file. Plain text and `.uspat` stay inactive.

If you used the combined extension, uninstall `heme-local.heme-patent` first
to avoid duplicate providers and warnings.

## Try the example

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

Quick Fixes can offer up to four earlier headings for a single missing number.
They preserve its digit width and leave the choice to you. Ambiguous headings,
ranges, lists and deletion markers can suppress edits. Completion skips claims
marked with labels such as `（取り消し）` or `〔削除〕`.

Each open document is independent. Recognized external citations such as
`特許文献１の請求項９又は請求項１０` stay out of local checks and suggestions,
even across consecutive lines. Unfamiliar sources and intervening prose can
make the scope ambiguous.

The bundled Linux x64 server runs locally over standard I/O, including in
Restricted Mode. It has no file or network access. The extension accepts no
workspace command and downloads nothing at runtime. Check **Language Status**
to see if the server is running.

This experimental tool checks limited structural patterns. It gives no legal
advice and makes no assessment of validity or filing requirements. See the
[project guide](https://github.com/Ameyanagi/heme-jp-patent-lsp) for syntax,
limits and build instructions.
