# Claims, citations and Quick Fixes

Heme JP Patent parses Japanese claim headings, explicit citations, intervals and status markers inside a single plain-text draft. It warns about broken or invalid local references and offers reviewable, non-automatic Quick Fixes.

```text
【書類名】特許請求の範囲
【請求項１】取り外し可能な受け皿を備える集露器。
【請求項２】前記受け皿が２本の案内レールを有する、請求項１に記載の集露器。
```

## Headings and sections

- **Claim headings.** Use `【請求項１】` or `【請求項1】`. Bodies may span multiple lines and include multilingual prose or numbered character placeholders such as `【外１】`. A heading may follow another body or a section marker on the same line.
- **Section markers.** Markers such as `【書類名】特許請求の範囲`, `【特許請求の範囲】` or `特許請求の範囲` exclude an earlier preamble or specification from claim parsing. Without a marker, the server treats the text as a standalone claim extract. A new document label such as `【書類名】図面` or `【書類名】要約書` ends the claim section.
- **Numbers.** Positive claim IDs have up to six decimal digits. ASCII (`1`) and full-width (`１`) digits share an identity. Kanji numerals such as `請求項一` are outside this grammar. Figures, component labels and ordinary quantities do not start links.
- **Editor notes.** Use `//` at line start or after whitespace, or a leading `#` after optional indentation unless followed by a digit. Comments and the `.jppat` extension are editor conventions.

## Lists, intervals and quantities

The citation scanner handles common Japanese multi-claim forms and line wraps:

- **Lists and conjunctions.** Forms such as `請求項１、２、又は３`, `請求項１及び／又は２・３` and `請求項１から請求項３まで、又は９` are linked entry by entry.
- **Intervals.** Ranges such as `請求項１～３のいずれか１項` also accept `乃至`, `ないし`, several Unicode dashes and tildes, and `ー` directly between digits.
- **Line wrapping.** A line can wrap before a number after a keyword, separator or operator, and a comma may wrap before `又は` or another conjunction. A blank line, comment or new heading ends a pending citation.
- **Quantity disambiguation.** In `請求項１および２０～３０℃で加熱する`, only `１` is treated as a claim reference. The scanner also checks the next line when a bare interval wraps after `～` or another range operator. Unusual units, other wrap points or a new phrase after an interval can confuse this check.

## External citations and status labels

- **External sources.** Recognized prefixes include `特許文献１の`, `特開平１０－１２３４５６号公報の`, `ＷＯ２０２０／１２３４５６の` and `親出願の`. References tied to an external source stay out of local navigation, diagnostics, completion and Quick Fixes—even when wrapped across lines or spanning a list/range such as `特許文献１の請求項９又は請求項１０`. A new sentence, blank line, comment or heading ends the external context. There is no publication lookup.
- **Status labels.** Short markers at the start of a claim body or continuation line—such as `（取り消し）`, `〔削除〕`, `（本項削除）` and `（撤回）`—or a standalone `【削除】` after a claim flag the claim for editing safeguards. Marked headings are skipped in claim completion, and completion stays off inside a marked claim. Status recognition is purely textual and does not determine legal amendment status.

## Diagnostics

Each citation entry produces at most one warning. Up to 100 claim warnings are reported per draft, followed by a summary notice if more exist. [Specification checks](specification.md#preferred-range-tiers) can add up to 32 range warnings.

| Diagnostic code | Meaning |
| --- | --- |
| `missing-claim` | A target has no heading in this draft. A range reports its first absent number. |
| `duplicate-claim` | A later heading reuses an existing claim number. A related location links to the first heading. |
| `repeated-reference` | A printed number repeats in separate entries of the same citation list. |
| `self-reference` | A claim cites itself directly or inside an interval. |
| `reversed-range` | The first endpoint of a range exceeds the last endpoint. |
| `preference-range` | A preferred numeric range reaches outside the preceding interval. |
| `empty-measure-range` | The bounds of a numeric range are reversed or leave no possible value. |
| `draft-limit` | Information. The draft exceeds 4,096 claim headings or 16,384 citation entries, so claim analysis stopped. |
| `warning-limit` | Information. Only the first 100 claim warnings are shown. |

Forward references can resolve without warning, and numbering gaps alone stay quiet. Overlapping intervals only trigger `repeated-reference` when a printed endpoint repeats. When a `missing-claim` warning is already visible at the caret, duplicate hover text for that same missing number is suppressed.

## Quick Fixes and Change Annotations

Quick Fixes (`quickfix`) appear on a visible `missing-claim` warning for a single explicit reference number. Select its digits exactly, or place the caret on or immediately after them, and press **Ctrl+.**.

- **Reviewable choices.** Up to four eligible earlier headings appear in document order with short distinguishing excerpts (for example, `引用を請求項２に変更 — 前記傾斜板が１．５ｍｍ間隔のリブを有する、請求項…`). If more eligible headings exist, the fourth entry notes how many were omitted (`（ほかＮ件省略）`).
- **No automatic preference.** Every action sets `is_preferred: false`; the author chooses the intended target.
- **Width-preserving single edit.** The versioned edit replaces only the cited digits, preserving full-width or half-width digits and leaving the rest of the draft untouched. One **Ctrl+Z** restores both the original digits and the warning.
- **Japanese Change Annotation.** Clients advertising change annotation support receive a non-confirming annotation labeled `引用番号の変更` with a description naming the old and new claim numbers (for example, `請求項９を請求項２に変更。引用先は原文で確認してください。`). Clients without annotation support receive the plain edit.

### Conservative safeguards

Quick Fixes are intentionally withheld whenever the citation context could be ambiguous:

- Any claim in the draft carries a recognized deletion or amendment status label, or the claim set has duplicate headings, an unfinished heading, or hits the indexing limit.
- The citation is part of a list or interval, wraps ambiguously (a line wrap is only allowed immediately before `に記載` or `で規定`), has a possible publication identifier, leading zeroes or mixed-width digits.
- An eligible target must appear earlier in the document with a lower number, a clean single-line excerpt (no control characters, bidi controls or editor icon syntax), and either no dependencies or a single resolved chain of earlier references.
