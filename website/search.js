// Rank page names and section titles above incidental mentions in examples.
// Normalize with NFKC so full-width and half-width Japanese/ASCII queries match identically.
const normalize = value => value.normalize("NFKC").toLowerCase()
const compact = value => normalize(value).replace(/[\s_-]+/g, "")

// NFKC turns ℃ into °C. Keep the degree sign so it does not match every “c”.
export const tokenize = value => (normalize(value).match(/[\p{L}\p{N}_./°-]+/gu) ?? [])
  .filter(term => /[\p{L}\p{N}]/u.test(term))

export function search(index, query) {
  const phrase = normalize(query).trim()
  if (!phrase) return index.filter(item => !item.href.includes("#")).slice(1, 7)
  const terms = tokenize(phrase)
  if (!terms.length) return []
  const symbol = compact(phrase).replace(/^heme\./, "")
  const matches = []
  for (const entry of index) {
    const title = normalize(entry.title)
    const label = normalize(entry.label)
    const text = normalize(entry.text)
    const guide = entry.href.split("#")[0].split("/").at(-2).replaceAll("-", "")
    if (!entry.href.includes("#") && (symbol === guide || symbol === compact(label))) {
      matches.push({ score: 100, entry })
      continue
    }
    const titleCompact = compact(title)
    const labelCompact = compact(label)
    let score = title === phrase || label === phrase ? 24 : 0
    if (title.includes(phrase) || (symbol.length > 2 && titleCompact.includes(symbol))) score += 12
    if (label.includes(phrase) || (symbol.length > 2 && labelCompact.includes(symbol))) score += 8
    if (!entry.href.includes("#")) score += 4
    for (const term of terms) {
      const termCompact = compact(term)
      if (title.includes(term) || (termCompact.length > 2 && titleCompact.includes(termCompact))) score += 6
      else if (label.includes(term) || (termCompact.length > 2 && labelCompact.includes(termCompact))) score += 4
      else if (text.includes(term)) score += 1
      else { score = 0; break }
    }
    // Prefer missing-claim to a page that mentions both words separately.
    if (score && terms.length > 1 && compact(text).includes(symbol)) score += 3
    if (score) matches.push({ score, entry })
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 20).map(m => m.entry)
}
