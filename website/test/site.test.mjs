import assert from "node:assert/strict"
import { readFileSync, statSync } from "node:fs"
import test from "node:test"
import { parse } from "parse5"
import { pages } from "../navigation.mjs"
import { search } from "../search.js"
import { base, hemeDocs, origin, read, root, siblings, url } from "../site.mjs"

function* elements(node) {
  if (node.tagName) yield { name: node.tagName, ...Object.fromEntries(node.attrs.map(a => [a.name, a.value])) }
  for (const child of node.childNodes ?? []) yield* elements(child)
}

const index = JSON.parse(read("dist/site/search.json"))
const pagePaths = [...pages.map(p => url(p.slug)), base + "404.html"]
const html = path => read("dist/site/" + path.slice(base.length) + (path.endsWith("/") ? "index.html" : ""))

const targets = new Map(pagePaths.map(path => {
  const errors = []
  const all = [...elements(parse(html(path), { onParseError: error => errors.push(error.code) }))]
  const ids = new Set(all.filter(e => e.id).map(e => e.id))
  return [path, { ids, all, errors }]
}))

test("every document parses, with a unique title heading and addressable sections", () => {
  for (const [path, { ids, all, errors }] of targets) {
    assert.deepEqual(errors, [], path)
    assert.equal(all.filter(e => e.name === "h1").length, 1, path)
    assert.equal(all.filter(e => e.id).length, ids.size, `Duplicate id on ${path}`)
    const canonical = all.find(e => e.rel === "canonical")?.href
    const shared = all.find(e => e.property === "og:url")?.content
    assert.equal(canonical, path.endsWith("404.html") ? undefined : origin + path)
    assert.equal(shared, canonical)
  }
})

test("links, navigation, search results and assets resolve under the project path", () => {
  const failures = new Set()
  const check = (path, ref) => {
    if (/^https?:\/\//i.test(ref) && !ref.startsWith(origin + base)) return
    const address = new URL(ref, origin + path)
    if (address.origin !== origin) return
    const { pathname, hash } = address
    if (!pathname.startsWith(base)) failures.add(`${path} escapes site: ${ref}`)
    else if (targets.has(pathname)) {
      const id = decodeURIComponent(hash.slice(1))
      if (id && !targets.get(pathname).ids.has(id)) failures.add(`${path}: ${ref}`)
    } else {
      try {
        const asset = statSync(root + "/dist/site/" + pathname.slice(base.length))
        if (!asset.isFile() || asset.size < 1) failures.add(ref)
      } catch {
        failures.add(`${path}: ${ref}`)
      }
    }
  }
  for (const [path, { all, ids }] of targets) {
    for (const element of all) {
      for (const attr of ["href", "src"]) if (attr in element) check(path, element[attr])
      for (const attr of ["aria-controls", "aria-labelledby"]) {
        if (attr in element) assert.ok(ids.has(element[attr]), `Missing ${element[attr]} in ${path}`)
      }
    }
  }
  for (const result of index) check(base, result.href)
  assert.deepEqual([...failures], [])
  const addresses = new Set(index.map(s => s.href))
  for (const p of pages) {
    assert.ok(addresses.has(url(p.slug)), p.slug)
    assert.ok(read("dist/site/sitemap.xml").includes(`<loc>${origin}${url(p.slug)}</loc>`))
  }
  const homeLinks = new Set(targets.get(base).all.filter(e => e.name === "a").map(e => e.href))
  assert.ok(homeLinks.has(hemeDocs), "Missing Heme docs link")
  for (const [, href] of siblings) assert.ok(homeLinks.has(href), `Missing ecosystem link ${href}`)
})

test("VS Code images are original PNGs with accurate dimensions and useful alt text", () => {
  for (const [path, count] of [[base, 3], [url("getting-started"), 3]]) {
    const images = targets.get(path).all.filter(e => e.name === "img" && e.src?.endsWith(".png"))
    assert.equal(new Set(images.map(e => e.src)).size, count)
    for (const { src, alt, width, height } of images) {
      const name = src.slice(base.length)
      const file = readFileSync(root + "/dist/site/" + name)
      assert.ok(file.equals(readFileSync(root + "/docs/" + name)))
      assert.equal(file.toString("ascii", 1, 4), "PNG")
      assert.equal(file.readUInt32BE(16), Number(width))
      assert.equal(file.readUInt32BE(20), Number(height))
      assert.ok(alt.length > 30, src)
    }
  }
})

test("Japanese blocks carry a language tag inside the English guides", () => {
  const { all } = targets.get(url("getting-started"))
  for (const id of ["日本語で試す", "明細書のサンプルを試す"]) {
    assert.equal(all.find(e => e.id === id).lang, "ja")
    assert.ok(all.some(e => e.name === "a" && e.lang === "ja" && e.href === "#" + id))
  }
  assert.ok(all.filter(e => e.name === "p" && e.lang === "ja").length >= 5)
  assert.equal(all.filter(e => e.name === "li" && e.lang === "ja").length, 4)
  assert.equal(all.find(e => e.id === "try-the-claim-example").lang, undefined)
})

test("claims guide names every diagnostic code the server can publish", () => {
  const source = ["src/diagnostics.blood", "src/measure_review.blood"].map(read).join("\n")
  const codes = [...source.matchAll(/issue\([^"]*"([a-z]+(?:-[a-z]+)+)"/g)].map(m => m[1])
    .filter(code => code !== "heme-jp-patent")
  assert.equal(new Set(codes).size, 9)
  for (const code of codes) assert.ok(read("docs/claims.md").includes("| `" + code + "` |"), code)
})

test("self-hosted fonts and licenses are emitted alongside the site", () => {
  for (const file of ["geist.woff2", "geist-LICENSE.txt", "geist-mono.woff2", "geist-mono-LICENSE.txt"]) {
    assert.ok(statSync(root + "/dist/site/" + file).size > 0, file)
    if (file.endsWith(".txt")) assert.match(read("dist/site/" + file), /SIL Open Font License, Version 1\.1/)
  }
})

test("search handles both English and Japanese queries cleanly", () => {
  for (const [query, slug] of [
    ["inlay", "specification"],
    ["inlay hints", "specification"],
    ["quickfix", "claims"],
    ["quick fix", "claims"],
    ["missing-claim", "claims"],
    ["call hierarchy", "features"],
    ["LocationLink", "features"],
    ["heme-patent-jp", "protocol"],
    ["Server.checked", "protocol"],
    ["さらに好ましくは", "specification"],
    ["１８０００ｎｍ", "specification"],
    ["18000nm", "specification"],
    ["例えば", "specification"],
    ["請求項", "claims"],
    ["請求項1", "claims"],
    ["引用番号の変更", "claims"],
    ["特許請求の範囲", "claims"],
    ["日本語で試す", "getting-started"],
    ["℃", "specification"],
    ["preference-range", "claims"],
    ["ｉｎｌａｙ", "specification"],
  ]) {
    const results = search(index, query)
    assert.ok(results.length > 0, `Expected search results for "${query}"`)
    assert.ok(results.some(r => r.href.startsWith(url(slug))), `Expected "${query}" to match ${slug}, got ${results.map(r => r.href)}`)
  }
  assert.equal(search(index, "quickfix")[0]?.href.startsWith(url("claims")), true)
  assert.equal(search(index, "inlay hints")[0]?.href.startsWith(url("specification")), true)
  assert.equal(search(index, "LocationLink")[0]?.href.startsWith(url("features")), true)
  assert.deepEqual(search(index, "doesNotExistInJpPatent"), [])
  assert.deepEqual(search(index, "存在しない検索語テスト"), [])
  assert.equal(search(index, "missing claim")[0].href, url("claims") + "#diagnostics")
  // The degree sign stays part of the term, so ℃ does not match every “c”.
  assert.ok(search(index, "℃").length < 5)
  // Only an empty query lists suggestions. Punctuation alone has no results.
  assert.equal(search(index, "　").length, 5)
  for (const query of ["【】", "～", "-", "。"]) assert.deepEqual(search(index, query), [], query)
})
