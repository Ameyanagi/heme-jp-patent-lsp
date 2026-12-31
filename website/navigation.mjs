// Slugs double as stable page URLs. The build checks this list against docs/.
export const groups = [
  ["Getting started", {
    "": "Overview",
    "getting-started": "Install and try it",
  }],
  ["Drafting guides", {
    "specification": "Specification & ranges",
    "claims": "Claims & Quick Fixes",
    "features": "Navigation & structure",
  }],
  ["Runtime", {
    "protocol": "Protocol & verification",
  }],
]

export const pages = groups.flatMap(([group, links]) =>
  Object.entries(links).map(([slug, label]) => ({
    slug, label, group,
    source: slug ? `docs/${slug}.md` : "README.md",
  })),
)
