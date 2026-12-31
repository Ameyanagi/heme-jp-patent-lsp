import assert from "node:assert/strict"
import test, { after, before } from "node:test"
import { pages } from "../navigation.mjs"
import { launch, openPage, site } from "./browser.mjs"

let browser
before(async () => { browser = await launch() })
after(async () => { await browser?.close() })

async function fixture(t, options) {
  const { page, errors } = await openPage(browser, options)
  page.setDefaultTimeout(6000)
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  return page
}

test("desktop search (English and Japanese), deep links, copy and color preference", async t => {
  const page = await fixture(t, { colorScheme: "light", permissions: ["clipboard-read", "clipboard-write"] })
  await page.goto(site)
  assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
    .some(r => r.name.endsWith("/search.json"))), false)
  await page.getByRole("button", { name: "Use dark theme" }).click()
  await page.keyboard.press("Control+k")
  const field = page.getByRole("searchbox")
  await field.fill("さらに好ましくは")
  const first = page.locator("#matches a").first()
  await first.waitFor()
  assert.ok((await first.getAttribute("href")).includes("/specification/"))
  await field.fill("protocol")
  await first.waitFor()
  assert.equal(await first.getAttribute("href"), new URL(site).pathname + "protocol/")
  await page.keyboard.press("ArrowDown")
  assert.equal(await page.locator("#matches a").nth(1).getAttribute("aria-current"), "true")
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("Enter")
  await page.waitForURL(site + "protocol/")
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark")
  await page.locator(".example .copy").first().click()
  const code = await page.locator(".example code").first().textContent()
  assert.ok(code.includes("heme-jp-patent-lsp"))
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code)
  const heading = page.locator("aside nav a").first()
  const hash = await heading.getAttribute("href")
  await heading.click()
  await page.waitForURL(site + "protocol/" + hash)
  const top = await page.locator(hash).evaluate(el => el.getBoundingClientRect().top)
  assert.ok(top > 67 && top < 125, String(top))
  await page.keyboard.press("/")
  await field.fill("doesNotExistInJpPatent")
  await page.locator("#feedback").getByText("No results", { exact: false }).waitFor()
  await page.keyboard.press("Escape")
  assert.equal(await page.locator("dialog[open]").count(), 0)
})

test("search leaves Enter, Escape and arrows to a Japanese IME until the text is committed", async t => {
  const page = await fixture(t)
  await page.goto(site)
  await page.keyboard.press("/")
  const field = page.getByRole("searchbox")
  await field.fill("請求項")
  const selected = page.locator("#matches a[aria-current]")
  await selected.waitFor()
  const first = await selected.getAttribute("href")
  for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
    for (const key of ["ArrowDown", "Escape", "Enter"]) {
      const untouched = await field.evaluate((input, event) => input.dispatchEvent(
        new KeyboardEvent("keydown", { ...event, bubbles: true, cancelable: true })), { key, ...init })
      assert.equal(untouched, true, key)
    }
    assert.equal(await selected.getAttribute("href"), first)
    assert.equal(await page.locator("#search[open]").count(), 1)
  }
  assert.equal(page.url(), site)
  await page.keyboard.press("Enter")
  await page.waitForURL(new URL(first, site).href)
})

test("keyboard switches and enlarges screenshots, and returns focus on Escape", async t => {
  const page = await fixture(t)
  await page.goto(site)
  const step = page.locator(".steps button").nth(1)
  await step.focus()
  await page.keyboard.press("Enter")
  assert.equal(await step.getAttribute("aria-pressed"), "true")
  assert.equal(await page.locator(".frames figure:visible").count(), 1)
  const link = page.locator(".frames figure:visible .screenshot")
  await link.focus()
  await page.keyboard.press("Enter")
  await page.locator("#photo[open] img").evaluate(img => img.decode())
  await page.keyboard.press("Escape")
  assert.equal(await page.locator("dialog[open]").count(), 0)
  assert.equal(await link.evaluate(el => el === document.activeElement), true)
})

test("all screenshots and guides stay reachable without JavaScript", async t => {
  const page = await fixture(t, { javaScriptEnabled: false })
  await page.goto(site)
  assert.equal(await page.locator(".frames figure:visible").count(), 3)
  assert.equal(await page.locator("#guides a:visible").count() > 0, true)
})

test("mobile walkthrough cycles through real screenshots, zooms and navigates via drawer", async t => {
  const page = await fixture(t, { viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true })
  await page.goto(site)
  for (const [i, name] of ["collector-autocomplete", "collector-tab", "jp-completion"].entries()) {
    await page.locator(".steps button").nth(i).tap()
    const shot = page.locator(".frames figure:visible img")
    assert.equal(await shot.getAttribute("src"), new URL(site).pathname + "screenshots/" + name + ".png")
    await shot.evaluate(img => img.decode())
  }
  await page.getByRole("link", { name: "Open the walkthrough" }).tap()
  await page.waitForURL(site + "getting-started/")
  await page.locator("article .screenshot").nth(2).tap()
  const large = page.locator("#photo[open] img")
  await large.evaluate(img => img.decode())
  assert.match(await large.getAttribute("alt"), /dew\.jppat/)
  await page.getByRole("button", { name: "Close screenshot" }).tap()
  await page.getByRole("button", { name: "Open navigation" }).tap()
  await page.locator("#mobile-nav").getByRole("link", { name: "Claims & Quick Fixes", exact: true }).tap()
  await page.waitForURL(site + "claims/")
  assert.equal(await page.locator("#mobile-nav").isVisible(), false)
})

test("every guide fits a 320px phone viewport, including wide tables and examples", async t => {
  const page = await fixture(t, { viewport: { width: 320, height: 700 }, colorScheme: "dark" })
  for (const { slug } of pages) {
    await page.goto(site + (slug ? slug + "/" : ""))
    const width = await page.evaluate(async () => {
      await document.fonts.ready
      return document.documentElement.scrollWidth
    })
    assert.equal(width, 320, slug || "home")
  }
})
