# Specification and numeric ranges

Heme JP Patent scans specification sections for adjacent preferred numeric ranges, compatible physical units, explicit example measurements and `例えば` material listings. Recognition is intentionally conservative and never judges test conditions, disclosure or patentability.

```text
【００１０】
　膜厚は１０μｍ以上３０μｍ未満である。好ましくは１２μｍ以上２５μｍ以下、
　より好ましくは１５μｍ以上２２μｍ以下、さらに好ましくは１７μｍ以上２０μｍ以下である。
```

## Preferred range tiers

The measurement scanner matches a governing base range followed by adjacent `好ましくは`, `より好ましくは` and `さらに好ましくは` tiers for the same named property.

- **Exact bounds.** Open bounds (`未満`, `超`) and closed bounds (`以上`, `以下`) are compared directly. In [collector.jppat](../examples/collector.jppat), comparison example 1 (`３０μｍ`) falls outside `１０μｍ以上３０μｍ未満` because the upper bound is open.
- **Narrowing warnings (`preference-range`).** An inner tier must stay within the preceding interval. If you change `２２μｍ以下` to `１９μｍ以下` before `１７μｍ以上２０μｍ以下`, only the inner range is underlined, with a related location pointing back to the preceding interval. There is no automatic numerical Quick Fix.
- **Uncertain or reversed bounds.** A bare wave dash (`～`) leaves endpoint inclusion uncertain. Reversed or empty intervals are flagged as `empty-measure-range`.

## Exact unit conversions

The scanner supports decimal values with `nm`, `μm`, `mm`, percentages (`%`, `質量%`, `mol%`) and Celsius (`℃`), comparing compatible length units with exact arithmetic rather than floating-point approximation.

- Approximation, rounding, scientific notation and grouped digits are outside this grammar.
- A measurement hover compares the selected range against other ranges, claim bounds and stated examples for the same property name, converting compatible units into the range's unit.
- Because matching relies on the property name alone, always verify the original wording if identically named measurements appear in different technical contexts.

## Unit-conversion inlay hints

When a stated example or comparison value uses a different compatible length unit than its unique governing base range, the server emits an inline conversion hint right after the value.

```text
【実施例２】
【００１３】
　金属はアルミニウムである。膜厚は１８０００ｎｍである。
```

Against the `１０μｍ以上３０μｍ未満` base range in paragraph `【００１０】`, `１８０００ｎｍ` receives:

- **Inline label:** `= 18 μm` with left padding immediately after `１８０００ｎｍ`.
- **Japanese tooltip:** identifies the property name, base range text, line number and containment status (for example, `膜厚の基本範囲（１０μｍ以上３０μｍ未満・33行目）の単位に換算（範囲内）`).
- **Clickable link:** the label part carries the base range's `Location`, so **Ctrl+click** (**Cmd+click** on macOS) in VS Code jumps to paragraph `【００１０】`.

To stay quiet and fast, inlay hints follow strict rules:

- Only entries touching the editor's requested viewport range are returned.
- If a property has multiple tier-0 description base ranges in the same draft, the governing base is ambiguous and no conversion hint is emitted.
- Same-unit values, ranges and claim references produce no inlay hints.

## Material listings with `例えば`

The listing scanner links category-and-value enumerations such as `金属としては、例えば、銅、アルミニウム及びチタンが挙げられる。` to explicit statements such as `金属は銅である。`.

- **Hover on `例えば`.** Summarizes each listed material and where it appears across examples and comparisons, including listed items with no stated example (such as `チタン` in [collector.jppat](../examples/collector.jppat)).
- **Two-way navigation.** Press **F12** on a material in the `例えば` list to jump to its stated examples and comparisons, or press **F12** on a material in an example to jump back to the listing. **Shift+F12** lists every occurrence.
- **Document Highlights.** Highlighting a listed material marks the `例えば` listing site as `.Write` and its example or comparison statements as `.Read`.

A matching material name alone cannot establish identical test conditions, disclosure, feasibility or legal support.

## Prose and heading completion

Specification completion suggests standard Japanese drafting expressions and section headings without overwriting following numbers or punctuation.

- **Triggers.** Typing short prefixes such as `さらに好`, `例え`, `本実施`, `以下` or a heading prefix such as `【発` opens suggestions (server trigger characters: `項`, `ま`, `ら`, `好`, `え`, `挙`, `発`, `明`, `下`, `実`).
- **Preserves trailing text.** Accepting `さらに好ましくは` from `さらに好` immediately before `１７μｍ以上２０μｍ以下である。` replaces only the prefix.
- **Manual trigger after IME.** If an editor suppresses automatic suggestions right after IME composition commits, invoke **Trigger Suggest** from the Command Palette.
- **Conservative scope.** Prose completion looks back at most 512 lines and 128 KiB to confirm a recognized specification section. It never fills in measurements or asserts that any test was performed.

## Indexing limits

To keep analysis bounded on large drafts, the specification scanners enforce independent limits per document:

| Scanner | Limit | Behavior above limit |
| --- | --- | --- |
| Measurement entries | 4,096 | Measurement index withheld independently for that document |
| Material listing entries | 4,096 | Listing index withheld independently for that document |
| Alternatives per `例えば` list | 24 | The whole list is skipped, so no partial summary appears |
| Hover comparison entries | 16 | Hover points to Find All References for the rest |
| Range narrowing warnings | 32 | No further range warnings are added to that draft |
| Prose section lookback | 512 lines / 128 KiB | Prose completion stays inactive if no section marker is in range |
