# Navigation, structure and editor features

Beyond diagnostics and completion, Heme JP Patent implements LSP navigation, semantic highlights, claim call hierarchy, folding, selection expansion, escaped Markdown hover and document outlines—all scoped strictly to the active draft.

## Claim Dependency Call Hierarchy

Place the caret on a claim number (either in a heading or a citation) and run **Show Call Hierarchy** (**Shift+Alt+H**) to inspect claim dependencies within the same draft.

- **Incoming calls (`呼び出し元`).** Lists every claim in the draft that cites the selected claim, together with the exact citation ranges (including intervals that imply it).
- **Outgoing calls (`呼び出し先`).** Lists every claim cited by the selected claim, along with exact citation spans. Self-citations are included; missing targets and external publication citations are omitted.
- **Duplicate and marked claims.** Repeated headings appear separately. A claim carrying a text label such as `（削除）` remains in the tree without a deprecation tag, because the label is only a text pattern.
- **Live verification on expansion.** Each `HierarchyItem` stores a `ClaimKey` carrying the claim number and document version. When expanding incoming or outgoing calls, the server re-checks the current live draft: it returns nothing if the draft closed, the claim number disappeared, or a repeated claim number changed version. Reopen the hierarchy after major edits.
- **Fair call-site budget (`MAX_CALL_SITES = 16,384`).** Outgoing calls iterate headings rather than expanding huge numeric intervals such as `１～９９９９９９`, and allocate spans in two passes: every cited claim receives its first citation span before additional repeated spans consume the remaining budget up to 16,384 call sites per reply.

The tree reflects printed citations only and does not evaluate legal dependency.

## Go to Definition with `LocationLink`

Pressing **F12** returns `LocationLink` targets that pair an `originSelectionRange` (the clicked token) with both the full `targetRange` and the focused `targetSelectionRange`:

- **Claim references** link to the full claim block (`targetRange`) while highlighting the claim heading number (`targetSelectionRange`). Duplicate claim numbers return every matching heading.
- **Measurements** link between nested ranges, claim bounds and example statements.
- **Material listings** jump from a `例えば` listing entry to matching example and comparison statements, and back again from an example to its `例えば` listing.

Editors that do not advertise `LocationLink` support automatically receive standard `Location` targets through Heme.

## Semantic Document Highlights

Placing the caret on a claim number, measurement or listed material highlights all related sites in the active draft with semantic `.Write` and `.Read` kinds:

| Construct | Marked as `.Write` | Marked as `.Read` |
| --- | --- | --- |
| Claim number | Matching `【請求項Ｎ】` heading(s) | Explicit citations and intervals implying that claim |
| Measurement | Governing tier-0 description base range | Preferred tiers (`好ましくは` etc.), claim bounds and example values |
| `例えば` material | Listing site inside `例えば` | Explicit statements in examples and comparisons |

**Find All References** (**Shift+F12**) selects the printed digits for an explicit endpoint and the entire interval span for an implied middle claim number.

## Escaped Markdown hover

Hovering over a claim number shows its heading line number, total citation count and first nonempty body line (and warns if duplicate headings share that number).

- Editors that prefer Markdown receive formatted Markdown (`**請求項２**（8行目・引用1件）`); plain-text editors receive plain text.
- Draft body previews pass through `escape_markdown`, which escapes Markdown metacharacters, HTML brackets, autolinks (`://`, `www.`, `@`), ordered-list markers, leading whitespace and line breaks so untrusted draft text cannot alter hover rendering.
- Hovering over a missing claim number is suppressed whenever the identical `missing-claim` diagnostic is already visible at that position.

## Folding and Selection Ranges

### Folding Ranges

Heme JP Patent folds structural regions while keeping each heading's opening line visible:

- **Supported regions.** Document labels, principal application sections, specification headings (including both current forms and older forms containing `【発明の詳細な説明】`), individual claims, numbered examples (`【実施例１】`, `【比較例１】`) and blocks of at least two consecutive note lines (tagged `.Comment` when supported).
- **Non-folding labels.** Paragraph numbers (`【０００１】`) and figure labels (`【図１】`) do not fold. Unfamiliar headings nest inside their enclosing principal section.
- **Shared-line boundaries.** When another heading starts on the same physical line where a claim or section ends, folding stops before that heading (or on the previous line when the client sets `lineFoldingOnly`).
- **Priority under editor limits.** When an editor caps the number of folds, principal sections come first, followed by claims, detail sections and note blocks.

### Selection Ranges (`Expand Selection`)

Repeatedly invoking **Expand Selection** (**Shift+Alt+→**) widens the selection step by step along document structure:

1. Claim number or numeric token (including decimal points).
2. Citation span (with `請求項`), bracketed label (`【請求項１】`, `【実施例１】`), measurement expression or `例えば` material group.
3. Trimmed line text (excluding trailing notes unless the caret is inside the note).
4. Enclosing note block or full claim block.
5. Enclosing specification sections from innermost to outermost.
6. Entire draft.

## Outline and claim completion

- **Outline (`特許請求の範囲`).** Document symbols list claims only, labeled `特許請求の範囲` in editors that support symbol labels.
- **Claim completion.** Typing `請求項` in a claim body offers earlier, unambiguous claim headings. It skips headings carrying deletion/amendment status labels and stays off inside a marked claim. Completion defaults to full-width digits after `請求項`, preserves a mixed-width prefix, follows the width of the last typed digit and replaces only the existing number.
