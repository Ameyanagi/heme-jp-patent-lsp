import { statSync } from "node:fs"
import { posix } from "node:path"
import GithubSlugger from "github-slugger"
import hljs from "highlight.js/lib/core"
import bash from "highlight.js/lib/languages/bash"
import json from "highlight.js/lib/languages/json"
import MarkdownIt from "markdown-it"
import { base, escape, hasJapanese, icon, pngSize, read, repository, url } from "./site.mjs"

const md = new MarkdownIt({ html: false })
hljs.registerLanguage("bash", bash)
hljs.registerLanguage("json", json)
hljs.registerLanguage("blood", h => ({
  keywords: {
    keyword: "namespace pub priv struct enum fn let mut move view from match needs fails fail try catch return if else for in loop while break continue test assert is as const type",
    type: "str bool u8 u16 u32 u64 i8 i16 i32 i64 f32 f64",
    literal: "true false",
  },
  contains: [
    h.C_LINE_COMMENT_MODE, h.C_BLOCK_COMMENT_MODE,
    { className: "string", begin: /r#"/, end: /"#/ },
    h.QUOTE_STRING_MODE, h.APOS_STRING_MODE, h.C_NUMBER_MODE,
    { className: "meta", match: /@\w+/ },
    { className: "type", match: /\b[A-Z]\w*/ },
    { className: "title", match: /\b[a-z_]\w*(?=\()/ },
  ],
}))

const rules = md.renderer.rules
const lang = text => hasJapanese(text) ? ' lang="ja"' : ""
rules.code_inline = (tokens, i) => `<code${lang(tokens[i].content)}>${escape(tokens[i].content)}</code>`
rules.table_open = (tokens, i) =>
  `<div class="table-scroll" tabindex="0" role="group" aria-labelledby="${escape(tokens[i].meta.heading)}"><table>`
rules.table_close = () => "</table></div>"
rules.fence = (tokens, i) => {
  const { info, content } = tokens[i]
  const syntax = info.trim() || "text"
  const label = { sh: "Shell", bash: "Shell", blood: "Blood", json: "JSON", text: "Text" }[syntax]
  if (!label) throw new Error(`Unknown code block language: ${syntax}`)
  const code = syntax === "text" ? escape(content) : hljs.highlight(content, { language: syntax }).value
  return `<div class="example"><div class="code-bar"><span>${label}</span>
    <button type="button" class="copy" aria-label="Copy code">${icon("copy")}<span aria-live="polite">Copy</span></button>
    </div><pre tabindex="0"><code class="language-${syntax}"${lang(content)}>${code}</code></pre></div>\n`
}

function resolve(href, { page, routes }) {
  if (/^(https?:|mailto:)/i.test(href)) return href
  const [relative, hash] = href.split("#", 2)
  const target = relative ? posix.join(posix.dirname(page.source), decodeURIComponent(relative)) : page.source
  if (target.startsWith("../") || posix.isAbsolute(relative)) {
    throw new Error(`Link outside repository in ${page.source}: ${href}`)
  }
  const fragment = hash ? "#" + hash : ""
  if (target === "README.md") return url("") + fragment
  if (routes.has(target)) return url(routes.get(target)) + fragment
  if (/^docs\/screenshots\/[\w-]+\.png$/.test(target)) return base + target.slice(5)
  const kind = statSync(target).isDirectory() ? "tree" : "blob"
  return `${repository}/${kind}/main/${target}${fragment}`
}

rules.link_open = (tokens, i, options, env, renderer) => {
  const token = tokens[i]
  token.attrSet("href", resolve(token.attrGet("href"), env))
  return renderer.renderToken(tokens, i, options)
}

rules.image = (tokens, i, options, env) => {
  const src = resolve(tokens[i].attrGet("src"), env)
  if (!src.startsWith(base + "screenshots/")) throw new Error(`Unexpected image: ${src}`)
  const path = src.slice(base.length)
  const { width, height } = pngSize("docs/" + path)
  const alt = escape(plain(tokens[i]))
  if (!alt) throw new Error(`Missing alt text: ${path}`)
  const html = `<a class="screenshot" href="${src}" data-enlarge>
    <img src="${src}" alt="${alt}" width="${width}" height="${height}" loading="lazy">
    <span>${icon("expand")}<span class="sr-only">Enlarge screenshot</span></span></a>`
  env.page.screenshots.push({ path, html })
  return html
}

rules.heading_close = (tokens, i, options, env, renderer) => {
  const token = tokens[i - 2]
  const link = token.tag === "h1" ? "" :
    `<a class="permalink" href="#${escape(token.attrGet("id"))}" aria-label="Link to ${escape(plain(tokens[i - 1]))}">${icon("link")}</a>`
  return link + renderer.renderToken(tokens, i, options)
}

function plain(token) {
  return token.children.map(t => t.type.endsWith("break") ? " " : t.content).join("").trim()
}

// Judge a block by its prose. English sentences here quote a lot of Japanese code.
function isJapanese(token) {
  const prose = token.children.filter(t => t.type === "text").map(t => t.content).join("")
  const count = pattern => prose.match(pattern)?.length ?? 0
  return count(/[\p{sc=Hira}\p{sc=Kana}\p{sc=Han}]/gu) > count(/\p{sc=Latin}/gu)
}

function parse(page, source) {
  const slugger = new GithubSlugger()
  const tokens = md.parse(source, {})
  const headings = []
  let section
  let description
  for (const [i, token] of tokens.entries()) {
    if (token.type === "inline" && isJapanese(token)) {
      // Markdown hides the paragraph of a compact list item.
      tokens[i - 1].hidden ? tokens[i - 2].attrSet("lang", "ja") : tokens[i - 1].attrSet("lang", "ja")
    }
    if (token.type === "heading_open") {
      const title = plain(tokens[i + 1])
      section = { title, id: slugger.slug(title), level: Number(token.tag[1]), text: [],
        lang: isJapanese(tokens[i + 1]) ? "ja" : undefined }
      headings.push(section)
      token.attrSet("id", section.id)
    } else if (token.type === "inline" && tokens[i - 1].type !== "heading_open") {
      const text = plain(token)
      if (!text && tokens[i - 1].type === "th_open") {
        throw new Error(`Empty table heading in ${page.source} under "${section.title}"`)
      }
      if (tokens[i - 1].type === "paragraph_open") description ??= text
      section?.text.push(text)
    } else if (token.type === "table_open") {
      token.meta = { heading: section.id }
    } else if (token.type === "fence") {
      section?.text.push(token.content)
    }
  }
  if (headings[0]?.level !== 1 || headings.slice(1).some(h => h.level === 1)) {
    throw new Error(`Expected one title in ${page.source}`)
  }
  return { ...page, title: headings[0].title, description, headings, tokens, screenshots: [] }
}

export function guides(pages) {
  const docs = pages.filter(p => p.slug).map(p => parse(p, read(p.source)))
  const routes = new Map(docs.map(p => [p.source, p.slug]))
  for (const page of docs) {
    page.html = md.renderer.render(page.tokens, md.options, { page, routes })
  }
  return docs
}
