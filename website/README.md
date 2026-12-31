# Heme JP Patent documentation site

[Read the published guides](https://ameyanagi.github.io/heme-jp-patent-lsp/) or open the [walkthrough](../docs/getting-started.md) directly on GitHub.

## Edit a guide

Keep guide content in [docs](../docs/) and use repository-relative Markdown links. Register new files in [the navigation](navigation.mjs). A file named `docs/specification.md` publishes at `/heme-jp-patent-lsp/specification/`. The build checks for unregistered docs, duplicate slugs and missing linked source files.

Store VS Code screenshots as PNGs in `docs/screenshots/` and describe the visible state in the Markdown alt text. The home page walkthrough uses the three screenshots in `docs/getting-started.md` in order (`collector-autocomplete.png`, `collector-tab.png`, `jp-completion.png`).

## Build and check

Use Node.js 24 or newer and npm. Browser tests use an installed Google Chrome. Run commands from the repository root:

```sh
npm ci --prefix website --ignore-scripts
npm test --prefix website
```

The test command rebuilds `dist/site/`, validates generated HTML, links, anchors, English and Japanese search results and screenshot dimensions, and exercises the built site in headless Chrome without a network port. For a build alone, run `npm run build --prefix website`.

## Publish

The [Documentation workflow](../.github/workflows/pages.yml) validates pull requests and publishes `dist/site/` to GitHub Pages from `main`, on a push or a manual run. The site serves its own CSS, JavaScript and self-hosted Geist / Geist Mono fonts (copying their SIL Open Font License beside the WOFF2 files).
