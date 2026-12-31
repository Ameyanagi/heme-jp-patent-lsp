import { base, escape, hemeDocs, icon, origin, pngSize, read, repository, siblings, tagJapanese, url } from "./site.mjs"
import { groups, pages } from "./navigation.mjs"

const version = JSON.parse(read("editors/vscode/package.json")).version
const blood = read("package.blood").match(/toolchain:\s*"([^"]+)"/)[1]
const hemeRev = read("package.blood").match(/rev:\s*"([0-9a-f]+)/)[1].slice(0, 7)
const preview = pngSize("docs/screenshots/jp-completion.png")
const brand = `<a href="${base}" class="brand" aria-label="Heme JP Patent home">
  <img src="${base}mark.svg" width="35" height="35" alt="">Heme JP Patent</a>`

function header({ group }) {
  const active = group === "Runtime" ? "protocol" : group === "Drafting guides" ? "specification" : group ? "" : null
  const link = (to, text) => `<a href="${url(to)}"${active === to ? ' class="active"' : ""}>${text}</a>`
  return `<header class="site-header"><div class="bar">
    <button class="menu-toggle" aria-label="Open navigation" aria-haspopup="dialog">${icon("menu")}</button>
    ${brand}
    <nav aria-label="Main">${link("", "Documentation")}${link("specification", "Guides")}${link("protocol", "Protocol")}</nav>
    <button class="search-button" aria-keyshortcuts="Control+k Meta+k /" aria-haspopup="dialog">
      ${icon("search")}<span>Search docs</span><kbd>Ctrl K</kbd>
    </button>
    <a class="source" href="${repository}">GitHub ${icon("external")}</a>
    <button class="theme" aria-label="Switch color theme">${icon("moon")}${icon("sun")}</button>
  </div></header>`
}

function navigation(page) {
  return `<nav id="guides" aria-label="Documentation">
    ${groups.map(([group, entries]) => `<details ${[groups[0][0], groups[1][0], page.group].includes(group) ? "open" : ""}>
      <summary>${group}${icon("chevron")}</summary>
      ${Object.entries(entries).map(([slug, label]) =>
        `<a href="${url(slug)}"${page.slug === slug ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
    </details>`).join("")}
    <a class="nav-repo" href="${hemeDocs}">Heme framework docs ${icon("external")}</a>
    <a class="nav-repo nav-repo-plain" href="${repository}">GitHub repository ${icon("external")}</a>
  </nav>`
}

const dialogs = `<dialog id="mobile-nav" aria-label="Guide navigation">
  <div class="dialog-bar">${brand}<button data-close aria-label="Close navigation">${icon("close")}</button></div>
</dialog>
<dialog id="search" aria-label="Search documentation">
  <div class="dialog-bar">${icon("search")}
    <input type="search" placeholder="Search English or Japanese terms (e.g. 請求項, inlay)…" aria-label="Search documentation"
      aria-controls="matches" autocomplete="off" spellcheck="false" autofocus>
    <button data-close aria-label="Close search">${icon("close")}</button></div>
  <p role="status" id="feedback"></p>
  <div id="matches"></div>
  <div class="keys"><kbd>↑</kbd> <kbd>↓</kbd> Navigate <kbd>Enter</kbd> Open <kbd>Esc</kbd> Close</div>
</dialog>
<dialog id="photo" aria-label="VS Code screenshot">
  <button data-close aria-label="Close screenshot">${icon("close")}</button>
  <figure tabindex="0"><img alt=""><figcaption></figcaption></figure>
</dialog>`

export function layout(page, content, kind) {
  const title = escape(page.title + " · Heme JP Patent")
  const description = escape((page.description || page.label).replace(/\s+/g, " ").slice(0, 230))
  const canonical = kind === "missing" ? '<meta name="robots" content="noindex">' :
    `<link rel="canonical" href="${origin}${url(page.slug)}">
  <meta property="og:url" content="${origin}${url(page.slug)}">`
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  ${canonical}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Heme JP Patent">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${origin}${base}screenshots/jp-completion.png">
  <meta property="og:image:width" content="${preview.width}">
  <meta property="og:image:height" content="${preview.height}">
  <meta property="og:image:alt" content="Claim completion in a Japanese patent draft in VS Code">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${base}mark.svg">
  <link rel="preload" href="${base}geist.woff2" as="font" type="font/woff2" crossorigin>
  <script>
    const site = document.documentElement
    site.classList.add("js")
    try { site.dataset.theme = localStorage.getItem("heme-theme") || "" } catch {}
  </script>
  <link rel="stylesheet" href="${base}style.css">
  <script type="module" src="${base}client.js"></script>
</head>
<body class="${kind}">
  <a href="#content" class="skip">Skip to content</a>
  ${header(page)}
  <div class="layout">
    <div id="sidebar">${navigation(page)}</div>
    ${content}
  </div>
  <footer><div><span>Heme JP Patent ${version} · Blood ${blood} · Heme ${hemeRev}</span>
    ${siblings.map(([label, href]) => `<a href="${href}">${label} ${icon("external")}</a>`).join("")}
    <a href="${repository}">GitHub ${icon("external")}</a></div></footer>
  ${dialogs}
</body>
</html>`
}

export const overview = {
  ...pages[0], title: "Japanese patent language server",
  description: "Compare numeric ranges, trace explicit material examples and navigate claim references in Japanese patent drafts locally over stdio.",
}

export function home(walkthrough) {
  const steps = [
    ["Phrase suggest", "Typing さらに好 before １７μｍ以上２０μｍ以下である。 in collector.jppat suggests さらに好ましくは."],
    ["Tab accept", "Pressing Tab inserts さらに好ましくは while leaving the existing １７μｍ以上２０μｍ以下である。 intact."],
    ["Claim completion", "In Restricted Mode, completing 請求項 in claim 5 of dew.jppat lists 請求項１ through 請求項４. The selected claim shows its excerpt."],
  ]
  const shots = walkthrough.screenshots
  if (shots.length !== steps.length) throw new Error("Check the walkthrough screenshots")
  const guides = [
    ["layers", "specification", "Specification & ranges", "Compare 好ましくは tiers, exact units, inlay hints and 例えば materials."],
    ["check", "claims", "Claims & Quick Fixes", "Parse 【請求項１】, intervals, external citations and annotated repairs."],
    ["code", "features", "Navigation & structure", "Call Hierarchy, LocationLink, Write/Read highlights, folding and hover."],
    ["book", "protocol", "Protocol & verification", "Standalone stdio server, [.Stdio] offline model, CI and verification."],
  ]
  return layout(overview, `<main id="content">
    <section class="hero">
      <div>
        <div class="eyebrow"><span class="dot"></span> Heme JP Patent ${version} <span class="muted">/</span> Blood ${blood}</div>
        <h1>Japanese patent<br>drafts in <em>VS Code.</em></h1>
        <p>Compare nested numeric ranges, trace explicit examples and navigate claim references locally over stdio. Works offline in Restricted Mode.</p>
        <div class="actions"><a class="primary" href="${url("getting-started")}">Get started ${icon("next")}</a>
          <a class="secondary" href="${url("features")}">Editor features</a></div>
      </div>
      <div class="model"><img src="${base}cell.svg" alt="" width="510" height="350"></div>
    </section>
    <section class="tour" aria-labelledby="tour-heading">
      <div class="tour-text">
        <div class="eyebrow">VS Code walkthrough</div>
        <h2 id="tour-heading">Specifications and claims in action</h2>
        <p>Try the built-in specification and claim drafts locally with zero runtime downloads or network access.</p>
        <div class="steps" role="group" aria-label="Choose a screenshot">
          ${steps.map(([name], i) => `<button aria-pressed="${i === 0}" aria-controls="frame-${i}">
            <span>0${i + 1}</span>${name}${icon("chevron")}</button>`).join("")}
        </div>
        <a href="${url("getting-started")}" class="more">Open the walkthrough ${icon("next")}</a>
      </div>
      <div class="frames">
        ${shots.map((shot, i) => `<figure id="frame-${i}" ${i === 0 ? "" : "hidden"}>
          ${shot.html}
          <figcaption>${tagJapanese(steps[i][1])}</figcaption>
        </figure>`).join("")}
      </div>
    </section>
    <section class="explore">
      <h2>Explore the guides</h2><div>
      ${guides.map(([symbol, slug, title, subtitle]) => `<a href="${url(slug)}">
        ${icon(symbol)}<strong>${escape(title)}</strong><span>${tagJapanese(subtitle)}</span>${icon("next")}</a>`).join("")}
      </div>
    </section>
  </main>`, "home")
}

export function article(page) {
  const i = pages.findIndex(p => p.slug === page.slug)
  const adjacent = (p, prev) => p ? `<a href="${url(p.slug)}" rel="${prev ? "prev" : "next"}">
    <small>${prev ? icon("back") + " Previous" : "Next " + icon("next")}</small>${p.label}</a>` : ""
  const sections = page.headings.slice(1)
  const list = sections.map(h =>
    `<a href="#${escape(h.id)}"${h.level > 2 ? ' class="subsection"' : ""}${h.lang ? ` lang="${h.lang}"` : ""}>${escape(h.title)}</a>`).join("")
  const source = `<a class="source" href="${repository}/blob/main/${page.source}">View source ${icon("external")}</a>`
  return layout(page, `<main id="content">
    <div class="crumb"><a href="${base}">Docs</a> ${icon("chevron")} ${page.group}</div>
    ${sections.length ? `<details class="compact-toc"><summary>On this page</summary>${list}</details>` : ""}
    <article>${page.html}</article>
    <div class="article-end">${source}</div>
    <nav class="adjacent" aria-label="More guides">${adjacent(pages[i - 1], true)}${adjacent(pages[i + 1], false)}</nav>
  </main>
  <aside>${sections.length ? `<nav aria-label="On this page"><strong>On this page</strong>${list}</nav>` : ""}${source}</aside>`, "reader")
}

export function missing() {
  return layout({ title: "Page not found", description: "Find a guide in the Heme JP Patent documentation." },
    `<main id="content"><div class="eyebrow">404</div><h1>Page not found</h1>
    <p>Search the guides or return to the documentation.</p><a class="primary" href="${base}">Heme JP Patent documentation ${icon("next")}</a></main>`, "missing")
}
